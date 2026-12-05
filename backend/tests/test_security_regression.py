from datetime import datetime, timedelta, timezone
import os
from pathlib import Path
import tempfile
import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.dialects.mysql import LONGTEXT
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

os.environ.setdefault("AI_ENABLED", "false")
os.environ.setdefault("JWT_SECRET_KEY", "test_jwt_secret_for_unit_tests_only_1234567890")

from app.ai_service import AISettings, CentralAIService
from app.database import Base, get_db
from app.document_ai import get_ai_service
from app.main import app
from app.maintenance import (
    inspect_orphaned_files_dry_run,
    recover_stale_processing_documents,
)
from app.models import Document, Subject, User
from app.security import hash_password
from app.security_hardening import auth_rate_limiter, enforce_user_storage_quota


@compiles(LONGTEXT, "sqlite")
def _compile_longtext_sqlite(_type, _compiler, **_kw):
    return "TEXT"


class SecurityAndOptimizationRegressionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = create_engine(
            "sqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )

        @event.listens_for(cls.engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

        cls.TestingSessionLocal = sessionmaker(
            autocommit=False,
            autoflush=False,
            bind=cls.engine,
        )
        Base.metadata.create_all(bind=cls.engine)

    def setUp(self):
        Base.metadata.drop_all(bind=self.engine)
        Base.metadata.create_all(bind=self.engine)
        auth_rate_limiter.reset()

        def override_get_db():
            db = self.TestingSessionLocal()
            try:
                yield db
            finally:
                db.close()

        def override_get_ai_service():
            return CentralAIService(
                settings=AISettings(
                    ai_enabled=False,
                    provider="gemini",
                    model="gemini-3.6-flash",
                    gemini_api_key=None,
                    timeout_ms=5000,
                    max_retries=0,
                    max_input_chars=45000,
                    max_output_tokens=2048,
                    user_requests_per_minute=20,
                    max_concurrent_requests=4,
                )
            )

        app.dependency_overrides[get_db] = override_get_db
        app.dependency_overrides[get_ai_service] = override_get_ai_service
        self.client = TestClient(app)

    def tearDown(self):
        auth_rate_limiter.max_requests = 30
        auth_rate_limiter.reset()
        app.dependency_overrides.clear()

    def test_security_headers_and_health_summary(self):
        health = self.client.get("/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.headers.get("x-content-type-options"), "nosniff")
        self.assertEqual(health.headers.get("x-frame-options"), "DENY")
        self.assertEqual(health.json()["database"], "ok")
        self.assertIn("ai_service", health.json())
        self.assertNotIn("gemini_api_key", str(health.json()))

        # Auth endpoints set Cache-Control: no-store
        login_resp = self.client.post(
            "/auth/login",
            json={"email": "nobody@example.com", "password": "Password123!"},
        )
        self.assertEqual(login_resp.headers.get("cache-control"), "no-store")

    def test_auth_rate_limiter_blocks_burst_requests(self):
        auth_rate_limiter.max_requests = 3
        auth_rate_limiter.reset()

        for _ in range(3):
            resp = self.client.post(
                "/auth/login",
                json={"email": "nobody@example.com", "password": "Password123!"},
            )
            self.assertEqual(resp.status_code, 401)

        blocked = self.client.post(
            "/auth/login",
            json={"email": "nobody@example.com", "password": "Password123!"},
        )
        self.assertEqual(blocked.status_code, 429)

    def test_storage_quota_dry_run_orphan_audit_and_stale_recovery(self):
        db = self.TestingSessionLocal()
        try:
            student = User(
                full_name="Quota Student",
                email="quota@example.com",
                password_hash=hash_password("Password123!"),
                role="student",
                is_active=True,
            )
            admin = User(
                full_name="Audit Admin",
                email="auditadmin@example.com",
                password_hash=hash_password("AdminPassword123!"),
                role="admin",
                is_active=True,
            )
            db.add_all([student, admin])
            db.commit()
            db.refresh(student)

            subject = Subject(
                user_id=student.id,
                name="Networks",
                code="CS401",
                description="Computer Networks",
            )
            db.add(subject)
            db.commit()
            db.refresh(subject)

            stale_time = datetime.now(timezone.utc) - timedelta(hours=2)
            stale_doc = Document(
                subject_id=subject.id,
                original_filename="lectures.pdf",
                stored_filename="uuid_lectures.pdf",
                file_size=1000,
                extraction_status="processing",
                created_at=stale_time,
                updated_at=stale_time,
            )
            db.add(stale_doc)
            db.commit()
            db.refresh(stale_doc)

            # Enforce small test quota
            with self.assertRaises(Exception) as ctx:
                enforce_user_storage_quota(
                    user_id=student.id,
                    incoming_bytes=500,
                    db=db,
                    quota_bytes=1200,
                )
            self.assertEqual(getattr(ctx.exception, "status_code", None), 413)

            # Recover stale processing documents safely
            recovered = recover_stale_processing_documents(db, stale_minutes=30)
            self.assertEqual(recovered, 1)
            db.refresh(stale_doc)
            self.assertEqual(stale_doc.extraction_status, "failed")

            # Dry-run orphan report detects unmatched file WITHOUT deleting it
            with tempfile.TemporaryDirectory() as tmpdir:
                tmp_path = Path(tmpdir)
                pdf_dir = tmp_path / "pdfs"
                pyq_dir = tmp_path / "pyqs"
                pdf_dir.mkdir()
                pyq_dir.mkdir()

                orphan_file = pdf_dir / "unreferenced_file.pdf"
                orphan_file.write_bytes(b"%PDF-1.4\n%orphan")

                report = inspect_orphaned_files_dry_run(db, pdf_dir=pdf_dir, pyq_dir=pyq_dir)
                self.assertTrue(report.dry_run)
                self.assertEqual(len(report.orphaned_files), 1)
                self.assertEqual(report.orphaned_files[0].relative_path, "unreferenced_file.pdf")
                self.assertTrue(orphan_file.exists(), "Dry-run audit must never auto-delete files")
        finally:
            db.close()

        # Admin vs Student RBAC on /admin/storage-audit
        s_tok = self.client.post(
            "/auth/login",
            json={"email": "quota@example.com", "password": "Password123!"},
        ).json()["access_token"]
        a_tok = self.client.post(
            "/auth/login",
            json={"email": "auditadmin@example.com", "password": "AdminPassword123!"},
        ).json()["access_token"]

        self.assertEqual(
            self.client.get("/admin/storage-audit", headers={"Authorization": f"Bearer {s_tok}"}).status_code,
            403,
        )
        audit_ok = self.client.get(
            "/admin/storage-audit",
            headers={"Authorization": f"Bearer {a_tok}"},
        )
        self.assertEqual(audit_ok.status_code, 200)
        self.assertTrue(audit_ok.json()["dry_run"])


if __name__ == "__main__":
    unittest.main()

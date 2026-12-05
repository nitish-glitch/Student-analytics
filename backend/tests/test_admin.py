import os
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
from app.models import User
from app.security import hash_password


@compiles(LONGTEXT, "sqlite")
def _compile_longtext_sqlite(_type, _compiler, **_kw):
    return "TEXT"


class AdministrationModuleTests(unittest.TestCase):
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
        app.dependency_overrides.clear()

    def test_admin_rbacs_aggregate_overview_user_toggle_and_audit_log(self):
        # 1. Create student via public registration
        reg_resp = self.client.post(
            "/auth/register",
            json={
                "full_name": "Regular Student",
                "email": "student@example.com",
                "password": "Password123!",
            },
        )
        self.assertEqual(reg_resp.status_code, 201, reg_resp.text)
        student_id = reg_resp.json()["id"]

        student_login = self.client.post(
            "/auth/login",
            json={"email": "student@example.com", "password": "Password123!"},
        )
        student_headers = {"Authorization": f"Bearer {student_login.json()['access_token']}"}

        # 2. Seed an isolated admin user directly in SQLite test DB
        db = self.TestingSessionLocal()
        try:
            admin_user = User(
                full_name="Test Platform Admin",
                email="admin@example.com",
                password_hash=hash_password("AdminPassword123!"),
                role="admin",
                is_active=True,
            )
            db.add(admin_user)
            db.commit()
            db.refresh(admin_user)
            admin_id = admin_user.id
        finally:
            db.close()

        admin_login = self.client.post(
            "/auth/login",
            json={"email": "admin@example.com", "password": "AdminPassword123!"},
        )
        self.assertEqual(admin_login.status_code, 200, admin_login.text)
        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

        # 3. Unauthenticated -> 401; regular student -> 403 on all /admin/* routes
        self.assertEqual(self.client.get("/admin/overview").status_code, 401)
        for method, path, body in [
            ("GET", "/admin/overview", None),
            ("GET", "/admin/users", None),
            ("PATCH", f"/admin/users/{student_id}/status", {"is_active": False}),
            ("GET", "/admin/audit-logs", None),
        ]:
            if method == "GET":
                resp = self.client.get(path, headers=student_headers)
            else:
                resp = self.client.patch(path, json=body, headers=student_headers)
            self.assertEqual(resp.status_code, 403, f"Expected 403 for student on {path}")

        # 4. Admin accesses overview safely without private data/secrets
        ov_resp = self.client.get("/admin/overview", headers=admin_headers)
        self.assertEqual(ov_resp.status_code, 200, ov_resp.text)
        overview = ov_resp.json()
        self.assertEqual(overview["database_status"], "ok")
        self.assertEqual(overview["users_total"], 2)
        self.assertEqual(overview["users_admin"], 1)

        # 5. Admin cannot deactivate own account
        self_deactivate = self.client.patch(
            f"/admin/users/{admin_id}/status",
            json={"is_active": False},
            headers=admin_headers,
        )
        self.assertEqual(self_deactivate.status_code, 400)

        # 6. Admin deactivates student account & verifies audit log + blocked student login
        deact_resp = self.client.patch(
            f"/admin/users/{student_id}/status",
            json={"is_active": False, "reason": "Manual verification test"},
            headers=admin_headers,
        )
        self.assertEqual(deact_resp.status_code, 200, deact_resp.text)
        self.assertFalse(deact_resp.json()["is_active"])
        self.assertNotIn("password_hash", deact_resp.json())

        # Deactivated student cannot log in
        blocked_login = self.client.post(
            "/auth/login",
            json={"email": "student@example.com", "password": "Password123!"},
        )
        self.assertEqual(blocked_login.status_code, 403)

        # Audit log recorded
        logs_resp = self.client.get("/admin/audit-logs", headers=admin_headers)
        self.assertEqual(logs_resp.status_code, 200, logs_resp.text)
        logs = logs_resp.json()
        self.assertEqual(len(logs), 1)
        self.assertEqual(logs[0]["action"], "user_status_update")
        self.assertEqual(logs[0]["target_id"], student_id)


if __name__ == "__main__":
    unittest.main()

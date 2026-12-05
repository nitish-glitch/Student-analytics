import json
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.dialects.mysql import LONGTEXT
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import file_storage
from app.ai_service import AISettings, CentralAIService
from app.database import Base, get_db
from app.document_ai import get_ai_service
from app.main import app
from app.models import PreviousYearPaper


@compiles(LONGTEXT, "sqlite")
def _compile_longtext_for_sqlite(_type, _compiler, **_kw):
    return "TEXT"


class MockPYQAIProvider:
    name = "mock-gemini"

    def generate(self, request, model, timeout_ms, max_output_tokens):
        return json.dumps(
            {
                "study_priorities": ["Revise deadlock prevention and Bankers algorithm."],
                "preparation_tips": ["Practice 5-mark numerical scheduling questions."],
                "important_disclaimer": "Study guide only.",
            }
        )


def make_settings(ai_enabled: bool = False) -> AISettings:
    return AISettings(
        ai_enabled=ai_enabled,
        provider="gemini",
        model="gemini-3.6-flash",
        gemini_api_key="mock-key",
        timeout_ms=5000,
        max_retries=0,
        max_input_chars=45000,
        max_output_tokens=2048,
        user_requests_per_minute=20,
        max_concurrent_requests=4,
    )


class Module2PYQAnalysisTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.orig_pyq_dir = file_storage.PYQ_STORAGE_DIR
        file_storage.PYQ_STORAGE_DIR = Path(self.temp_dir.name) / "pyqs"

        self.engine = create_engine(
            "sqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )

        @event.listens_for(self.engine, "connect")
        def enable_sqlite_fk(dbapi_connection, _):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

        Base.metadata.create_all(bind=self.engine)
        self.TestingSessionLocal = sessionmaker(
            autocommit=False,
            autoflush=False,
            bind=self.engine,
        )

        def override_get_db():
            db = self.TestingSessionLocal()
            try:
                yield db
            finally:
                db.close()

        self.ai_service = CentralAIService(
            settings=make_settings(ai_enabled=False),
            provider_override=MockPYQAIProvider(),
        )

        app.dependency_overrides[get_db] = override_get_db
        app.dependency_overrides[get_ai_service] = lambda: self.ai_service
        self.client = TestClient(app)

    def tearDown(self):
        app.dependency_overrides.clear()
        file_storage.PYQ_STORAGE_DIR = self.orig_pyq_dir
        self.engine.dispose()
        self.temp_dir.cleanup()

    def _register_and_login(self, email: str) -> dict[str, str]:
        self.client.post(
            "/auth/register",
            json={"full_name": "PYQ Student", "email": email, "password": "Password123!"},
        )
        login = self.client.post(
            "/auth/login",
            json={"email": email, "password": "Password123!"},
        )
        return {"Authorization": f"Bearer {login.json()['access_token']}"}

    def _upload_paper(
        self,
        headers: dict[str, str],
        subject_id: int,
        title: str,
        year: int,
        semester: str,
        extracted_text: str | None = None,
    ) -> int:
        pdf_bytes = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"
        res = self.client.post(
            "/pyq/papers/upload",
            data={
                "subject_id": str(subject_id),
                "exam_title": title,
                "exam_year": str(year),
                "semester_label": semester,
                "total_marks": "100",
            },
            files={"file": (f"{year}.pdf", pdf_bytes, "application/pdf")},
            headers=headers,
        )
        self.assertEqual(res.status_code, 201, res.text)
        paper_id = res.json()["id"]

        if extracted_text is not None:
            with self.TestingSessionLocal() as db:
                paper = db.query(PreviousYearPaper).filter(PreviousYearPaper.id == paper_id).first()
                paper.page_count = 1
                paper.extraction_status = "completed"
                paper.extracted_text = extracted_text
                db.commit()
        return paper_id

    def test_pyq_upload_filter_multi_paper_deterministic_and_isolation(self):
        headers_a = self._register_and_login("pyq_a@example.com")
        headers_b = self._register_and_login("pyq_b@example.com")

        subj_res = self.client.post(
            "/subjects",
            json={"name": "Operating Systems", "code": "OS", "description": "Core OS"},
            headers=headers_a,
        )
        subject_id = subj_res.json()["id"]

        p1 = self._upload_paper(
            headers_a,
            subject_id,
            title="Mid-Sem OS",
            year=2023,
            semester="Sem 4",
            extracted_text=(
                "[Page 1]\n"
                "Unit I\n"
                "1. Explain Banker algorithm for deadlock avoidance. [5 Marks]\n"
                "2. Define process scheduling and context switching. [2 Marks]\n"
                "Unit II\n"
                "3. Compare paging and segmentation in virtual memory. [8 Marks]"
            ),
        )
        p2 = self._upload_paper(
            headers_a,
            subject_id,
            title="End-Sem OS",
            year=2024,
            semester="Sem 4",
            extracted_text=(
                "[Page 1]\n"
                "Unit I\n"
                "1. Explain Banker algorithm for deadlock avoidance. [5 Marks]\n"
                "2. Explain deadlock prevention techniques and safe sequence. [5 Marks]\n"
                "Unit II\n"
                "3. Discuss virtual memory page replacement algorithms. [10 Marks]"
            ),
        )

        # Subject deletion restricted while PYQ paper exists
        del_subj = self.client.delete(f"/subjects/{subject_id}", headers=headers_a)
        self.assertEqual(del_subj.status_code, 409)

        # Year filter works
        filtered = self.client.get(f"/pyq/papers?subject_id={subject_id}&exam_year=2024", headers=headers_a)
        self.assertEqual(filtered.status_code, 200)
        self.assertEqual(len(filtered.json()), 1)

        # Deterministic multi-paper analysis works with AI_ENABLED=false
        analysis_res = self.client.post(
            "/pyq/analyze",
            json={
                "subject_id": subject_id,
                "paper_ids": [p1, p2],
                "analysis_title": "OS 2023-2024 Analysis",
                "include_ai_recommendations": True,
                "consent_confirmed": True,
            },
            headers=headers_a,
        )
        self.assertEqual(analysis_res.status_code, 201, analysis_res.text)
        body = analysis_res.json()
        self.assertEqual(body["analysis_mode"], "deterministic")
        self.assertFalse(body["ai_used"])
        self.assertEqual(len(body["source_papers"]), 2)
        self.assertEqual(len(body["extracted_questions"]), 6)
        self.assertGreaterEqual(len(body["repeated_questions"]), 1)
        self.assertEqual(body["repeated_questions"][0]["occurrence_count"], 2)
        self.assertEqual(body["repeated_questions"][0]["years"], [2023, 2024])
        self.assertTrue(any(u["unit"] == "Unit I" for u in body["unit_distribution"]))
        self.assertTrue(any(m["marks_label"] == "5 Marks" for m in body["marks_distribution"]))

        # Optional AI mode (mocked enabled) produces non-guaranteed recommendations
        self.ai_service = CentralAIService(
            settings=make_settings(ai_enabled=True),
            provider_override=MockPYQAIProvider(),
        )
        ai_analysis = self.client.post(
            "/pyq/analyze",
            json={
                "subject_id": subject_id,
                "paper_ids": [p1, p2],
                "include_ai_recommendations": True,
                "consent_confirmed": True,
            },
            headers=headers_a,
        )
        self.assertEqual(ai_analysis.status_code, 201)
        self.assertTrue(ai_analysis.json()["ai_used"])
        self.assertIn("never guarantee", ai_analysis.json()["ai_disclaimer"].lower())

        # Saved history retrieval
        history = self.client.get(f"/pyq/analyses?subject_id={subject_id}", headers=headers_a)
        self.assertEqual(history.status_code, 200)
        self.assertEqual(len(history.json()), 2)

        # Cross-account isolation: Student B cannot access Student A's papers or analyses
        for url in [
            f"/pyq/papers/{p1}",
            f"/pyq/papers/{p1}/text",
            f"/pyq/papers/{p1}/download",
            f"/pyq/analyses/{body['id']}",
        ]:
            self.assertEqual(self.client.get(url, headers=headers_b).status_code, 404)

        self.assertEqual(
            self.client.delete(f"/pyq/papers/{p1}", headers=headers_b).status_code,
            404,
        )

        # Student A deletes paper p1
        self.assertEqual(
            self.client.delete(f"/pyq/papers/{p1}", headers=headers_a).status_code,
            204,
        )


if __name__ == "__main__":
    unittest.main()

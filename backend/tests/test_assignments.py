import json
import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.dialects.mysql import LONGTEXT
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.ai_service import AISettings, CentralAIService
from app.database import Base, get_db
from app.document_ai import get_ai_service
from app.main import app


@compiles(LONGTEXT, "sqlite")
def _compile_longtext_for_sqlite(_type, _compiler, **_kw):
    return "TEXT"


class MockAssignmentAIProvider:
    name = "mock-gemini"

    def generate(self, request, model, timeout_ms, max_output_tokens):
        return json.dumps(
            {
                "concept_overview": "Binary search halves the search interval on sorted arrays.",
                "step_by_step_approach": [
                    "Check array is sorted.",
                    "Compute mid safely without overflow.",
                ],
                "worked_example_or_code": "mid = left + (right - left) // 2",
                "important_formulas_or_syntax": ["Time complexity: O(log n)"],
                "common_mistakes": ["Using <= vs < incorrectly in while loop."],
                "self_check_questions": ["What happens on an empty array?"],
                "final_structured_answer": "Use two pointers left and right updating mid.",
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


class Module3AssignmentHelperTests(unittest.TestCase):
    def setUp(self):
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
            provider_override=MockAssignmentAIProvider(),
        )
        app.dependency_overrides[get_db] = override_get_db
        app.dependency_overrides[get_ai_service] = lambda: self.ai_service
        self.client = TestClient(app)

    def tearDown(self):
        app.dependency_overrides.clear()
        self.engine.dispose()

    def _register_and_login(self, email: str) -> dict[str, str]:
        self.client.post(
            "/auth/register",
            json={"full_name": "Assign Student", "email": email, "password": "Password123!"},
        )
        login = self.client.post(
            "/auth/login",
            json={"email": email, "password": "Password123!"},
        )
        return {"Authorization": f"Bearer {login.json()['access_token']}"}

    def test_assignment_non_ai_mode_ai_reprocess_filtering_and_isolation(self):
        headers_a = self._register_and_login("assign_a@example.com")
        headers_b = self._register_and_login("assign_b@example.com")

        subj = self.client.post(
            "/subjects",
            json={"name": "Algorithms", "code": "DAA"},
            headers=headers_a,
        )
        subject_id = subj.json()["id"]

        # 1. Disabled AI saves non-AI study guide honestly
        saved = self.client.post(
            "/assignments/solve",
            json={
                "subject_id": subject_id,
                "title": "Binary Search Bug",
                "question_text": "Why does my binary search loop infinitely on size 1?",
                "code_or_context": "while left < right: ...",
                "code_language": "Python",
                "assignment_type": "programming",
                "answer_length": "detailed",
                "consent_confirmed": False,
            },
            headers=headers_a,
        )
        self.assertEqual(saved.status_code, 201, saved.text)
        assign_id = saved.json()["id"]
        self.assertFalse(saved.json()["ai_used"])
        self.assertIn("AI_ENABLED=false", saved.json()["ai_status_note"])

        # 2. Enable mocked AI -> consent required, then reprocess succeeds
        self.ai_service = CentralAIService(
            settings=make_settings(ai_enabled=True),
            provider_override=MockAssignmentAIProvider(),
        )
        no_consent = self.client.post(
            f"/assignments/{assign_id}/reprocess",
            json={"consent_confirmed": False},
            headers=headers_a,
        )
        self.assertEqual(no_consent.status_code, 400)

        reprocessed = self.client.post(
            f"/assignments/{assign_id}/reprocess",
            json={"consent_confirmed": True},
            headers=headers_a,
        )
        self.assertEqual(reprocessed.status_code, 200, reprocessed.text)
        self.assertTrue(reprocessed.json()["ai_used"])
        self.assertIn("Binary search", reprocessed.json()["solution"]["concept_overview"])

        # 3. Filter history
        filtered = self.client.get(
            f"/assignments?subject_id={subject_id}&assignment_type=programming",
            headers=headers_a,
        )
        self.assertEqual(filtered.status_code, 200)
        self.assertEqual(len(filtered.json()), 1)

        # 4. Cross-account isolation
        self.assertEqual(self.client.get(f"/assignments/{assign_id}", headers=headers_b).status_code, 404)
        self.assertEqual(self.client.delete(f"/assignments/{assign_id}", headers=headers_b).status_code, 404)

        # 5. Delete
        self.assertEqual(self.client.delete(f"/assignments/{assign_id}", headers=headers_a).status_code, 204)


if __name__ == "__main__":
    unittest.main()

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


class MockQuizAIProvider:
    name = "mock-gemini"

    def generate(self, request, model, timeout_ms, max_output_tokens):
        return json.dumps(
            {
                "questions": [
                    {
                        "question_type": "mcq",
                        "question_text": "Which structure provides O(1) average lookup?",
                        "options": ["Hash Table", "Linked List", "Stack", "Queue"],
                        "correct_answer": "Hash Table",
                        "explanation": "Hash tables map keys directly via a hash function.",
                        "topic_tag": "Hashing",
                    },
                    {
                        "question_type": "true_false",
                        "question_text": "A stack uses FIFO ordering.",
                        "options": ["True", "False"],
                        "correct_answer": "False",
                        "explanation": "Stacks use LIFO ordering.",
                        "topic_tag": "Stacks",
                    },
                ]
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


class Module4QuizGeneratorTests(unittest.TestCase):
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
            provider_override=MockQuizAIProvider(),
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
            json={"full_name": "Quiz Student", "email": email, "password": "Password123!"},
        )
        login = self.client.post(
            "/auth/login",
            json={"email": email, "password": "Password123!"},
        )
        return {"Authorization": f"Bearer {login.json()['access_token']}"}

    def test_quiz_hides_answers_before_submit_scores_backend_and_isolates_accounts(self):
        headers_a = self._register_and_login("quiz_a@example.com")
        headers_b = self._register_and_login("quiz_b@example.com")

        subj = self.client.post(
            "/subjects",
            json={"name": "Data Structures", "code": "DSA"},
            headers=headers_a,
        )
        subject_id = subj.json()["id"]

        # 1. Generate non-AI practice quiz when AI_ENABLED=false
        gen = self.client.post(
            "/quizzes/generate",
            json={
                "source_type": "subject",
                "subject_id": subject_id,
                "question_type": "mixed",
                "difficulty": "easy",
                "question_count": 3,
                "time_limit_minutes": 10,
                "consent_confirmed": False,
            },
            headers=headers_a,
        )
        self.assertEqual(gen.status_code, 201, gen.text)
        quiz_id = gen.json()["quiz"]["id"]
        questions = gen.json()["questions"]
        self.assertEqual(len(questions), 3)
        # Ensure correct_answer & explanation are NOT exposed during quiz taking
        for q in questions:
            self.assertNotIn("correct_answer", q)
            self.assertNotIn("explanation", q)

        # 2. Mocked AI quiz generation
        self.ai_service = CentralAIService(
            settings=make_settings(ai_enabled=True),
            provider_override=MockQuizAIProvider(),
        )
        ai_quiz = self.client.post(
            "/quizzes/generate",
            json={
                "source_type": "subject",
                "subject_id": subject_id,
                "question_type": "mixed",
                "difficulty": "medium",
                "question_count": 2,
                "consent_confirmed": True,
            },
            headers=headers_a,
        )
        self.assertEqual(ai_quiz.status_code, 201, ai_quiz.text)
        ai_quiz_id = ai_quiz.json()["quiz"]["id"]
        ai_qs = ai_quiz.json()["questions"]
        self.assertTrue(ai_quiz.json()["quiz"]["ai_used"])

        # 3. Submit attempt -> backend calculates score (1/2 = 50.0%)
        submit_res = self.client.post(
            f"/quizzes/{ai_quiz_id}/attempts/submit",
            json={
                "answers": [
                    {"question_id": ai_qs[0]["id"], "selected_answer": "Hash Table"},
                    {"question_id": ai_qs[1]["id"], "selected_answer": "True"},
                ],
                "time_taken_seconds": 45,
            },
            headers=headers_a,
        )
        self.assertEqual(submit_res.status_code, 200, submit_res.text)
        self.assertEqual(submit_res.json()["attempt"]["correct_count"], 1)
        self.assertEqual(submit_res.json()["attempt"]["score_percent"], 50.0)
        attempt_id = submit_res.json()["attempt"]["id"]

        # 4. History & subject performance
        hist = self.client.get("/quizzes/attempts/history", headers=headers_a)
        self.assertEqual(hist.status_code, 200)
        self.assertEqual(len(hist.json()["attempts"]), 1)
        self.assertEqual(hist.json()["subject_performance"][0]["average_score"], 50.0)

        # 5. Cross-account isolation
        self.assertEqual(self.client.get(f"/quizzes/{ai_quiz_id}", headers=headers_b).status_code, 404)
        self.assertEqual(self.client.get(f"/quizzes/attempts/{attempt_id}", headers=headers_b).status_code, 404)
        self.assertEqual(self.client.delete(f"/quizzes/{quiz_id}", headers=headers_b).status_code, 404)


if __name__ == "__main__":
    unittest.main()

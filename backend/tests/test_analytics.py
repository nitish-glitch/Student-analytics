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


@compiles(LONGTEXT, "sqlite")
def _compile_longtext_sqlite(_type, _compiler, **_kw):
    return "TEXT"


class PerformanceAnalyticsTests(unittest.TestCase):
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

    def _register_and_login(self, email: str, full_name: str) -> dict[str, str]:
        reg = self.client.post(
            "/auth/register",
            json={"full_name": full_name, "email": email, "password": "Password123!"},
        )
        self.assertEqual(reg.status_code, 201, reg.text)
        login = self.client.post(
            "/auth/login",
            json={"email": email, "password": "Password123!"},
        )
        self.assertEqual(login.status_code, 200, login.text)
        return {"Authorization": f"Bearer {login.json()['access_token']}"}

    def test_real_analytics_calculation_and_student_isolation(self):
        headers_a = self._register_and_login("analytics_a@example.com", "Student A")
        headers_b = self._register_and_login("analytics_b@example.com", "Student B")

        # Auth guard check
        self.assertEqual(self.client.get("/analytics/summary").status_code, 401)
        self.assertEqual(self.client.get("/analytics/dashboard").status_code, 401)

        # Fresh user starts with honest zeros and None avg score
        initial_resp = self.client.get("/analytics/dashboard", headers=headers_a)
        self.assertEqual(initial_resp.status_code, 200, initial_resp.text)
        initial = initial_resp.json()
        self.assertEqual(initial["kpi"]["subjects_count"], 0)
        self.assertEqual(initial["kpi"]["quizzes_taken_count"], 0)
        self.assertIsNone(initial["kpi"]["average_quiz_score"])
        self.assertEqual(initial["kpi"]["study_streak_days"], 0)
        self.assertEqual(initial["strong_topics"], [])
        self.assertEqual(initial["weak_topics"], [])

        # Student A creates a subject, manual quiz (2 questions), submits 1 correct / 1 wrong, creates career roadmap & toggles milestone
        sub_resp = self.client.post(
            "/subjects",
            json={"name": "Operating Systems", "code": "CS301", "description": "OS concepts"},
            headers=headers_a,
        )
        self.assertEqual(sub_resp.status_code, 201, sub_resp.text)
        subject_id = sub_resp.json()["id"]

        quiz_resp = self.client.post(
            "/quizzes/manual",
            json={
                "subject_id": subject_id,
                "title": "OS Check",
                "difficulty": "medium",
                "questions": [
                    {
                        "question_type": "true_false",
                        "question_text": "Deadlock requires circular wait as one of the Coffman conditions.",
                        "options": ["True", "False"],
                        "correct_answer": "True",
                        "explanation": "Coffman conditions include mutual exclusion, hold and wait, no preemption, circular wait.",
                        "topic_tag": "Deadlocks",
                    },
                    {
                        "question_type": "mcq",
                        "question_text": "Which structure handles FIFO ready queues?",
                        "options": ["Queue", "Stack", "Heap", "Graph"],
                        "correct_answer": "Queue",
                        "explanation": "FCFS scheduling uses FIFO queues.",
                        "topic_tag": "Scheduling",
                    },
                ],
            },
            headers=headers_a,
        )
        self.assertEqual(quiz_resp.status_code, 201, quiz_resp.text)
        quiz = quiz_resp.json()

        quiz_id = quiz["quiz"]["id"]
        q1, q2 = quiz["questions"][0], quiz["questions"][1]
        submit_resp = self.client.post(
            f"/quizzes/{quiz_id}/attempts/submit",
            json={
                "answers": [
                    {"question_id": q1["id"], "selected_answer": "True"},
                    {"question_id": q2["id"], "selected_answer": "Stack"},
                ],
                "time_taken_seconds": 45,
            },
            headers=headers_a,
        )
        self.assertEqual(submit_resp.status_code, 200, submit_resp.text)

        rm_resp = self.client.post(
            "/career/generate",
            json={
                "target_role": "Backend & Cloud Systems Engineer",
                "career_goal": "Learn OS and APIs",
                "interests": ["Systems"],
                "existing_skills": ["Python"],
                "consent_confirmed": False,
            },
            headers=headers_a,
        )
        self.assertEqual(rm_resp.status_code, 201, rm_resp.text)
        ms_id = rm_resp.json()["milestones"][0]["id"]
        self.client.patch(
            f"/career/milestones/{ms_id}",
            json={"is_completed": True},
            headers=headers_a,
        )

        # Verify updated analytics for Student A
        dash_resp = self.client.get("/analytics/dashboard", headers=headers_a)
        self.assertEqual(dash_resp.status_code, 200, dash_resp.text)
        dash = dash_resp.json()
        self.assertEqual(dash["kpi"]["subjects_count"], 1)
        self.assertEqual(dash["kpi"]["quizzes_taken_count"], 1)
        self.assertEqual(dash["kpi"]["average_quiz_score"], 50.0)
        self.assertGreaterEqual(dash["kpi"]["study_streak_days"], 1)
        self.assertEqual(dash["kpi"]["completed_milestones"], 1)

        strong_tags = {t["topic_tag"] for t in dash["strong_topics"]}
        weak_tags = {t["topic_tag"] for t in dash["weak_topics"]}
        self.assertIn("Deadlocks", strong_tags)
        self.assertIn("Scheduling", weak_tags)
        self.assertEqual(len(dash["subject_breakdown"]), 1)
        self.assertEqual(dash["subject_breakdown"][0]["average_score"], 50.0)

        # Student B remains completely isolated at zero
        b_summary = self.client.get("/analytics/summary", headers=headers_b)
        self.assertEqual(b_summary.status_code, 200)
        self.assertEqual(b_summary.json()["subjects_count"], 0)
        self.assertEqual(b_summary.json()["quizzes_taken_count"], 0)
        self.assertIsNone(b_summary.json()["average_quiz_score"])


if __name__ == "__main__":
    unittest.main()

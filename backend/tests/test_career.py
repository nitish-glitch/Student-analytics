import json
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


class MockCareerAIProvider:
    name = "mock-gemini"

    def generate(self, request, model, timeout_ms, max_output_tokens):
        return json.dumps(
            {
                "skill_gaps": ["Kubernetes", "Distributed Tracing"],
                "roadmap_summary": "AI-tailored roadmap for backend and cloud mastery.",
                "stages": [
                    {
                        "stage": "foundation",
                        "title": "Systems Basics",
                        "overview": "Strengthen OS and networking core.",
                        "skills": ["Linux", "HTTP"],
                        "milestones": [
                            {
                                "title": "Build Threaded TCP Client",
                                "description": "Implement resilient socket timeouts and retries.",
                                "milestone_type": "skill",
                            }
                        ],
                    },
                    {
                        "stage": "intermediate",
                        "title": "Service Design",
                        "overview": "Build reliable FastAPI and SQL backends.",
                        "skills": ["FastAPI", "SQL"],
                        "milestones": [
                            {
                                "title": "Index Multi-Tenant Queries",
                                "description": "Benchmark indexed lookups in SQL.",
                                "milestone_type": "coursework",
                            }
                        ],
                    },
                    {
                        "stage": "advanced",
                        "title": "Orchestration",
                        "overview": "Deploy and observe distributed workloads.",
                        "skills": ["Kubernetes", "Distributed Tracing"],
                        "milestones": [
                            {
                                "title": "Containerize API Service",
                                "description": "Package API with health probes.",
                                "milestone_type": "project",
                            }
                        ],
                    },
                    {
                        "stage": "projects",
                        "title": "Interview Readiness",
                        "overview": "Present architecture trade-offs clearly.",
                        "skills": ["System Design"],
                        "milestones": [
                            {
                                "title": "Mock Rate-Limiter Design",
                                "description": "Walk through token bucket scalability.",
                                "milestone_type": "interview",
                            }
                        ],
                    },
                ],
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


class CareerRoadmapTests(unittest.TestCase):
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
        self.ai_enabled = False

        def override_get_db():
            db = self.TestingSessionLocal()
            try:
                yield db
            finally:
                db.close()

        def override_get_ai_service():
            return CentralAIService(
                settings=make_settings(ai_enabled=self.ai_enabled),
                provider_override=MockCareerAIProvider(),
            )

        app.dependency_overrides[get_db] = override_get_db
        app.dependency_overrides[get_ai_service] = override_get_ai_service
        self.client = TestClient(app)

    def tearDown(self):
        app.dependency_overrides.clear()

    def _register_and_login(self, email: str, full_name: str) -> dict[str, str]:
        reg_resp = self.client.post(
            "/auth/register",
            json={
                "full_name": full_name,
                "email": email,
                "password": "Password123!",
            },
        )
        self.assertEqual(reg_resp.status_code, 201, reg_resp.text)

        login_resp = self.client.post(
            "/auth/login",
            json={"email": email, "password": "Password123!"},
        )
        self.assertEqual(login_resp.status_code, 200, login_resp.text)
        token = login_resp.json()["access_token"]
        return {"Authorization": f"Bearer {token}"}

    def test_career_roadmap_generation_milestone_tracking_and_isolation(self):
        student_a_headers = self._register_and_login("student_a@example.com", "Student A")
        student_b_headers = self._register_and_login("student_b@example.com", "Student B")

        unauth_resp = self.client.get("/career/roles")
        self.assertEqual(unauth_resp.status_code, 401)

        roles_resp = self.client.get("/career/roles", headers=student_a_headers)
        self.assertEqual(roles_resp.status_code, 200, roles_resp.text)
        roles = roles_resp.json()
        self.assertGreaterEqual(len(roles), 5)

        gen_resp = self.client.post(
            "/career/generate",
            json={
                "target_role": "AI / Machine Learning Engineer",
                "career_goal": "Secure an ML internship by final year",
                "interests": ["LLMs", "Backend APIs"],
                "existing_skills": ["Python", "PyTorch"],
                "consent_confirmed": False,
            },
            headers=student_a_headers,
        )
        self.assertEqual(gen_resp.status_code, 201, gen_resp.text)
        roadmap = gen_resp.json()
        self.assertFalse(roadmap["ai_used"])
        self.assertEqual(roadmap["completed_milestones"], 0)
        self.assertGreater(roadmap["total_milestones"], 0)
        self.assertNotIn("Python", roadmap["skill_gaps"])
        self.assertNotIn("PyTorch", roadmap["skill_gaps"])
        self.assertIn("Scikit-Learn", roadmap["skill_gaps"])

        first_milestone_id = roadmap["milestones"][0]["id"]
        toggle_resp = self.client.patch(
            f"/career/milestones/{first_milestone_id}",
            json={"is_completed": True},
            headers=student_a_headers,
        )
        self.assertEqual(toggle_resp.status_code, 200, toggle_resp.text)
        updated = toggle_resp.json()
        self.assertEqual(updated["completed_milestones"], 1)
        self.assertGreater(updated["completion_percentage"], 0.0)

        # AI-enabled consented mode uses mock provider
        self.ai_enabled = True
        ai_resp = self.client.post(
            "/career/generate",
            json={
                "target_role": "Backend & Cloud Systems Engineer",
                "career_goal": "Prepare for cloud backend engineering roles",
                "interests": ["Distributed Systems"],
                "existing_skills": ["Python", "SQL"],
                "consent_confirmed": True,
            },
            headers=student_a_headers,
        )
        self.assertEqual(ai_resp.status_code, 201, ai_resp.text)
        ai_roadmap = ai_resp.json()
        self.assertTrue(ai_roadmap["ai_used"])
        self.assertEqual(ai_roadmap["provider"], "mock-gemini")
        self.assertEqual(len(ai_roadmap["milestones"]), 4)

        # Cross-user isolation
        self.assertEqual(
            self.client.get(f"/career/roadmaps/{roadmap['id']}", headers=student_b_headers).status_code,
            404,
        )
        self.assertEqual(
            self.client.patch(
                f"/career/milestones/{first_milestone_id}",
                json={"is_completed": False},
                headers=student_b_headers,
            ).status_code,
            404,
        )
        self.assertEqual(
            self.client.delete(f"/career/roadmaps/{roadmap['id']}", headers=student_b_headers).status_code,
            404,
        )

        # Delete as owner
        del_resp = self.client.delete(f"/career/roadmaps/{roadmap['id']}", headers=student_a_headers)
        self.assertEqual(del_resp.status_code, 204)
        self.assertEqual(
            self.client.get(f"/career/roadmaps/{roadmap['id']}", headers=student_a_headers).status_code,
            404,
        )


if __name__ == "__main__":
    unittest.main()

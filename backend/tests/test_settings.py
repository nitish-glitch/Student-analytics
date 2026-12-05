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


class SettingsAndAccountTests(unittest.TestCase):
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

    def test_settings_preferences_storage_and_password_change(self):
        self.assertEqual(self.client.get("/settings").status_code, 401)

        headers_a = self._register_and_login("settings_a@example.com", "Settings Student A")
        headers_b = self._register_and_login("settings_b@example.com", "Settings Student B")

        # Initial settings fetch creates defaults cleanly
        get_resp = self.client.get("/settings", headers=headers_a)
        self.assertEqual(get_resp.status_code, 200, get_resp.text)
        data = get_resp.json()
        self.assertFalse(data["account_deletion_enabled"])
        self.assertEqual(data["preferences"]["preferred_ai_tone"], "balanced")
        self.assertEqual(data["storage_usage"]["total_bytes"], 0)

        # Update preferences
        patch_resp = self.client.patch(
            "/settings",
            json={
                "study_reminders": False,
                "preferred_ai_tone": "concise",
                "ai_default_consent": True,
            },
            headers=headers_a,
        )
        self.assertEqual(patch_resp.status_code, 200, patch_resp.text)
        self.assertFalse(patch_resp.json()["preferences"]["study_reminders"])
        self.assertEqual(patch_resp.json()["preferences"]["preferred_ai_tone"], "concise")

        # Student B still has defaults (isolation check)
        b_resp = self.client.get("/settings", headers=headers_b)
        self.assertEqual(b_resp.status_code, 200)
        self.assertTrue(b_resp.json()["preferences"]["study_reminders"])
        self.assertEqual(b_resp.json()["preferences"]["preferred_ai_tone"], "balanced")

        # Reject wrong current password
        bad_pw_resp = self.client.post(
            "/auth/change-password",
            json={"current_password": "WrongPassword!", "new_password": "NewPassword123!"},
            headers=headers_a,
        )
        self.assertEqual(bad_pw_resp.status_code, 400)

        # Update password validly
        ok_pw_resp = self.client.post(
            "/auth/change-password",
            json={"current_password": "Password123!", "new_password": "NewPassword123!"},
            headers=headers_a,
        )
        self.assertEqual(ok_pw_resp.status_code, 200, ok_pw_resp.text)

        # Old password rejected, new password succeeds
        self.assertEqual(
            self.client.post(
                "/auth/login",
                json={"email": "settings_a@example.com", "password": "Password123!"},
            ).status_code,
            401,
        )
        self.assertEqual(
            self.client.post(
                "/auth/login",
                json={"email": "settings_a@example.com", "password": "NewPassword123!"},
            ).status_code,
            200,
        )


if __name__ == "__main__":
    unittest.main()

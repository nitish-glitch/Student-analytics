import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.dialects.mysql import LONGTEXT
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool


@compiles(LONGTEXT, "sqlite")
def _compile_longtext_for_sqlite(_type, _compiler, **_kw):
    return "TEXT"

from app import file_storage
from app.ai_service import (
    AIConfigurationError,
    AIDisabledError,
    AIRateLimitError,
    AISettings,
    AITimeoutError,
    CentralAIService,
)
from app.database import Base, get_db
from app.document_ai import get_ai_service
from app.main import app
from app.models import (
    Document,
    DocumentAIOutput,
    DocumentChatMessage,
    DocumentChatSession,
)


class ScriptedMockProvider:
    name = "mock-gemini"

    def __init__(self, handler):
        self.handler = handler
        self.calls = []

    def generate(self, request, model, timeout_ms, max_output_tokens):
        self.calls.append(request)
        return self.handler(request, len(self.calls))


def make_test_settings(**overrides) -> AISettings:
    base = {
        "ai_enabled": True,
        "provider": "gemini",
        "model": "gemini-3.6-flash",
        "gemini_api_key": "mock-key",
        "timeout_ms": 5000,
        "max_retries": 0,
        "max_input_chars": 45000,
        "max_output_tokens": 2048,
        "user_requests_per_minute": 30,
        "max_concurrent_requests": 4,
    }
    base.update(overrides)
    return AISettings(**base)


class Module1AIPDFIntegrationTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.orig_storage_dir = file_storage.PDF_STORAGE_DIR
        file_storage.PDF_STORAGE_DIR = Path(self.temp_dir.name)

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

        self.ai_handler = self._default_ai_handler
        self.provider = ScriptedMockProvider(lambda req, n: self.ai_handler(req, n))
        self.mock_ai_service = CentralAIService(
            settings=make_test_settings(),
            provider_override=self.provider,
        )

        app.dependency_overrides[get_db] = override_get_db
        app.dependency_overrides[get_ai_service] = lambda: self.mock_ai_service
        self.client = TestClient(app)

    def tearDown(self):
        app.dependency_overrides.clear()
        file_storage.PDF_STORAGE_DIR = self.orig_storage_dir
        self.engine.dispose()
        self.temp_dir.cleanup()

    @staticmethod
    def _default_ai_handler(request, _call_num):
        schema_name = request.response_schema.__name__ if request.response_schema else ""
        if schema_name == "SummaryAIContent":
            return json.dumps(
                {
                    "title": "Operating Systems Overview",
                    "overview": "Explains process scheduling and virtual memory.",
                    "main_topics": ["Scheduling", "Virtual Memory"],
                    "important_concepts": [
                        {
                            "term": "Deadlock",
                            "explanation": "Processes waiting indefinitely for resources.",
                        }
                    ],
                    "key_takeaways": ["Round Robin gives fair CPU slices."],
                    "cited_pages": [1, 2, 999],
                }
            )
        if schema_name == "NotesAIContent":
            return json.dumps(
                {
                    "title": "OS Study Notes",
                    "topic_explanations": [
                        {
                            "topic": "CPU Scheduling",
                            "explanation": "Allocates CPU to ready processes.",
                            "step_by_step": ["Pick ready process", "Run for time quantum"],
                            "page_references": [1, 404],
                        }
                    ],
                    "important_definitions": [
                        {"term": "Thread", "definition": "Lightweight unit of execution."}
                    ],
                    "key_concepts": ["Context switching"],
                    "formulas": ["Turnaround Time = Completion - Arrival"],
                    "examples": ["Quantum = 4ms in Round Robin"],
                    "revision_points": ["Check preemptive vs non-preemptive"],
                    "exam_prep_notes": ["Practice Gantt charts"],
                    "cited_pages": [1, 2],
                }
            )
        if schema_name == "QuestionsAIContent":
            return json.dumps(
                {
                    "practice_disclaimer": "Model text",
                    "questions": [
                        {
                            "category": "2_mark",
                            "difficulty": "easy",
                            "question": "Define deadlock.",
                            "options": [],
                            "suggested_answer": "Circular wait for resources.",
                            "explanation": "Four Coffman conditions must hold.",
                            "cited_pages": [2, 888],
                        }
                    ],
                }
            )
        if schema_name == "ChatAIContent":
            student_q = request.prompt.rsplit("STUDENT QUESTION:", 1)[-1].lower()
            if "time quantum" in student_q:
                return json.dumps(
                    {
                        "answer": "Round Robin uses a fixed time quantum to share the CPU fairly.",
                        "found_in_document": True,
                        "cited_pages": [1, 777],
                    }
                )
            return json.dumps(
                {
                    "answer": "That topic is not present in the uploaded PDF.",
                    "found_in_document": False,
                    "cited_pages": [1],
                }
            )
        return "{}"

    def _register_and_login(self, email: str, full_name: str = "Test Student") -> dict[str, str]:
        res = self.client.post(
            "/auth/register",
            json={"full_name": full_name, "email": email, "password": "Password123!"},
        )
        self.assertEqual(res.status_code, 201, res.text)
        login = self.client.post(
            "/auth/login",
            json={"email": email, "password": "Password123!"},
        )
        self.assertEqual(login.status_code, 200, login.text)
        token = login.json()["access_token"]
        return {"Authorization": f"Bearer {token}"}

    def _create_subject_and_pdf(
        self,
        headers: dict[str, str],
        code: str = "OS101",
        extracted: bool = True,
    ) -> tuple[int, int]:
        subj = self.client.post(
            "/subjects",
            json={"name": "Operating Systems", "code": code, "description": "Core OS"},
            headers=headers,
        )
        self.assertEqual(subj.status_code, 201, subj.text)
        subject_id = subj.json()["id"]

        pdf_bytes = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"
        upload = self.client.post(
            "/documents/upload",
            data={"subject_id": str(subject_id)},
            files={"file": ("os_notes.pdf", pdf_bytes, "application/pdf")},
            headers=headers,
        )
        self.assertEqual(upload.status_code, 201, upload.text)
        doc_id = upload.json()["id"]

        if extracted:
            with self.TestingSessionLocal() as db:
                doc = db.query(Document).filter(Document.id == doc_id).first()
                doc.page_count = 2
                doc.extraction_status = "completed"
                doc.extracted_text = (
                    "[Page 1]\nCPU scheduling uses Round Robin with a time quantum.\n\n"
                    "[Page 2]\nDeadlock occurs when processes hold and wait for resources."
                )
                db.commit()

        return subject_id, doc_id

    def test_full_module1_ai_workflows_persistence_isolation_and_cascade(self):
        headers_a = self._register_and_login("student_a@example.com", "Student A")
        headers_b = self._register_and_login("student_b@example.com", "Student B")

        _, pending_doc_id = self._create_subject_and_pdf(headers_a, code="OS00", extracted=False)
        _, doc_id = self._create_subject_and_pdf(headers_a, code="OS101", extracted=True)

        # 1. Status endpoint
        status_res = self.client.get("/documents/ai/status", headers=headers_a)
        self.assertEqual(status_res.status_code, 200)
        self.assertTrue(status_res.json()["enabled"])

        # 2. Consent required
        no_consent = self.client.post(
            f"/documents/{doc_id}/summary",
            json={"mode": "short", "consent_confirmed": False},
            headers=headers_a,
        )
        self.assertEqual(no_consent.status_code, 400)

        # 3. Pending PDF blocked
        pending_res = self.client.post(
            f"/documents/{pending_doc_id}/summary",
            json={"mode": "short", "consent_confirmed": True},
            headers=headers_a,
        )
        self.assertEqual(pending_res.status_code, 400)

        # 4. Summary generation, page filtering (999 stripped), persistence & versioning
        s1 = self.client.post(
            f"/documents/{doc_id}/summary",
            json={"mode": "short", "consent_confirmed": True},
            headers=headers_a,
        )
        self.assertEqual(s1.status_code, 201, s1.text)
        self.assertEqual(s1.json()["version"], 1)
        self.assertEqual(s1.json()["cited_pages"], [1, 2])

        s2 = self.client.post(
            f"/documents/{doc_id}/summary",
            json={"mode": "exam_focused", "consent_confirmed": True},
            headers=headers_a,
        )
        self.assertEqual(s2.status_code, 201)
        self.assertEqual(s2.json()["version"], 2)

        saved_summaries = self.client.get(f"/documents/{doc_id}/summary", headers=headers_a)
        self.assertEqual(saved_summaries.status_code, 200)
        self.assertEqual(len(saved_summaries.json()), 2)

        # 5. Study notes generation & retrieval (404 page stripped)
        notes = self.client.post(
            f"/documents/{doc_id}/notes",
            json={"mode": "detailed", "consent_confirmed": True},
            headers=headers_a,
        )
        self.assertEqual(notes.status_code, 201, notes.text)
        self.assertEqual(notes.json()["content"]["topic_explanations"][0]["page_references"], [1])

        saved_notes = self.client.get(f"/documents/{doc_id}/notes", headers=headers_a)
        self.assertEqual(len(saved_notes.json()), 1)

        # 6. Important questions generation & disclaimer override
        questions = self.client.post(
            f"/documents/{doc_id}/questions",
            json={
                "question_count": 3,
                "difficulty": "easy",
                "categories": ["2_mark"],
                "consent_confirmed": True,
            },
            headers=headers_a,
        )
        self.assertEqual(questions.status_code, 201, questions.text)
        self.assertIn("not guaranteed exam questions", questions.json()["content"]["practice_disclaimer"])
        self.assertEqual(questions.json()["cited_pages"], [2])

        # 7. Chat with PDF (grounded + ungrounded + follow-up)
        chat1 = self.client.post(
            f"/documents/{doc_id}/chat",
            json={"message": "What is a time quantum?", "consent_confirmed": True},
            headers=headers_a,
        )
        self.assertEqual(chat1.status_code, 200, chat1.text)
        session_id = chat1.json()["session"]["id"]
        self.assertTrue(chat1.json()["assistant_message"]["is_grounded"])
        self.assertEqual(chat1.json()["assistant_message"]["cited_pages"], [1])

        chat_ungrounded = self.client.post(
            f"/documents/{doc_id}/chat",
            json={
                "session_id": session_id,
                "message": "What is the recipe for pasta?",
                "consent_confirmed": True,
            },
            headers=headers_a,
        )
        self.assertEqual(chat_ungrounded.status_code, 200)
        self.assertFalse(chat_ungrounded.json()["assistant_message"]["is_grounded"])
        self.assertEqual(chat_ungrounded.json()["assistant_message"]["cited_pages"], [])

        session_detail = self.client.get(
            f"/documents/{doc_id}/chat/sessions/{session_id}",
            headers=headers_a,
        )
        self.assertEqual(session_detail.status_code, 200)
        self.assertEqual(len(session_detail.json()["messages"]), 4)

        # 8. Cross-account isolation (Student B blocked from Student A's PDF & chat)
        for method, url, body in [
            ("get", f"/documents/{doc_id}/summary", None),
            ("post", f"/documents/{doc_id}/summary", {"mode": "short", "consent_confirmed": True}),
            ("get", f"/documents/{doc_id}/chat/sessions", None),
            ("get", f"/documents/{doc_id}/chat/sessions/{session_id}", None),
            ("post", f"/documents/{doc_id}/chat", {"message": "Hi", "consent_confirmed": True}),
        ]:
            resp = (
                self.client.get(url, headers=headers_b)
                if method == "get"
                else self.client.post(url, json=body, headers=headers_b)
            )
            self.assertEqual(resp.status_code, 404, f"Expected 404 for {url}")

        # 9. Document deletion cascades AI outputs & chat history with zero orphans
        delete_res = self.client.delete(f"/documents/{doc_id}", headers=headers_a)
        self.assertEqual(delete_res.status_code, 204)

        with self.TestingSessionLocal() as db:
            self.assertEqual(db.query(DocumentAIOutput).count(), 0)
            self.assertEqual(db.query(DocumentChatSession).count(), 0)
            self.assertEqual(db.query(DocumentChatMessage).count(), 0)

    def test_error_mapping_for_disabled_missing_key_timeout_ratelimit_and_bad_json(self):
        headers = self._register_and_login("errors@example.com", "Error Tester")
        _, doc_id = self._create_subject_and_pdf(headers, code="ERR1", extracted=True)

        # Disabled AI -> 503
        self.mock_ai_service = CentralAIService(
            settings=make_test_settings(ai_enabled=False),
            provider_override=self.provider,
        )
        r_disabled = self.client.post(
            f"/documents/{doc_id}/summary",
            json={"mode": "short", "consent_confirmed": True},
            headers=headers,
        )
        self.assertEqual(r_disabled.status_code, 503)

        # Missing key -> 503
        self.mock_ai_service = CentralAIService(
            settings=make_test_settings(ai_enabled=True, gemini_api_key=""),
            provider_override=None,
        )
        r_nokey = self.client.post(
            f"/documents/{doc_id}/summary",
            json={"mode": "short", "consent_confirmed": True},
            headers=headers,
        )
        self.assertEqual(r_nokey.status_code, 503)

        # Timeout -> 504
        self.mock_ai_service = CentralAIService(
            settings=make_test_settings(),
            provider_override=ScriptedMockProvider(
                lambda _req, _n: (_ for _ in ()).throw(AITimeoutError())
            ),
        )
        r_timeout = self.client.post(
            f"/documents/{doc_id}/summary",
            json={"mode": "short", "consent_confirmed": True},
            headers=headers,
        )
        self.assertEqual(r_timeout.status_code, 504)

        # Rate limit -> 429
        self.mock_ai_service = CentralAIService(
            settings=make_test_settings(),
            provider_override=ScriptedMockProvider(
                lambda _req, _n: (_ for _ in ()).throw(AIRateLimitError())
            ),
        )
        r_rate = self.client.post(
            f"/documents/{doc_id}/summary",
            json={"mode": "short", "consent_confirmed": True},
            headers=headers,
        )
        self.assertEqual(r_rate.status_code, 429)

        # Malformed AI JSON -> 502
        self.mock_ai_service = CentralAIService(
            settings=make_test_settings(),
            provider_override=ScriptedMockProvider(lambda _req, _n: "not json"),
        )
        r_bad_json = self.client.post(
            f"/documents/{doc_id}/summary",
            json={"mode": "short", "consent_confirmed": True},
            headers=headers,
        )
        self.assertEqual(r_bad_json.status_code, 502)


if __name__ == "__main__":
    unittest.main()

# API Documentation — EduAI Backend

* **Base URL (local development)**: `http://127.0.0.1:8000`
* **Interactive Swagger Docs**: `http://127.0.0.1:8000/docs`
* **Authentication**: Protected endpoints require `Authorization: Bearer <access_token>` (HS256 JWT).

---

## 1. System Endpoints (`backend/app/main.py`)
| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | Returns welcome message and running status |
| `GET` | `/health` | Public | Safe non-secret health check (`status`, `database`, `ai_service`) |

---

## 2. Authentication & Profile (`backend/app/auth.py`)
| Method | Path | Auth | Status Codes | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Public | `201`, `400`, `422` | Creates student (`role="student"`). Requires `full_name` (2–100), `email`, `password` (8–128). |
| `POST` | `/auth/login` | Public | `200`, `401`, `403`, `422` | Verifies email + password and active status; returns `access_token`, `token_type`, and `user`. |
| `GET` | `/auth/me` | Bearer | `200`, `401` | Returns current authenticated `UserResponse`. |
| `PATCH` | `/auth/me` | Bearer | `200`, `401`, `422` | Updates `full_name` (required by `UserUpdate`) and optional `course`, `semester`, `specialization`, `institution`. |
| `POST` | `/auth/change-password` | Bearer | `200`, `400`, `401`, `422` | Verifies `current_password` and updates Argon2 hash (`new_password` 8–128 chars). |

---

## 3. Subject Workspace (`backend/app/subjects.py`)
All routes are scoped to `Subject.user_id == current_user.id`.

| Method | Path | Auth | Status Codes | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/subjects` | Bearer | `201`, `401`, `409`, `422` | Creates a subject (`name` 2–150, `code` 1–20 auto-uppercased, optional `description` <= 500). `409` on duplicate code per student. |
| `GET` | `/subjects` | Bearer | `200`, `401` | Lists all subjects owned by the student (newest first). |
| `GET` | `/subjects/{subject_id}` | Bearer | `200`, `401`, `404` | Returns one owned subject. |
| `PATCH` | `/subjects/{subject_id}` | Bearer | `200`, `401`, `404`, `409`, `422` | Partial update; prevents duplicate code (`409`) and null required fields. |
| `DELETE` | `/subjects/{subject_id}` | Bearer | `204`, `401`, `404`, `409` | Deletes subject; returns `409` if related `documents` exist (`ON DELETE RESTRICT`). |

---

## 4. AI PDF Assistant / Documents (`backend/app/documents.py`)
All routes verify ownership through `Subject.user_id == current_user.id`.

| Method | Path | Auth | Status Codes | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/documents/upload` | Bearer | `201`, `400`, `401`, `404`, `413`, `500` | Multipart `FormData` (`subject_id`, `file`). Checks `.pdf` extension, `%PDF-` signature, max `20 MiB` per file, and `250 MB` per-account storage quota. |
| `GET` | `/documents` | Bearer | `200`, `401`, `404`, `422` | Lists student's documents (optional `?subject_id=&limit=&offset=`). Defers `extracted_text`. |
| `GET` | `/documents/{document_id}` | Bearer | `200`, `401`, `404` | Returns `DocumentDetailResponse` including `extraction_error`. |
| `POST` | `/documents/{document_id}/extract` | Bearer | `200`, `401`, `404`, `409`, `500` | Locks row, extracts page-numbered text via `pypdf` (`300` pages / `1,000,000` chars max). Statuses: `pending`, `processing`, `completed`, `no_text`, `failed`. |
| `GET` | `/documents/{document_id}/text` | Bearer | `200`, `401`, `404` | Returns `DocumentTextResponse` including `extracted_text`. |
| `GET` | `/documents/{document_id}/download` | Bearer | `200`, `401`, `404` | Streams stored PDF via `FileResponse` with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`. |
| `DELETE` | `/documents/{document_id}` | Bearer | `204`, `401`, `404`, `409`, `500` | Rejects deletion if `extraction_status == "processing"` (`409`). Deletes DB record then local PDF file. |

---

## 5. AI PDF Learning Tools (`backend/app/document_ai.py`)
All routes require authentication, verify document ownership (`Subject.user_id == current_user.id`), require `extraction_status == "completed"`, and require explicit `consent_confirmed: true` for generation/chat calls.

| Method | Path | Auth | Status Codes | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/documents/ai/status` | Bearer | `200`, `401` | Returns non-secret AI status (`enabled`, `provider`, `model`, `configured`, `privacy_notice`). |
| `GET` | `/documents/{document_id}/summary` | Bearer | `200`, `401`, `404` | Lists saved summary versions (newest first). |
| `POST` | `/documents/{document_id}/summary` | Bearer | `201`, `400`, `401`, `404`, `429`, `502`, `503`, `504` | Generates & saves summary (`mode`: `short`, `detailed`, `exam_focused`). |
| `GET` | `/documents/{document_id}/notes` | Bearer | `200`, `401`, `404` | Lists saved study notes versions (newest first). |
| `POST` | `/documents/{document_id}/notes` | Bearer | `201`, `400`, `401`, `404`, `429`, `502`, `503`, `504` | Generates & saves structured notes (`mode`: `short`, `detailed`, `exam_focused`). |
| `GET` | `/documents/{document_id}/questions` | Bearer | `200`, `401`, `404` | Lists saved practice question sets. |
| `POST` | `/documents/{document_id}/questions` | Bearer | `201`, `400`, `401`, `404`, `429`, `502`, `503`, `504` | Generates & saves practice questions (`question_count` 1–20, `difficulty`, `categories`). |
| `GET` | `/documents/{document_id}/chat/sessions` | Bearer | `200`, `401`, `404` | Lists PDF chat conversations owned by the student. |
| `POST` | `/documents/{document_id}/chat/sessions` | Bearer | `201`, `400`, `401`, `404` | Creates a new chat conversation session. |
| `GET` | `/documents/{document_id}/chat/sessions/{session_id}` | Bearer | `200`, `401`, `404` | Returns session metadata and ordered message history. |
| `POST` | `/documents/{document_id}/chat` | Bearer | `200`, `400`, `401`, `404`, `429`, `502`, `503`, `504` | Retrieves top relevant `[Page N]` chunks (TF-IDF), sends bounded history + question, validates cited pages, and saves turns. |

---

## 6. Previous Year Question Paper Analysis (`backend/app/pyq.py`)
All routes require authentication and enforce student ownership (`user_id == current_user.id`).

| Method | Path | Auth | Status Codes | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/pyq/papers/upload` | Bearer | `201`, `400`, `401`, `404`, `413`, `500` | Multipart upload (`subject_id`, `exam_title`, `exam_year`, `semester_label`, optional `total_marks`, `file` PDF <= `20 MiB`). |
| `GET` | `/pyq/papers` | Bearer | `200`, `401`, `404` | Lists papers with optional filters (`?subject_id=&exam_year=&semester_label=`). |
| `GET` | `/pyq/papers/{paper_id}` | Bearer | `200`, `401`, `404` | Returns metadata for one question paper. |
| `POST` | `/pyq/papers/{paper_id}/extract` | Bearer | `200`, `401`, `404`, `409` | Extracts `[Page N]` text via `pypdf` from `backend/uploads/pyqs/user_{id}/`. |
| `GET` | `/pyq/papers/{paper_id}/text` | Bearer | `200`, `401`, `404` | Returns extracted text of the question paper. |
| `GET` | `/pyq/papers/{paper_id}/download` | Bearer | `200`, `401`, `404` | Streams original PDF with `Cache-Control: private, no-store`. |
| `DELETE` | `/pyq/papers/{paper_id}` | Bearer | `204`, `401`, `404`, `409` | Deletes DB row and stored PDF. |
| `POST` | `/pyq/analyze` | Bearer | `201`, `400`, `401`, `404`, `500` | Runs deterministic single- or multi-paper analysis (questions, repeated/similar, topics, units, marks, historical patterns) plus optional AI recommendations (`AI_ENABLED=true` + consent), and saves history. |
| `GET` | `/pyq/analyses` | Bearer | `200`, `401`, `404` | Lists saved analyses (optional `?subject_id=`). |
| `GET` | `/pyq/analyses/{analysis_id}` | Bearer | `200`, `401`, `404` | Retrieves one saved analysis report. |
| `DELETE` | `/pyq/analyses/{analysis_id}` | Bearer | `204`, `401`, `404` | Deletes one saved analysis record. |

---

## 7. AI Assignment Helper (`backend/app/assignments.py`)
All routes require authentication and enforce `Assignment.user_id == current_user.id`.

| Method | Path | Auth | Status Codes | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/assignments/solve` | Bearer | `201`, `400`, `401`, `404`, `429`, `502`, `503`, `504` | Saves non-AI study guide when `AI_ENABLED=false`, or generates AI walkthrough when enabled + `consent_confirmed: true`. |
| `POST` | `/assignments/{assignment_id}/reprocess` | Bearer | `200`, `400`, `401`, `404`, `429`, `502`, `503`, `504` | Reprocesses a saved assignment with AI once enabled + consented. |
| `GET` | `/assignments` | Bearer | `200`, `401`, `404` | Lists assignment history (optional `?subject_id=&assignment_type=`). |
| `GET` | `/assignments/{assignment_id}` | Bearer | `200`, `401`, `404` | Returns one saved assignment. |
| `DELETE` | `/assignments/{assignment_id}` | Bearer | `204`, `401`, `404` | Deletes a saved assignment. |

---

## 8. AI Quiz Generator (`backend/app/quizzes.py`)
All routes enforce `user_id == current_user.id`. `correct_answer` and `explanation` are hidden until submission/review.

| Method | Path | Auth | Status Codes | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/quizzes/generate` | Bearer | `201`, `400`, `401`, `404`, `502`, `503`, `504` | Generates AI quiz (if `AI_ENABLED=true` + consented) or deterministic PDF/practice quiz (if `AI_ENABLED=false`). |
| `POST` | `/quizzes/manual` | Bearer | `201`, `400`, `401`, `404` | Creates custom MCQ / True-False quiz. |
| `GET` | `/quizzes` | Bearer | `200`, `401` | Lists student's quizzes. |
| `GET` | `/quizzes/{quiz_id}` | Bearer | `200`, `401`, `404` | Returns questions without answers for quiz taking. |
| `POST` | `/quizzes/{quiz_id}/attempts/submit` | Bearer | `200`, `400`, `401`, `404` | Scores strictly on backend, persists attempt & answers, returns review. |
| `GET` | `/quizzes/attempts/history` | Bearer | `200`, `401` | Lists attempt history and subject-wise average/best scores. |
| `GET` | `/quizzes/attempts/{attempt_id}` | Bearer | `200`, `401`, `404` | Returns detailed attempt review. |
| `DELETE` | `/quizzes/{quiz_id}` | Bearer | `204`, `401`, `404` | Deletes quiz and cascading questions/attempts. |

---

## 9. Personalized Career Roadmap (`backend/app/career.py`)
All routes enforce `user_id == current_user.id`.

| Method | Path | Auth | Status Codes | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/career/roles` | Bearer | `200`, `401` | Lists curated B.Tech CS / AI / Software career role tracks. |
| `POST` | `/career/generate` | Bearer | `201`, `401`, `422`, `500` | Computes skill gaps & creates 4-stage roadmap + milestones (live AI if enabled+consented, else curated templates). |
| `GET` | `/career/roadmaps` | Bearer | `200`, `401` | Lists saved roadmaps with completion counts. |
| `GET` | `/career/roadmaps/{roadmap_id}` | Bearer | `200`, `401`, `404` | Returns full roadmap stages, skill gaps, and ordered milestones. |
| `PATCH` | `/career/milestones/{milestone_id}` | Bearer | `200`, `401`, `404` | Toggles milestone completion & returns recalculated roadmap progress. |
| `DELETE` | `/career/roadmaps/{roadmap_id}` | Bearer | `204`, `401`, `404` | Deletes roadmap and cascading milestones. |

---

## 10. Performance Analytics (`backend/app/analytics.py`)
All calculations use only persisted student-owned DB records (zero fabricated values).

| Method | Path | Auth | Status Codes | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/analytics/summary` | Bearer | `200`, `401` | Returns `KPIOverview` (subjects, documents, quizzes taken, avg score, streak days, career milestones). |
| `GET` | `/analytics/dashboard` | Bearer | `200`, `401` | Returns KPIs, weekly/monthly study trend arrays, strong vs weak topics, subject breakdown, insights, and recent activities. |

---

## 11. Settings & Account Management (`backend/app/settings.py`)
Permanent account deletion is intentionally disabled (`account_deletion_enabled: false`).

| Method | Path | Auth | Status Codes | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/settings` | Bearer | `200`, `401` | Returns student preferences, storage usage vs `250 MB` quota, and non-secret AI status. |
| `PATCH` | `/settings` | Bearer | `200`, `401`, `422` | Updates notification, privacy, and AI explanation style preferences. |

---

## 12. Administration (`backend/app/admin.py`)
Strictly enforces `Depends(require_admin)` (`403 Forbidden` for students). Exposes zero private PDFs, chats, assignments, passwords, or API keys.

| Method | Path | Auth | Status Codes | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/admin/overview` | Admin | `200`, `401`, `403` | Aggregate system counts, total storage bytes, DB status, and non-secret AI status. |
| `GET` | `/admin/users` | Admin | `200`, `401`, `403` | Paginated directory (`?limit=&offset=&search=`) excluding secrets. |
| `PATCH` | `/admin/users/{user_id}/status` | Admin | `200`, `400`, `401`, `403`, `404` | Activates/deactivates account (blocks self-deactivation) and writes `admin_audit_logs`. |
| `GET` | `/admin/audit-logs` | Admin | `200`, `401`, `403` | Lists immutable admin actions (`?limit=&offset=`). |
| `GET` | `/admin/storage-audit` | Admin | `200`, `401`, `403` | Non-destructive dry-run report of orphaned disk files and missing records. |

# Known Issues & Technical Limitations — EduAI

This file tracks verified gaps, technical limitations, and future improvements without losing focus on the current module.

---

## 1. Active Project / Codebase Items
1. **College Google Account Gemini Free-Tier Restriction (`403 PERMISSION_DENIED`)**:
   * The configured `GEMINI_API_KEY` from the college Google account authenticates against the Gemini API catalog (`models.list()` works), but `generate_content` returns `403`: *"The Gemini API free tier is not available for this project."*
   * *Workaround / Next step*: Keep `AI_ENABLED=false` during offline/mocked testing, or replace `GEMINI_API_KEY` in `backend/.env` with a key generated from a personal `@gmail.com` Google AI Studio account (where Free Tier is enabled in India) whenever you want to run live AI tests.
2. **Placeholder Dashboard Metrics (Remaining)**:
   * On `Dashboard.jsx`, `filesCount` is now dynamic (`Task 55`), while `lastAccessed` (`"Not tracked"`), quizzes, scores, streaks, charts, and insights remain placeholders until `Module 6`.
3. **Unused Legacy Dashboard Components**:
   * `frontend/src/components/dashboard/` still contains 8 unused starter components from an earlier layout iteration (`AiRecommendationsCard.jsx`, `ContinueLearningSection.jsx`, `DailyGoalsCard.jsx`, `RecentNotesCard.jsx`, `SectionCard.jsx`, `SubjectProgressGrid.jsx`, `UpcomingExamsCard.jsx`, `WelcomeBanner.jsx`). Can be cleaned up later with owner approval.
4. **Expired JWT Handling (`401`) on Frontend**:
   * In `frontend/src/services/api.js`, if a student's token expires mid-session, API requests throw an error message rather than automatically clearing `sessionStorage` and returning to `AuthPage`. (To be improved in `Module 7` / `Module 9`.)
5. **In-Memory Rate Limiter Scope**:
   * `PerUserRateLimiter` in `backend/app/ai_service.py` tracks per-minute requests in memory for a single Uvicorn worker; multi-worker production deployments would need shared storage (e.g., Redis) in `Module 9` / `Module 11`.

---

## 2. Known Technical Limitations (Scheduled Across Roadmap)
* **OCR for scanned/image-only PDFs**: `pypdf` marks scanned PDFs as `no_text`; OCR is deferred.
* **PDF extraction concurrency & recovery**: Large/slow PDFs run synchronously inside the request (`documents.py`); background workers and stale `"processing"` state recovery are future improvements.
* **Per-student storage quotas & request-level upload size limits**: Currently capped at `20 MiB` per file (`file_storage.py`), with no total per-user storage quota yet.
* **Orphaned file cleanup**: If DB commit fails after saving a file or file deletion fails after DB commit, reconciliation may be needed.
* **Database migrations**: `create_tables.py` uses `Base.metadata.create_all` (does not alter existing tables); future schema changes require explicit migration scripts or Alembic.
* **AI security & limits (Tasks 56–61)**: Prompt-injection protection (treating PDF text as untrusted data), token budgeting, chunking, and rate limiting must be designed with the central AI service.
* **Cloud storage & production deployment**: Intentionally deferred to `Module 11`.

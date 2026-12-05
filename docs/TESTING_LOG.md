# Testing Log — EduAI

## Status Legend
* **PASSED** | **FAILED** | **NOT RUN** | **BLOCKED**

---

## 1. Automated & Verification Checks Executed So Far

| Date | Scope | Command / Check | Result | Notes |
| :--- | :--- | :--- | :--- | :--- |
| 2026-12-05 | Task 54 (`.gitignore`) | `git check-ignore -v` on `backend/uploads/`, `.env`, `.venv/`, `node_modules/`, `dist/`, `__pycache__/`, DB backup patterns | **PASSED** | Sensitive/generated paths excluded; `.env.example`, `package-lock.json`, `docs/`, source files remain unignored |
| 2026-12-05 | Task 54 (Frontend lint) | `npm.cmd run lint` (`oxlint`) | **PASSED** | `0 warnings`, `0 errors` across `24` files |
| 2026-12-05 | Task 54 (Frontend build) | `npm.cmd run build` (`vite build`) | **PASSED** | `29 modules transformed`, built in `271ms` |
| 2026-12-05 | Backend import | `.\.venv\Scripts\python.exe -c "from app.main import app; print('Backend loaded successfully')"` | **PASSED** | FastAPI app imported cleanly |
| 2026-12-05 | Backend health | `GET http://127.0.0.1:8000/health` | **PASSED** | Returned `{"status": "healthy"}` |
| 2026-12-05 | Unauthenticated UI smoke test | Browser visit to `http://localhost:5173/` | **PASSED** | `200 OK`, Auth/Login UI rendered, `0` console errors |
| 2026-12-05 | Git Checkpoint (`5acb8d4`) | Secret pattern scan + `git status` + `git rev-list --count origin/main..HEAD` | **PASSED** | `52` approved files committed locally; `0` secrets matched; `0` files pushed remotely |
| 2026-12-05 | Task 55 & Module 1 Frontend | `npm.cmd run lint` (`oxlint`) & `npm.cmd run build` (`vite build`) | **PASSED** | `0 warnings, 0 errors` across `29` files; `34 modules transformed`, built in `245ms` |
| 2026-12-05 | Task 56 Live Gemini Synthetic Check | Synthetic prompt (`"Explain what artificial intelligence is in two simple sentences."`) using `gemini-3.6-flash` | **BLOCKED (403 Free Tier Unavailable)** | API key authenticated (`models.list()` returned catalog), but project returned `403 PERMISSION_DENIED`: Gemini API free tier not available for college account project |
| 2026-12-05 | MySQL Migration `001` | `mysqldump` backup + `001_add_ai_pdf_tables.sql` + FK/row-count verification | **PASSED** | Backup `eduai_pre_m1_backup.sql` (`5603` bytes) created; 3 tables & 5 `CASCADE` FKs verified; `users: 3`, `subjects: 1`, `documents: 0` unchanged |
| 2026-12-05 | Tasks 57–62 Backend Automated Suite | `.\.venv\Scripts\python.exe -m unittest discover -s tests -v` | **PASSED (Mocked AI)** | `13/13` unit & `TestClient` integration tests passed (`1.952s`) covering AI service limits, chunking, TF-IDF retrieval, prompt-injection sanitization, isolation, & cascade deletion |
| 2026-12-05 | Module 1 Git Checkpoint (`99e25ac`) | Staged file & secret scan + local commit | **PASSED** | `27` approved files committed locally; `.env`, `backups/`, `.venv/`, `uploads/`, `node_modules/` excluded; nothing pushed |
| 2026-12-05 | MySQL Migration `002` (Module 2) | `mysqldump` backup + `002_add_pyq_analysis_tables.sql` + FK/row-count check | **PASSED** | Backup `eduai_pre_m2_backup.sql` (`9,644` bytes) created; `previous_year_papers` & `pyq_analysis_results` + 4 FKs verified; existing data preserved |
| 2026-12-05 | Module 1 + Module 2 Backend Regression Suite | `.\.venv\Scripts\python.exe -m unittest discover -s tests -v` | **PASSED (Mocked AI)** | `14/14` tests passed (`2.320s`): all 13 Module 1 tests + Module 2 PYQ upload, filtering, multi-paper deterministic & optional mocked AI analysis, subject delete restriction, & cross-account isolation |
| 2026-12-05 | Module 2 Frontend Lint & Build | `npm.cmd run lint` (`oxlint`) & `npm.cmd run build` (`vite build`) | **PASSED** | `0 warnings, 0 errors` across `31` files; `36 modules transformed`, built cleanly |
| 2026-12-05 | MySQL Migration `003` (Module 3) | External `mysqldump` backup + `003_add_assignment_helper_tables.sql` | **PASSED** | Backup `eduai_pre_m3_backup.sql` (`13,343` bytes) outside OneDrive; `assignments` table verified; all existing counts preserved |
| 2026-12-05 | Modules 1–3 Regression & Assignment Tests | `unittest discover -s tests -v` + `oxlint` + `vite build` | **PASSED** | `15/15` backend tests passed; `oxlint` (`0 warnings, 0 errors`); `vite build` clean |
| 2026-12-05 | MySQL Migration `004` (Module 4) | External `mysqldump` backup + `004_add_quiz_generator_tables.sql` | **PASSED** | Backup `eduai_pre_m4_backup.sql` (`15,076` bytes); 4 quiz tables verified; existing counts preserved |
| 2026-12-05 | Modules 1–4 Regression & Quiz Tests | `unittest discover -s tests -v` + `oxlint` + `vite build` | **PASSED** | `16/16` backend tests passed (answers hidden pre-submit, backend scoring, subject stats, isolation); `oxlint` (`0 warnings/errors`); `vite build` clean |
| 2026-12-05 | MySQL Migrations `005`–`007` (Modules 5, 7, 8) | External `mysqldump` backups + `005`–`007` SQL migrations + FK/row-count verification | **PASSED** | Backups `eduai_pre_m5_backup.sql`, `eduai_pre_m7_backup.sql`, `eduai_pre_m8_backup.sql` created outside OneDrive; 17 MySQL tables verified; `users: 3, subjects: 1` preserved |
| 2026-12-05 | Modules 1–9 Full Backend Regression Suite | `.\.venv\Scripts\python.exe -m unittest discover -s tests -v` | **PASSED (Mocked AI)** | `23/23` tests passed across all modules: AI service, chunking, PDF AI, PYQ, assignments, quizzes, career roadmap, analytics, settings, admin RBAC/audit logs, rate limiter (`429`), security headers, quota (`413`), stale recovery, dry-run orphan check |
| 2026-12-05 | Modules 1–9 Final Frontend Lint & Build | `npm.cmd run lint` (`oxlint`) & `npm.cmd run build` (`vite build`) | **PASSED** | `0 warnings, 0 errors` across `37` files; `42 modules transformed` cleanly |
| 2026-12-05 | Live Personal Gemini Key Connectivity & Capabilities Check | `verify_gemini_live.py` + `CentralAIService` synthetic prompt `"Explain artificial intelligence in two simple sentences."` | **PASSED (Live API)** | Authenticated with personal API key (`19` models available); `gemini-3.6-flash` passed plain-text (`2048` tokens), structured JSON (`SyntheticStudyCard`), and sanitized error handling (`503` on missing model / disabled AI) |
| 2026-12-05 | Controlled Live Gemini End-to-End Integration (`AI_ENABLED=true`) | `run_live_ai_e2e.py` against isolated SQLite `:memory:` DB with synthetic CS/OS content | **PASSED (8/8 Live Features)** | Verified consent `400` enforcement + live `gemini-3.6-flash` generation, schema validation, DB persistence, and `[Page N]` citations across PDF Summary, Study Notes, Important Questions, Chat with PDF, PYQ Recommendations, Assignment Helper, Quiz Generator (`ai_used=True` + backend scoring), and Career Roadmap (`ai_used=True`, 4 stages, 8 milestones) after tuning `AI_MAX_OUTPUT_TOKENS=4096` & `AI_TIMEOUT_MS=45000` |

---

## 2. Manual Testing Completed by Project Owner

| Date | Task / Feature | Result | Notes |
| :--- | :--- | :--- | :--- |
| 2026-12-05 | **Task 54 — Subject Workspace Integration** | **PASSED (Manually verified)** | Verified Subject Workspace counts, `Open Workspace →` navigation, auto-selection/filtering in AI PDF Assistant, PDF upload/delete count refresh, direct navigation reset, Subject CRUD, and logout/login |

---

## 3. Comprehensive Final Manual Testing Queue (For Module 10)
*(To be executed module by module once core development completes.)*

- [ ] **Auth & Profile**: Registration validation, duplicate email error, login, wrong password error, expired JWT behavior, profile update persistence, logout cleanup.
- [ ] **Dashboard**: Dynamic subject & PDF counts (`Task 55`), dynamic analytics (`Module 6`), search filtering, mobile/tablet/desktop responsiveness.
- [ ] **Subject Workspace**: Create/edit/delete subjects, uppercase code normalization, duplicate code `409` handling, delete restriction while PDFs exist, search, `Open Workspace →` flow.
- [ ] **AI PDF Assistant**: Drag-and-drop upload, invalid extension/`%PDF-` signature/`> 20 MiB` rejection, `pypdf` extraction (normal, encrypted, scanned/`no_text`), text viewer, download, delete, plus AI Summary / Notes / Questions / Chat (`Tasks 58–61` — requires a Free-Tier-eligible personal Gemini API key & `AI_ENABLED=true`).
- [ ] **Core Academic Modules (Modules 2–7)**: PYQ Analysis, Assignment Helper, Quiz Generator, Career Roadmap, Performance Analytics, Settings.
- [ ] **Security & Isolation (Modules 8–9)**: Cross-account isolation (`User A` cannot access/modify `User B` subjects, PDFs, or AI outputs), admin role enforcement, rate limiting, storage quotas.

# Development Roadmap — EduAI

## Status Legend
* **Manually verified** — Implemented and personally verified by project owner
* **Implemented** — Built in code, awaiting automated/manual verification
* **Automated checks passed** — Lint/build/automated checks passed, awaiting final manual testing
* **Implementation in progress** — Actively being built
* **Approved** — Approved by project owner to begin
* **Planned** — Scheduled on roadmap
* **Blocked** — Waiting on dependency or owner decision
* **Deferred** — Intentionally postponed until core app is complete

---

## Completed Foundation (Phases 1–5 up to Task 54)
* **Phase 1 — Project Foundation**: Frontend (React + Vite + Tailwind CSS), Backend (FastAPI + `.venv` + MySQL + SQLAlchemy + CORS + `/health`). *(Implemented)*
* **Phase 2 — Dashboard & UI Layout**: Responsive dark-navy sidebar, top navbar, hero welcome banner, KPI cards, Quick Tools, Your Subjects, custom SVG progress charts, AI Insights card, and placeholder pages. *(Implemented; partial placeholder metrics)*
* **Phase 3 — Authentication & Student Profile**: Registration, login, Argon2 password hashing, HS256 JWT auth, `/auth/me` retrieval & profile editing. *(Implemented)*
* **Phase 4 — Subject Workspace**: Full user-scoped subject CRUD, uppercase code normalization, duplicate code prevention, search, modals. *(Implemented)*
* **Phase 5 Foundation (Tasks 41–54)**: Local private PDF storage (`20 MiB` max), `pypdf` text extraction (`300` pages / `1,000,000` chars max), document CRUD/download APIs, `AIPDFAssistant.jsx`, and Task 54 Subject Workspace ↔ AI PDF Assistant integration. *(Task 54: Manually verified)*

---

## Remaining Core Modules

### Module 1 — Complete AI PDF Assistant *(IMPLEMENTED — AWAITING FINAL MANUAL TESTING)*
* **Task 55**: Dynamic Dashboard PDF Counts *(IMPLEMENTED — AWAITING FINAL MANUAL TESTING)*
* **Task 56**: AI Architecture and Provider Selection *(IMPLEMENTED — AWAITING FINAL MANUAL TESTING)*
* **Task 57**: Central AI Service *(IMPLEMENTED — AWAITING FINAL MANUAL TESTING)*
* **Task 58**: AI Summary Generator *(IMPLEMENTED — AWAITING FINAL MANUAL TESTING)*
* **Task 59**: AI Study Notes Generator *(IMPLEMENTED — AWAITING FINAL MANUAL TESTING)*
* **Task 60**: Important Questions Generator *(IMPLEMENTED — AWAITING FINAL MANUAL TESTING)*
* **Task 61**: Chat with PDF *(IMPLEMENTED — AWAITING FINAL MANUAL TESTING)*
* **Task 62**: Module-level automated integration verification *(IMPLEMENTED — AWAITING FINAL MANUAL TESTING)*

### Module 2 — Previous Year Question Paper Analysis *(IMPLEMENTED — AWAITING FINAL MANUAL TESTING)*
* Upload and organize previous exam papers by subject/semester/year, extract questions, detect repeated and similar questions, analyze topic frequency, unit distribution, marks breakdown, multi-paper trends, saved analysis history, and optional AI recommendations.

### Module 3 — AI Assignment Helper *(IMPLEMENTED — AWAITING FINAL MANUAL TESTING)*
* Assignment question & optional code/context input, subject & type/length selection, non-AI study guide fallback, AI step-by-step walkthrough & reprocessing, copy support, history search/filtering, and delete confirmation.

### Module 4 — AI Quiz Generator *(IMPLEMENTED — AWAITING FINAL MANUAL TESTING)*
* Subject-based, PDF-based, and custom manual quizzes (MCQ & True/False), timed/untimed modes, interactive navigation, backend-verified scoring, answer explanations, incorrect review filter, retake flow, and attempt history.

### Module 5 — Personalized Career Roadmap *(IMPLEMENTED — AWAITING FINAL MANUAL TESTING)*
* Role quick tracks, custom role/goal/interest/skill inputs, skill-gap comparison, curated CS/AI curriculum templates when AI is disabled, optional live AI generation (`AI_ENABLED=true` + consent), 4-stage milestone tracking, and saved roadmap history (`career_roadmaps`, `roadmap_milestones`).

### Module 6 — Performance Analytics *(IMPLEMENTED — AWAITING FINAL MANUAL TESTING)*
* Real-time backend aggregation (`/analytics/summary`, `/analytics/dashboard`) replacing placeholder Dashboard KPIs, progress charts, and insights, plus dedicated `PerformanceAnalytics.jsx` showing strong vs weak quiz topics, subject breakdown, streak calculation, and recent activity without fabricated numbers.

### Module 7 — Settings & Account Management *(IMPLEMENTED — AWAITING FINAL MANUAL TESTING)*
* Academic profile editing, secure password rotation requiring current password verification (`/auth/change-password`), notification/privacy/AI preferences (`user_preferences`), real PDF/PYQ storage quota progress (`250 MB` limit), non-secret AI status view, and automatic expired-JWT (`401`) session handling (permanent self-service account deletion intentionally excluded).

### Module 8 — Administration *(IMPLEMENTED — AWAITING FINAL MANUAL TESTING)*
* Role-gated `/admin/*` endpoints enforcing `require_admin` (`403` for students), aggregate platform stats, system health & storage bytes, safe account activation/deactivation with immutable audit logs (`admin_audit_logs`), dry-run orphaned storage audit, conditional UI visibility for `role === 'admin'`, and standalone CLI provisioning (`backend/scripts/provision_admin.py`) with zero default admin credentials.

### Module 9 — Final Security & Performance Optimization *(IMPLEMENTED — AWAITING FINAL MANUAL TESTING)*
* Security headers middleware (`nosniff`, `DENY`, `Referrer-Policy`, `no-store` on `/auth/*`), auth brute-force sliding-window rate limiter (`429`), shared per-account `250 MB` storage quota (`413`), `/documents` bounded pagination, stale `processing` PDF recovery helper, and non-destructive orphaned-file dry-run audit (`app/maintenance.py`).

### Module 10 — Comprehensive Final Testing *(Next — Project Owner Manual Testing)*
* Full end-to-end personal module-by-module manual testing across all features using the Module 10 checklist before final acceptance.

### Module 11 — Cloud Storage & Production Deployment *(Deferred)*
* Object storage migration (S3 / R2), managed MySQL, HTTPS, custom domain, background workers, and production deployment — deferred until core modules are approved.

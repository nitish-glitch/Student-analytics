# System Architecture — EduAI

## 1. High-Level Request Flow
```text
Browser (React + Vite @ http://localhost:5173)
  │  fetch() + JSON / FormData + Authorization: Bearer <JWT>
  ▼
frontend/src/services/api.js
  │  HTTP requests to http://127.0.0.1:8000
  ▼
FastAPI Backend (backend/app/main.py)
  ├── /auth/*       ──► auth.py       ──► security.py (Argon2 + HS256 JWT)
  ├── /subjects/*   ──► subjects.py   ──► dependencies.py (get_current_user)
  ├── /documents/ai/* & /{id}/(summary|notes|questions|chat*)
  │                 ──► document_ai.py──► ai_chunking.py + ai_service.py (Gemini)
  ├── /documents/*  ──► documents.py  ──► file_storage.py + pdf_processor.py (pypdf)
  ├── /pyq/*        ──► pyq.py        ──► pyq_analyzer.py + file_storage.py (uploads/pyqs/)
  ├── /assignments/*──► assignments.py──► CentralAIService / non-AI study guide
  ├── /quizzes/*    ──► quizzes.py    ──► quiz engine + backend scoring
  ├── /career/*     ──► career.py     ──► role skill-gap templates / AI roadmaps
  ├── /analytics/*  ──► analytics.py  ──► real cross-module DB metrics & topic stats
  ├── /settings/*   ──► settings.py   ──► user_preferences + storage quota summary
  └── /admin/*      ──► admin.py      ──► require_admin aggregate metrics + audit logs
                                              │
                                              ▼
                       MySQL (17 tables via SQLAlchemy ORM) + Local Disk (backend/uploads/)
```

## 2. Directory Structure (Verified at Commit `5acb8d4`)
```text
students intelligent platform/
├── .gitignore                 # Excludes .env, .venv, node_modules, dist, uploads, DB backups
├── index.html                 # Original starter HTML (kept untouched)
├── docs/                      # Project documentation
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js         # React + @tailwindcss/vite
│   └── src/
│       ├── App.jsx            # Auth check, active navigation, workspace state
│       ├── main.jsx
│       ├── index.css          # @import "tailwindcss";
│       ├── data/dashboardData.js
│       ├── services/api.js    # Centralized Fetch client & sessionStorage JWT
│       └── components/
│           ├── AuthPage.jsx
│           ├── ProfilePage.jsx
│           ├── Sidebar.jsx
│           ├── TopNavbar.jsx
│           ├── PlaceholderPage.jsx
│           ├── SubjectWorkspace.jsx
│           ├── AIPDFAssistant.jsx
│           ├── PYQAnalysis.jsx
│           ├── AssignmentHelper.jsx
│           ├── QuizGenerator.jsx
│           ├── CareerRoadmap.jsx
│           ├── PerformanceAnalytics.jsx
│           ├── SettingsPage.jsx
│           ├── AdminPage.jsx
│           ├── Icons.jsx
│           ├── dashboard/
│           │   ├── Dashboard.jsx
│           │   ├── EduIllustrations.jsx
│           │   └── StudyProgressCharts.jsx
│           ├── pyq/
│           │   └── PYQCharts.jsx
│           └── pdf-ai/
│               ├── AIToolModal.jsx
│               ├── AISummaryPanel.jsx
│               ├── AINotesPanel.jsx
│               ├── AIQuestionsPanel.jsx
│               └── AIPDFChatPanel.jsx
└── backend/
    ├── .env                   # Local secrets (gitignored)
    ├── .env.example           # Safe env template
    ├── requirements.txt       # Pinned direct backend dependencies
    ├── .venv/                 # Python virtual environment (gitignored)
    ├── uploads/
    │   ├── pdfs/              # Student-isolated PDF study materials (gitignored)
    │   └── pyqs/              # Student-isolated PYQ PDFs (gitignored)
    ├── migrations/
    │   ├── 001_add_ai_pdf_tables.sql
    │   ├── 002_add_pyq_analysis_tables.sql
    │   ├── 003_add_assignment_helper_tables.sql
    │   ├── 004_add_quiz_generator_tables.sql
    │   ├── 005_add_career_roadmap_tables.sql
    │   ├── 006_add_user_settings_table.sql
    │   └── 007_add_admin_audit_logs_table.sql
    ├── scripts/
    │   └── provision_admin.py # Standalone CLI admin provisioning (owner-run only)
    ├── tests/
    │   ├── test_ai_foundation.py
    │   ├── test_ai_endpoints.py
    │   ├── test_pyq_analysis.py
    │   ├── test_assignments.py
    │   ├── test_quizzes.py
    │   ├── test_career.py
    │   ├── test_analytics.py
    │   ├── test_settings.py
    │   ├── test_admin.py
    │   └── test_security_regression.py
    ├── create_tables.py       # SQLAlchemy Base.metadata.create_all helper
    ├── test_db.py             # MySQL connection check
    └── app/
        ├── main.py            # FastAPI app + CORS + SecurityHeadersMiddleware + routers
        ├── database.py        # PyMySQL engine + SessionLocal + get_db
        ├── models.py          # 17 MySQL ORM models across Core + Modules 1–8
        ├── schemas.py         # Auth, User, PasswordChange, Subject, Document schemas
        ├── ai_schemas.py      # AI Summary/Notes/Questions/Chat schemas
        ├── ai_service.py      # Modular CentralAIService + GeminiAIProvider
        ├── ai_chunking.py     # Page-preserving chunker, TF-IDF retrieval, injection defense
        ├── document_ai.py     # /documents/* AI endpoints
        ├── pyq_schemas.py     # PYQ request/response schemas
        ├── pyq_analyzer.py    # Deterministic PYQ parser & frequency/similarity analyzer
        ├── pyq.py             # /pyq/* endpoints
        ├── assignment_schemas.py & assignments.py  # /assignments/* endpoints
        ├── quiz_schemas.py & quizzes.py            # /quizzes/* endpoints
        ├── career_schemas.py & career.py           # /career/* endpoints
        ├── analytics.py       # /analytics/* real cross-module aggregations
        ├── settings.py        # /settings endpoints
        ├── admin.py           # /admin/* role-gated endpoints + audit logs
        ├── security.py        # Argon2 password hash & JWT encode/decode
        ├── security_hardening.py # Security headers, auth rate limiter, 250 MB storage quota
        ├── maintenance.py     # Dry-run orphaned file audit & stale PDF recovery
        ├── dependencies.py    # get_current_user & require_admin
        ├── auth.py            # /auth endpoints
        ├── subjects.py        # /subjects endpoints
        ├── documents.py       # /documents endpoints
        ├── file_storage.py    # UUID disk storage, %PDF- check, path containment
        └── pdf_processor.py   # pypdf text cleaning & page-numbered extraction
```

## 3. Database Schema (`backend/app/models.py`)
```text
users (id PK, full_name, email UNIQUE, password_hash, role, is_active,
       course, semester, specialization, institution, created_at)
  │  1 : N (subjects.user_id -> users.id, ON DELETE CASCADE)
  ▼
subjects (id PK, user_id FK, name, code, description, created_at, updated_at)
  │       UNIQUE (user_id, code)
  ├── 1 : N (ON DELETE RESTRICT) ──► documents (...)
  │     ├── 1 : N (ON DELETE CASCADE) ──► document_ai_outputs (summary | notes | questions, versioned)
  │     └── 1 : N (ON DELETE CASCADE) ──► document_chat_sessions
  │                                           │ 1 : N (ON DELETE CASCADE)
  │                                           ▼
  │                                       document_chat_messages (role, content, cited_pages_json, is_grounded)
  ├── 1 : N (ON DELETE RESTRICT) ──► previous_year_papers (...)
  ├── 1 : N (ON DELETE CASCADE)  ──► pyq_analysis_results (...)
  └── User-scoped tables:
        ├── assignments (user_id FK, subject_id SET NULL FK)
        ├── quizzes ──► quiz_questions; quiz_attempts ──► quiz_attempt_answers
        ├── career_roadmaps ──► roadmap_milestones
        ├── user_preferences (user_id UNIQUE FK)
        └── admin_audit_logs (actor_user_id FK)
```

## 4. Storage & Security Architecture
* **Authentication**: Passwords hashed via `pwdlib` (`argon2`); login issues HS256 JWT tokens stored client-side in `sessionStorage` (`eduai_access_token`). Unexpected `401` responses trigger automatic session cleanup back to `AuthPage`.
* **Authorization & Hardening**: Every student resource verifies `user_id` ownership; `/admin/*` endpoints strictly enforce `require_admin`. `SecurityHeadersMiddleware` adds defensive headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Cache-Control: no-store` on `/auth/*`), and `/auth/login` + `/auth/register` enforce sliding-window rate limiting (`429`).
* **File Storage & Quotas**: Uploaded PDFs are checked for `.pdf` extension, `%PDF-` magic header, `20 MiB` max file size (`1 MiB` chunk streaming), and `250 MB` total per-account quota (`413`). Files are saved with UUID filenames under `backend/uploads/` and served only via authenticated download endpoints.

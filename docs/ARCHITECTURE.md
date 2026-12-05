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
  └── /documents/*  ──► documents.py  ──► file_storage.py + pdf_processor.py (pypdf)
                                              │
                                              ▼
                       MySQL (SQLAlchemy ORM) + Local Disk (backend/uploads/pdfs/user_{id}/)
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
│           ├── Icons.jsx
│           ├── dashboard/
│           │   ├── Dashboard.jsx
│           │   ├── EduIllustrations.jsx
│           │   └── StudyProgressCharts.jsx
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
    ├── uploads/pdfs/          # Student-isolated PDF files (gitignored)
    ├── migrations/
    │   └── 001_add_ai_pdf_tables.sql
    ├── tests/
    │   ├── test_ai_foundation.py
    │   └── test_ai_endpoints.py
    ├── create_tables.py       # SQLAlchemy Base.metadata.create_all helper
    ├── test_db.py             # MySQL connection check
    └── app/
        ├── main.py            # FastAPI app + CORS + router registration
        ├── database.py        # PyMySQL engine + SessionLocal + get_db
        ├── models.py          # User, Subject, Document + AI output/chat ORM models
        ├── schemas.py         # Core Pydantic request/response schemas
        ├── ai_schemas.py      # AI Summary/Notes/Questions/Chat schemas
        ├── ai_service.py      # Modular CentralAIService + GeminiAIProvider
        ├── ai_chunking.py     # Page-preserving chunker, TF-IDF retrieval, injection defense
        ├── document_ai.py     # /documents/* AI endpoints
        ├── security.py        # Argon2 password hash & JWT encode/decode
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
  │  1 : N (documents.subject_id -> subjects.id, ON DELETE RESTRICT)
  ▼
documents (id PK, subject_id FK, original_filename, stored_filename UNIQUE,
           file_size, page_count, extracted_text LONGTEXT,
           extraction_status, extraction_error, created_at, updated_at)
  ├── 1 : N (ON DELETE CASCADE) ──► document_ai_outputs (summary | notes | questions, versioned)
  └── 1 : N (ON DELETE CASCADE) ──► document_chat_sessions
                                        │ 1 : N (ON DELETE CASCADE)
                                        ▼
                                    document_chat_messages (role, content, cited_pages_json, is_grounded)
```

## 4. Storage & Security Architecture
* **Authentication**: Passwords hashed via `pwdlib` (`argon2`); login issues HS256 JWT tokens stored client-side in `sessionStorage` (`eduai_access_token`).
* **Authorization**: Every `/subjects` and `/documents` route resolves the user from the JWT and verifies ownership (`Subject.user_id == current_user.id`).
* **File Storage**: Uploaded PDFs are checked for `.pdf` extension, `%PDF-` magic header, and `20 MiB` max size (`1 MiB` chunk streaming). Files are saved with UUID filenames under `backend/uploads/pdfs/user_{user_id}/` and served only via authenticated `GET /documents/{id}/download` with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.

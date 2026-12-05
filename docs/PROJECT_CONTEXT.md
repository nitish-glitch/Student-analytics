# Project Context — EduAI (Student Intelligent Learning Platform)

## 1. Vision & Goal
**EduAI** is a modern, student-focused, AI-powered educational web application. It is designed to help students organize subjects and study materials, extract and learn from PDFs, practice quizzes, analyze previous examination papers, track academic progress, and plan career roadmaps. It is **not** a college administrative/ERP management system.

## 2. Project Ownership & Repository Info
* **Local Workspace**: `C:\Users\K Nitish\OneDrive\Desktop\students intelligent platform`
* **OS / Shell**: Windows / PowerShell
* **Current Git Branch**: `main` (local commits covering Modules 1–9; no remote pushes)
* **Frontend Local URL**: `http://localhost:5173`
* **Backend Local URL**: `http://127.0.0.1:8000` (Swagger UI: `http://127.0.0.1:8000/docs`)

## 3. Technology Stack (Current)
* **Frontend (`frontend/`)**:
  * React `^19.3.1`, React DOM `^19.3.1`
  * Vite `^8.4.0`, `@vitejs/plugin-react` `^6.3.0`
  * Tailwind CSS `^4.3.5`, `@tailwindcss/vite` `^4.3.5`
  * `oxlint` `^1.94.0`
  * Browser `fetch` API, `FormData`, `sessionStorage` JWT token (`eduai_access_token`)
* **Backend (`backend/`)**:
  * Python `3.14.6` (`backend/.venv`)
  * FastAPI `0.165.1`, Uvicorn `0.55.0`
  * SQLAlchemy `2.1.10`, PyMySQL `1.2.4`
  * Pydantic `2.14.4` (`email-validator` `2.4.0`)
  * PyJWT `2.15.1`, `pwdlib` `0.4.2` (`argon2-cffi` `25.1.0`)
  * `pypdf` `7.2.0`, `python-dotenv` `1.2.4`, `python-multipart` `0.0.34`
  * `google-genai` `3.7.0` (pinned in `backend/requirements.txt`)
* **Database**: MySQL (relational schema managed via SQLAlchemy models in `backend/app/models.py` and SQL migrations in `backend/migrations/`)
* **AI Provider**: Google Gemini API (`AI_PROVIDER=gemini`, default configurable `AI_MODEL=gemini-3.6-flash`, `AI_TIMEOUT_MS=45000`, `AI_MAX_OUTPUT_TOKENS=4096`, `AI_ENABLED=true` enabled for local development/testing via `CentralAIService`)

## 4. Mandatory Rules & Security Boundaries
* Never store or expose `.env` files, database passwords, JWT secrets, API keys, `.venv/`, `node_modules/`, or private uploaded student PDFs (`backend/uploads/`) in Git or documentation.
* All student resources (`subjects`, `documents`, future AI outputs) must enforce authenticated ownership checks on the backend.
* Obtain explicit project owner approval before selecting an AI provider, installing packages, modifying database schemas, creating Git commits, pushing to remotes, or deploying to cloud storage.


from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.ai_service import CentralAIService
from app.database import get_db
from app.document_ai import get_ai_service
from app.security_hardening import SecurityHeadersMiddleware

from app.auth import router as auth_router
from app.subjects import router as subject_router
from app.document_ai import router as document_ai_router
from app.documents import router as document_router
from app.pyq import router as pyq_router
from app.assignments import router as assignment_router
from app.quizzes import router as quiz_router
from app.career import router as career_router
from app.analytics import router as analytics_router
from app.settings import router as settings_router
from app.admin import router as admin_router


# =====================================
# CREATE FASTAPI APPLICATION
# =====================================

app = FastAPI(
    title="EduAI Backend",
    description="Backend API for the EduAI Student Learning Platform",
    version="1.0.0"
)


# =====================================
# CORS CONFIGURATION
# =====================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(SecurityHeadersMiddleware)


# =====================================
# REGISTER API ROUTERS
# =====================================

# Authentication and student profile
app.include_router(auth_router)

# Subject Workspace
app.include_router(subject_router)

# AI PDF Learning Tools (register before /{document_id} routes)
app.include_router(document_ai_router)

# AI PDF Assistant
app.include_router(document_router)

# Previous Year Question Paper Analysis
app.include_router(pyq_router)

# AI Assignment Helper
app.include_router(assignment_router)

# AI Quiz Generator
app.include_router(quiz_router)

# Personalized Career Roadmap
app.include_router(career_router)

# Performance Analytics
app.include_router(analytics_router)

# Settings & Account Management
app.include_router(settings_router)

# Administration (role-gated)
app.include_router(admin_router)


# =====================================
# HOME ENDPOINT
# =====================================

@app.get("/")
def home():
    return {
        "message": "Welcome to EduAI Backend!",
        "status": "Running successfully"
    }


# =====================================
# HEALTH CHECK ENDPOINT
# =====================================

@app.get("/health")
def health_check(
    db: Session = Depends(get_db),
    ai_service: CentralAIService = Depends(get_ai_service),
):
    db_status = "ok"
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_status = "error"

    return {
        "status": "healthy" if db_status == "ok" else "degraded",
        "database": db_status,
        "ai_service": ai_service.get_status_summary(),
    }

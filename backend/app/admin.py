from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from app.ai_service import CentralAIService
from app.database import get_db
from app.dependencies import require_admin
from app.document_ai import get_ai_service
from app.maintenance import StorageAuditReport, inspect_orphaned_files_dry_run
from app.models import (
    AdminAuditLog,
    Assignment,
    CareerRoadmap,
    Document,
    DocumentAIOutput,
    PreviousYearPaper,
    Quiz,
    QuizAttempt,
    Subject,
    User,
)


router = APIRouter(
    prefix="/admin",
    tags=["Administration"],
    dependencies=[Depends(require_admin)],
)


class AdminSystemOverviewResponse(BaseModel):
    database_status: str
    users_total: int
    users_active: int
    users_inactive: int
    users_admin: int
    subjects_total: int
    documents_total: int
    documents_bytes: int
    pyq_papers_total: int
    pyq_bytes: int
    total_storage_bytes: int
    ai_outputs_total: int
    assignments_total: int
    quizzes_total: int
    quiz_attempts_total: int
    roadmaps_total: int
    ai_service_status: dict[str, object]


class AdminUserDirectoryItem(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    is_active: bool
    course: str | None = None
    semester: str | None = None
    created_at: datetime


class AdminUserListResponse(BaseModel):
    total: int
    limit: int
    offset: int
    users: list[AdminUserDirectoryItem]


class AdminUserStatusUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    is_active: bool
    reason: str | None = Field(default=None, max_length=200)


class AdminAuditLogItem(BaseModel):
    id: int
    actor_user_id: int
    actor_email: str
    action: str
    target_type: str
    target_id: int | None = None
    summary: str
    created_at: datetime


@router.get("/overview", response_model=AdminSystemOverviewResponse)
def get_admin_overview(
    db: Session = Depends(get_db),
    ai_service: CentralAIService = Depends(get_ai_service),
):
    db_status = "ok"
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_status = "error"

    users_total = db.query(User).count()
    users_active = db.query(User).filter(User.is_active.is_(True)).count()
    users_admin = db.query(User).filter(User.role == "admin").count()

    subjects_total = db.query(Subject).count()
    documents_total = db.query(Document).count()
    documents_bytes = int(db.query(func.coalesce(func.sum(Document.file_size), 0)).scalar() or 0)
    pyq_papers_total = db.query(PreviousYearPaper).count()
    pyq_bytes = int(db.query(func.coalesce(func.sum(PreviousYearPaper.file_size), 0)).scalar() or 0)

    return AdminSystemOverviewResponse(
        database_status=db_status,
        users_total=users_total,
        users_active=users_active,
        users_inactive=max(0, users_total - users_active),
        users_admin=users_admin,
        subjects_total=subjects_total,
        documents_total=documents_total,
        documents_bytes=documents_bytes,
        pyq_papers_total=pyq_papers_total,
        pyq_bytes=pyq_bytes,
        total_storage_bytes=documents_bytes + pyq_bytes,
        ai_outputs_total=db.query(DocumentAIOutput).count(),
        assignments_total=db.query(Assignment).count(),
        quizzes_total=db.query(Quiz).count(),
        quiz_attempts_total=db.query(QuizAttempt).count(),
        roadmaps_total=db.query(CareerRoadmap).count(),
        ai_service_status=ai_service.get_status_summary(),
    )


@router.get("/users", response_model=AdminUserListResponse)
def list_admin_users(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    search: str | None = Query(default=None, max_length=100),
    db: Session = Depends(get_db),
):
    query = db.query(User)
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        query = query.filter(
            (User.full_name.ilike(pattern)) | (User.email.ilike(pattern))
        )

    total = query.count()
    rows = (
        query.order_by(User.created_at.desc(), User.id.asc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return AdminUserListResponse(
        total=total,
        limit=limit,
        offset=offset,
        users=[
            AdminUserDirectoryItem(
                id=row.id,
                full_name=row.full_name,
                email=row.email,
                role=row.role,
                is_active=bool(row.is_active),
                course=row.course,
                semester=row.semester,
                created_at=row.created_at,
            )
            for row in rows
        ],
    )


@router.patch("/users/{user_id}/status", response_model=AdminUserDirectoryItem)
def update_user_account_status(
    user_id: int,
    payload: AdminUserStatusUpdateRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    if user_id == admin_user.id and not payload.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Admins cannot deactivate their own account.",
        )

    target_user = db.query(User).filter(User.id == user_id).first()
    if target_user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User account not found.",
        )

    previous_status = bool(target_user.is_active)
    target_user.is_active = bool(payload.is_active)

    state_label = "activated" if payload.is_active else "deactivated"
    reason_note = f" Reason: {payload.reason}" if payload.reason else ""
    summary = (
        f"Account #{target_user.id} ({target_user.email}) {state_label} "
        f"(was active={previous_status}).{reason_note}"
    )[:300]

    audit_entry = AdminAuditLog(
        actor_user_id=admin_user.id,
        action="user_status_update",
        target_type="user",
        target_id=target_user.id,
        summary=summary,
    )
    db.add(audit_entry)
    db.commit()
    db.refresh(target_user)

    return AdminUserDirectoryItem(
        id=target_user.id,
        full_name=target_user.full_name,
        email=target_user.email,
        role=target_user.role,
        is_active=bool(target_user.is_active),
        course=target_user.course,
        semester=target_user.semester,
        created_at=target_user.created_at,
    )


@router.get("/audit-logs", response_model=list[AdminAuditLogItem])
def list_admin_audit_logs(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(AdminAuditLog, User.email)
        .join(User, AdminAuditLog.actor_user_id == User.id)
        .order_by(AdminAuditLog.created_at.desc(), AdminAuditLog.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return [
        AdminAuditLogItem(
            id=log.id,
            actor_user_id=log.actor_user_id,
            actor_email=actor_email,
            action=log.action,
            target_type=log.target_type,
            target_id=log.target_id,
            summary=log.summary,
            created_at=log.created_at,
        )
        for log, actor_email in rows
    ]


@router.get("/storage-audit", response_model=StorageAuditReport)
def run_admin_storage_audit_dry_run(
    db: Session = Depends(get_db),
):
    """Non-destructive dry-run report of orphaned disk files and missing records."""
    return inspect_orphaned_files_dry_run(db)

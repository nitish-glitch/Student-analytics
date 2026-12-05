from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session

from app.ai_service import CentralAIService
from app.database import get_db
from app.dependencies import get_current_user
from app.document_ai import get_ai_service
from app.models import (
    Assignment,
    CareerRoadmap,
    Document,
    DocumentAIOutput,
    PreviousYearPaper,
    Quiz,
    Subject,
    User,
    UserPreference,
)


router = APIRouter(
    prefix="/settings",
    tags=["Settings & Account Management"],
)

MAX_STORAGE_BYTES_PER_STUDENT = 250 * 1024 * 1024  # 250 MB soft quota per account


class UserPreferencesPayload(BaseModel):
    email_notifications: bool
    study_reminders: bool
    ai_default_consent: bool
    preferred_ai_tone: Literal["concise", "balanced", "detailed"]
    privacy_show_activity: bool
    compact_dashboard: bool
    updated_at: datetime | None = None


class UserPreferencesUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email_notifications: bool | None = None
    study_reminders: bool | None = None
    ai_default_consent: bool | None = None
    preferred_ai_tone: Literal["concise", "balanced", "detailed"] | None = None
    privacy_show_activity: bool | None = None
    compact_dashboard: bool | None = None


class StorageUsageSummary(BaseModel):
    document_files_count: int
    document_bytes: int
    pyq_files_count: int
    pyq_bytes: int
    total_files_count: int
    total_bytes: int
    quota_bytes: int
    usage_percentage: float
    ai_outputs_count: int
    assignments_count: int
    quizzes_count: int
    roadmaps_count: int


class UserSettingsResponse(BaseModel):
    preferences: UserPreferencesPayload
    storage_usage: StorageUsageSummary
    ai_service_status: dict[str, object]
    account_deletion_enabled: bool = False


def _get_or_create_preferences(user_id: int, db: Session) -> UserPreference:
    prefs = (
        db.query(UserPreference)
        .filter(UserPreference.user_id == user_id)
        .first()
    )
    if prefs is not None:
        return prefs

    prefs = UserPreference(user_id=user_id)
    db.add(prefs)
    db.commit()
    db.refresh(prefs)
    return prefs


def _build_storage_usage(user_id: int, db: Session) -> StorageUsageSummary:
    subject_ids = [
        row[0]
        for row in db.query(Subject.id).filter(Subject.user_id == user_id).all()
    ]
    doc_sizes = (
        [
            int(row[0] or 0)
            for row in db.query(Document.file_size)
            .filter(Document.subject_id.in_(subject_ids))
            .all()
        ]
        if subject_ids
        else []
    )
    pyq_sizes = [
        int(row[0] or 0)
        for row in db.query(PreviousYearPaper.file_size)
        .filter(PreviousYearPaper.user_id == user_id)
        .all()
    ]

    document_bytes = sum(doc_sizes)
    pyq_bytes = sum(pyq_sizes)
    total_bytes = document_bytes + pyq_bytes
    usage_pct = round(min(100.0, (total_bytes / MAX_STORAGE_BYTES_PER_STUDENT) * 100.0), 2)

    ai_outputs_count = (
        db.query(DocumentAIOutput).filter(DocumentAIOutput.user_id == user_id).count()
    )
    assignments_count = (
        db.query(Assignment).filter(Assignment.user_id == user_id).count()
    )
    quizzes_count = db.query(Quiz).filter(Quiz.user_id == user_id).count()
    roadmaps_count = (
        db.query(CareerRoadmap).filter(CareerRoadmap.user_id == user_id).count()
    )

    return StorageUsageSummary(
        document_files_count=len(doc_sizes),
        document_bytes=document_bytes,
        pyq_files_count=len(pyq_sizes),
        pyq_bytes=pyq_bytes,
        total_files_count=len(doc_sizes) + len(pyq_sizes),
        total_bytes=total_bytes,
        quota_bytes=MAX_STORAGE_BYTES_PER_STUDENT,
        usage_percentage=usage_pct,
        ai_outputs_count=ai_outputs_count,
        assignments_count=assignments_count,
        quizzes_count=quizzes_count,
        roadmaps_count=roadmaps_count,
    )


def _serialize_preferences(prefs: UserPreference) -> UserPreferencesPayload:
    return UserPreferencesPayload(
        email_notifications=bool(prefs.email_notifications),
        study_reminders=bool(prefs.study_reminders),
        ai_default_consent=bool(prefs.ai_default_consent),
        preferred_ai_tone=prefs.preferred_ai_tone,
        privacy_show_activity=bool(prefs.privacy_show_activity),
        compact_dashboard=bool(prefs.compact_dashboard),
        updated_at=prefs.updated_at,
    )


@router.get("", response_model=UserSettingsResponse)
def get_user_settings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    ai_service: CentralAIService = Depends(get_ai_service),
):
    prefs = _get_or_create_preferences(current_user.id, db)
    storage = _build_storage_usage(current_user.id, db)
    return UserSettingsResponse(
        preferences=_serialize_preferences(prefs),
        storage_usage=storage,
        ai_service_status=ai_service.get_status_summary(),
        account_deletion_enabled=False,
    )


@router.patch("", response_model=UserSettingsResponse)
def update_user_settings(
    payload: UserPreferencesUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    ai_service: CentralAIService = Depends(get_ai_service),
):
    prefs = _get_or_create_preferences(current_user.id, db)
    updates = payload.model_dump(exclude_unset=True)

    for key, value in updates.items():
        if value is not None:
            setattr(prefs, key, value)

    db.commit()
    db.refresh(prefs)

    storage = _build_storage_usage(current_user.id, db)
    return UserSettingsResponse(
        preferences=_serialize_preferences(prefs),
        storage_usage=storage,
        ai_service_status=ai_service.get_status_summary(),
        account_deletion_enabled=False,
    )

from collections import deque
from dataclasses import dataclass
import threading
import time

from fastapi import HTTPException, Request, status
from sqlalchemy import func
from sqlalchemy.orm import Session
from starlette.middleware.base import BaseHTTPMiddleware

from app.models import Document, PreviousYearPaper, Subject


MAX_STORAGE_BYTES_PER_STUDENT = 250 * 1024 * 1024  # 250 MB soft quota per student


@dataclass(frozen=True)
class UserStorageStats:
    document_files_count: int
    document_bytes: int
    pyq_files_count: int
    pyq_bytes: int
    total_bytes: int


def calculate_user_storage_usage(user_id: int, db: Session) -> UserStorageStats:
    """Compute a student's combined stored PDF + PYQ byte footprint."""
    doc_row = (
        db.query(
            func.count(Document.id),
            func.coalesce(func.sum(Document.file_size), 0),
        )
        .join(Subject, Document.subject_id == Subject.id)
        .filter(Subject.user_id == user_id)
        .first()
    )
    pyq_row = (
        db.query(
            func.count(PreviousYearPaper.id),
            func.coalesce(func.sum(PreviousYearPaper.file_size), 0),
        )
        .filter(PreviousYearPaper.user_id == user_id)
        .first()
    )

    doc_count = int(doc_row[0] or 0) if doc_row else 0
    doc_bytes = int(doc_row[1] or 0) if doc_row else 0
    pyq_count = int(pyq_row[0] or 0) if pyq_row else 0
    pyq_bytes = int(pyq_row[1] or 0) if pyq_row else 0

    return UserStorageStats(
        document_files_count=doc_count,
        document_bytes=doc_bytes,
        pyq_files_count=pyq_count,
        pyq_bytes=pyq_bytes,
        total_bytes=doc_bytes + pyq_bytes,
    )


def enforce_user_storage_quota(
    *,
    user_id: int,
    incoming_bytes: int,
    db: Session,
    quota_bytes: int = MAX_STORAGE_BYTES_PER_STUDENT,
) -> None:
    """Reject uploads that would push a student account over its storage quota."""
    current = calculate_user_storage_usage(user_id=user_id, db=db)
    if current.total_bytes + max(0, incoming_bytes) > quota_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=(
                "Account storage quota exceeded (250 MB limit). "
                "Delete unused PDFs or PYQ papers before uploading more files."
            ),
        )


class SlidingWindowRateLimiter:
    """Thread-safe in-memory per-key sliding-window rate limiter."""

    def __init__(self, max_requests: int = 30, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._lock = threading.Lock()
        self._events: dict[str, deque[float]] = {}

    def check(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            history = self._events.setdefault(key, deque())
            while history and history[0] <= cutoff:
                history.popleft()
            if len(history) >= self.max_requests:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many authentication attempts. Please wait a minute and try again.",
                )
            history.append(now)

    def reset(self) -> None:
        with self._lock:
            self._events.clear()


auth_rate_limiter = SlidingWindowRateLimiter(max_requests=30, window_seconds=60)


def check_auth_rate_limit(request: Request) -> None:
    """Apply sliding-window rate limiting to authentication endpoints by client host."""
    client_host = request.client.host if request.client else "unknown"
    auth_rate_limiter.check(f"auth:{client_host}")


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Attach defensive HTTP security headers to all API responses."""

    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault(
            "Permissions-Policy",
            "camera=(), microphone=(), geolocation=()",
        )
        if request.url.path.startswith("/auth"):
            response.headers["Cache-Control"] = "no-store"
        return response

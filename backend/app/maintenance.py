"""Safe maintenance & storage diagnostics utilities for EduAI.

Orphan inspection operates strictly in DRY-RUN mode: it reports unmatched disk files
and stale DB records without automatically deleting user files.
"""

import argparse
from datetime import datetime, timedelta, timezone
from pathlib import Path

from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.file_storage import PDF_STORAGE_DIR, PYQ_STORAGE_DIR
from app.models import Document, PreviousYearPaper


class OrphanedFileEntry(BaseModel):
    category: str
    relative_path: str
    size_bytes: int


class StorageAuditReport(BaseModel):
    dry_run: bool = True
    orphaned_files: list[OrphanedFileEntry]
    missing_document_records: int
    missing_pyq_records: int
    total_reclaimable_bytes: int


def _scan_directory_orphans(
    base_dir: Path,
    known_stored_names: set[str],
    category: str,
) -> list[OrphanedFileEntry]:
    if not base_dir.exists() or not base_dir.is_dir():
        return []

    orphans: list[OrphanedFileEntry] = []
    for file_path in sorted(base_dir.rglob("*")):
        if not file_path.is_file():
            continue
        if file_path.name not in known_stored_names:
            try:
                rel = str(file_path.relative_to(base_dir)).replace("\\", "/")
            except ValueError:
                rel = file_path.name
            orphans.append(
                OrphanedFileEntry(
                    category=category,
                    relative_path=rel,
                    size_bytes=file_path.stat().st_size,
                )
            )
    return orphans


def inspect_orphaned_files_dry_run(
    db: Session,
    *,
    pdf_dir: Path = PDF_STORAGE_DIR,
    pyq_dir: Path = PYQ_STORAGE_DIR,
) -> StorageAuditReport:
    """Dry-run audit comparing stored PDF/PYQ files on disk against DB records."""
    doc_names = {
        row[0]
        for row in db.query(Document.stored_filename).all()
        if row[0]
    }
    pyq_names = {
        row[0]
        for row in db.query(PreviousYearPaper.stored_filename).all()
        if row[0]
    }

    doc_orphans = _scan_directory_orphans(pdf_dir, doc_names, "document_pdf")
    pyq_orphans = _scan_directory_orphans(pyq_dir, pyq_names, "pyq_pdf")
    all_orphans = doc_orphans + pyq_orphans

    # Check DB rows whose underlying file does not exist on disk
    disk_doc_names = (
        {p.name for p in pdf_dir.rglob("*") if p.is_file()}
        if pdf_dir.exists()
        else set()
    )
    disk_pyq_names = (
        {p.name for p in pyq_dir.rglob("*") if p.is_file()}
        if pyq_dir.exists()
        else set()
    )

    missing_docs = sum(1 for name in doc_names if name not in disk_doc_names)
    missing_pyqs = sum(1 for name in pyq_names if name not in disk_pyq_names)

    return StorageAuditReport(
        dry_run=True,
        orphaned_files=all_orphans,
        missing_document_records=missing_docs,
        missing_pyq_records=missing_pyqs,
        total_reclaimable_bytes=sum(item.size_bytes for item in all_orphans),
    )


def recover_stale_processing_documents(
    db: Session,
    *,
    stale_minutes: int = 30,
) -> int:
    """Mark PDFs stuck in 'processing' beyond stale_minutes as retryable 'failed'."""
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=max(1, stale_minutes))
    processing_docs = (
        db.query(Document)
        .filter(Document.extraction_status == "processing")
        .all()
    )
    recovered = 0
    for doc in processing_docs:
        ref_dt = doc.updated_at or doc.created_at
        if ref_dt is None:
            continue
        if ref_dt.tzinfo is None:
            ref_dt = ref_dt.replace(tzinfo=timezone.utc)
        if ref_dt <= cutoff:
            doc.extraction_status = "failed"
            doc.extraction_error = (
                "Text extraction did not finish before timeout. Click Extract Text to retry."
            )
            recovered += 1

    if recovered > 0:
        db.commit()
    return recovered


def main() -> int:
    parser = argparse.ArgumentParser(description="EduAI safe maintenance CLI (dry-run reporting).")
    parser.add_argument("--dry-run", action="store_true", help="Inspect orphaned files without deleting.")
    args = parser.parse_args()

    db = SessionLocal()
    try:
        report = inspect_orphaned_files_dry_run(db)
        print(report.model_dump_json(indent=2))
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())

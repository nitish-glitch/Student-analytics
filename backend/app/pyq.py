import json
import logging

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Response,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, defer

from app.ai_service import CentralAIService
from app.database import get_db
from app.dependencies import get_current_user
from app.document_ai import get_ai_service
from app.documents import get_owned_subject
from app.file_storage import (
    PYQ_STORAGE_DIR,
    delete_pdf_file,
    get_pdf_path,
    save_pdf_file,
)
from app.models import PYQAnalysisResult, PreviousYearPaper, User
from app.pdf_processor import process_stored_pdf
from app.security_hardening import enforce_user_storage_quota
from app.pyq_analyzer import run_pyq_analysis
from app.pyq_schemas import (
    PYQAnalysisResponse,
    PYQAnalyzeRequest,
    PYQPaperResponse,
    PYQPaperTextResponse,
)


logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/pyq",
    tags=["Previous Year Analysis"],
)


def _get_owned_paper(
    paper_id: int,
    user_id: int,
    db: Session,
    include_text: bool = False,
    lock: bool = False,
) -> PreviousYearPaper:
    query = db.query(PreviousYearPaper).filter(
        PreviousYearPaper.id == paper_id,
        PreviousYearPaper.user_id == user_id,
    )
    if not include_text:
        query = query.options(defer(PreviousYearPaper.extracted_text))
    if lock:
        query = query.with_for_update()

    paper = query.first()
    if not paper:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Question paper not found",
        )
    return paper


def _serialize_analysis(record: PYQAnalysisResult) -> PYQAnalysisResponse:
    recommendations_payload = json.loads(record.recommendations_json)
    return PYQAnalysisResponse(
        id=record.id,
        subject_id=record.subject_id,
        analysis_title=record.analysis_title,
        source_paper_ids=json.loads(record.source_paper_ids_json),
        source_papers=json.loads(record.source_papers_json),
        analysis_mode=record.analysis_mode,
        extracted_questions=json.loads(record.extracted_questions_json),
        repeated_questions=json.loads(record.repeated_questions_json),
        similar_questions=json.loads(record.similar_questions_json),
        topic_frequency=json.loads(record.topic_frequency_json),
        unit_distribution=json.loads(record.unit_distribution_json),
        marks_distribution=json.loads(record.marks_distribution_json),
        historical_patterns=recommendations_payload.get("historical_patterns", []),
        ai_recommendations=recommendations_payload.get("ai_recommendations", []),
        ai_disclaimer=recommendations_payload.get("ai_disclaimer"),
        ai_status_note=recommendations_payload.get("ai_status_note", ""),
        ai_used=bool(record.ai_used),
        provider=record.provider,
        model=record.model,
        created_at=record.created_at,
        updated_at=record.updated_at,
    )


# =====================================
# 1. UPLOAD QUESTION PAPER PDF
# =====================================


@router.post(
    "/papers/upload",
    response_model=PYQPaperResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_pyq_paper(
    subject_id: int = Form(...),
    exam_title: str = Form(..., min_length=2, max_length=150),
    exam_year: int = Form(..., ge=1990, le=2100),
    semester_label: str = Form(..., min_length=1, max_length=50),
    total_marks: int | None = Form(default=None, ge=1, le=500),
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id = current_user.id
    try:
        subject = get_owned_subject(subject_id, user_id, db)
        owned_subject_id = subject.id
    except BaseException:
        await file.close()
        raise

    saved_file = await save_pdf_file(
        file=file,
        user_id=user_id,
        base_dir=PYQ_STORAGE_DIR,
    )

    try:
        enforce_user_storage_quota(
            user_id=user_id,
            incoming_bytes=saved_file["file_size"],
            db=db,
        )
        paper = PreviousYearPaper(
            subject_id=owned_subject_id,
            user_id=user_id,
            exam_title=exam_title.strip(),
            exam_year=exam_year,
            semester_label=semester_label.strip(),
            total_marks=total_marks,
            original_filename=saved_file["original_filename"],
            stored_filename=saved_file["stored_filename"],
            file_size=saved_file["file_size"],
            page_count=None,
            extracted_text=None,
            extraction_status="pending",
            extraction_error=None,
        )
        db.add(paper)
        db.flush()
        db.refresh(paper)
        response_data = PYQPaperResponse.model_validate(paper)
    except HTTPException:
        db.rollback()
        try:
            delete_pdf_file(
                user_id=user_id,
                stored_filename=saved_file["stored_filename"],
                base_dir=PYQ_STORAGE_DIR,
            )
        except Exception:
            logger.exception("Failed to clean up PYQ PDF after HTTP rejection")
        raise

    except Exception as exc:
        db.rollback()
        try:
            delete_pdf_file(
                user_id=user_id,
                stored_filename=saved_file["stored_filename"],
                base_dir=PYQ_STORAGE_DIR,
            )
        except Exception:
            logger.exception("Failed to clean up PYQ PDF after DB error")
        raise HTTPException(
            status_code=500,
            detail="Unable to save question paper metadata",
        ) from exc

    try:
        db.commit()
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to confirm question paper storage",
        ) from exc

    return response_data


# =====================================
# 2. LIST & RETRIEVE QUESTION PAPERS
# =====================================


@router.get("/papers", response_model=list[PYQPaperResponse])
def list_pyq_papers(
    subject_id: int | None = Query(default=None, gt=0),
    exam_year: int | None = Query(default=None, ge=1990, le=2100),
    semester_label: str | None = Query(default=None, max_length=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = (
        db.query(PreviousYearPaper)
        .filter(PreviousYearPaper.user_id == current_user.id)
        .options(defer(PreviousYearPaper.extracted_text))
    )
    if subject_id is not None:
        get_owned_subject(subject_id, current_user.id, db)
        query = query.filter(PreviousYearPaper.subject_id == subject_id)
    if exam_year is not None:
        query = query.filter(PreviousYearPaper.exam_year == exam_year)
    if semester_label:
        query = query.filter(PreviousYearPaper.semester_label == semester_label.strip())

    return query.order_by(
        PreviousYearPaper.exam_year.desc(),
        PreviousYearPaper.created_at.desc(),
        PreviousYearPaper.id.desc(),
    ).all()


@router.get("/papers/{paper_id}", response_model=PYQPaperResponse)
def get_pyq_paper(
    paper_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _get_owned_paper(paper_id, current_user.id, db)


# =====================================
# 3. EXTRACT, TEXT, DOWNLOAD, DELETE
# =====================================


@router.post("/papers/{paper_id}/extract", response_model=PYQPaperResponse)
def extract_pyq_paper_text(
    paper_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id = current_user.id
    paper = _get_owned_paper(paper_id, user_id, db, lock=True)

    if paper.extraction_status == "processing":
        raise HTTPException(
            status_code=409,
            detail="Question paper is already being processed",
        )
    if paper.extraction_status == "completed":
        res = PYQPaperResponse.model_validate(paper)
        db.commit()
        return res

    stored_filename = paper.stored_filename
    paper.extraction_status = "processing"
    paper.extraction_error = None
    db.commit()

    try:
        result = process_stored_pdf(
            user_id=user_id,
            stored_filename=stored_filename,
            base_dir=PYQ_STORAGE_DIR,
        )
    except Exception:
        logger.exception("Unexpected PYQ PDF processing error")
        result = {
            "page_count": None,
            "extracted_text": None,
            "extraction_status": "failed",
            "extraction_error": "Unable to process this question paper PDF",
        }

    paper = _get_owned_paper(paper_id, user_id, db, lock=True)
    paper.page_count = result["page_count"]
    paper.extracted_text = result["extracted_text"]
    paper.extraction_status = result["extraction_status"]
    paper.extraction_error = result["extraction_error"]
    db.flush()
    db.refresh(paper, attribute_names=["updated_at"])
    response_data = PYQPaperResponse.model_validate(paper)
    db.commit()
    return response_data


@router.get("/papers/{paper_id}/text", response_model=PYQPaperTextResponse)
def get_pyq_paper_text(
    paper_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _get_owned_paper(paper_id, current_user.id, db, include_text=True)


@router.get("/papers/{paper_id}/download")
def download_pyq_paper(
    paper_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    paper = _get_owned_paper(paper_id, current_user.id, db)
    file_path = get_pdf_path(
        user_id=current_user.id,
        stored_filename=paper.stored_filename,
        base_dir=PYQ_STORAGE_DIR,
    )
    if not file_path.is_file():
        raise HTTPException(status_code=404, detail="Stored PDF file not found")

    return FileResponse(
        path=file_path,
        filename=paper.original_filename,
        media_type="application/pdf",
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.delete(
    "/papers/{paper_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
def delete_pyq_paper(
    paper_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id = current_user.id
    paper = _get_owned_paper(paper_id, user_id, db, lock=True)
    if paper.extraction_status == "processing":
        raise HTTPException(
            status_code=409,
            detail="Cannot delete a question paper while it is being processed",
        )

    stored_filename = paper.stored_filename
    db.delete(paper)
    db.commit()

    try:
        delete_pdf_file(
            user_id=user_id,
            stored_filename=stored_filename,
            base_dir=PYQ_STORAGE_DIR,
        )
    except Exception:
        logger.exception("PYQ record deleted but physical file cleanup failed")

    return Response(status_code=status.HTTP_204_NO_CONTENT)


# =====================================
# 4. RUN & RETRIEVE PYQ ANALYSIS
# =====================================


@router.post(
    "/analyze",
    response_model=PYQAnalysisResponse,
    status_code=status.HTTP_201_CREATED,
)
def analyze_pyq_papers(
    payload: PYQAnalyzeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    ai_service: CentralAIService = Depends(get_ai_service),
):
    subject = get_owned_subject(payload.subject_id, current_user.id, db)

    unique_ids = list(dict.fromkeys(payload.paper_ids))
    papers = (
        db.query(PreviousYearPaper)
        .filter(
            PreviousYearPaper.user_id == current_user.id,
            PreviousYearPaper.subject_id == subject.id,
            PreviousYearPaper.id.in_(unique_ids),
        )
        .order_by(PreviousYearPaper.exam_year.asc(), PreviousYearPaper.id.asc())
        .all()
    )

    if len(papers) != len(unique_ids):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="One or more selected question papers were not found for this subject.",
        )

    unready = [
        paper.exam_title
        for paper in papers
        if paper.extraction_status != "completed" or not (paper.extracted_text or "").strip()
    ]
    if unready:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Please extract readable text first for: " + ", ".join(unready)
            ),
        )

    analysis_output = run_pyq_analysis(
        papers=papers,
        user_id=current_user.id,
        include_ai_recommendations=payload.include_ai_recommendations,
        consent_confirmed=payload.consent_confirmed,
        ai_service=ai_service,
    )

    source_papers = [
        {
            "id": p.id,
            "exam_title": p.exam_title,
            "exam_year": p.exam_year,
            "semester_label": p.semester_label,
            "total_marks": p.total_marks,
            "original_filename": p.original_filename,
        }
        for p in papers
    ]

    default_title = (
        f"{subject.code} Analysis ({len(papers)} paper{'s' if len(papers) > 1 else ''})"
    )
    title = (payload.analysis_title or default_title).strip()

    recommendations_bundle = {
        "historical_patterns": analysis_output["historical_patterns"],
        "ai_recommendations": analysis_output["ai_recommendations"],
        "ai_disclaimer": analysis_output["ai_disclaimer"],
        "ai_status_note": analysis_output["ai_status_note"],
    }

    record = PYQAnalysisResult(
        subject_id=subject.id,
        user_id=current_user.id,
        analysis_title=title,
        source_paper_ids_json=json.dumps([p.id for p in papers]),
        source_papers_json=json.dumps(source_papers),
        analysis_mode=analysis_output["analysis_mode"],
        extracted_questions_json=json.dumps(analysis_output["extracted_questions"]),
        repeated_questions_json=json.dumps(analysis_output["repeated_questions"]),
        similar_questions_json=json.dumps(analysis_output["similar_questions"]),
        topic_frequency_json=json.dumps(analysis_output["topic_frequency"]),
        unit_distribution_json=json.dumps(analysis_output["unit_distribution"]),
        marks_distribution_json=json.dumps(analysis_output["marks_distribution"]),
        recommendations_json=json.dumps(recommendations_bundle),
        ai_used=analysis_output["ai_used"],
        provider=analysis_output["provider"],
        model=analysis_output["model"],
    )

    try:
        db.add(record)
        db.commit()
        db.refresh(record)
    except SQLAlchemyError as exc:
        db.rollback()
        logger.exception("Failed to save PYQ analysis")
        raise HTTPException(
            status_code=500,
            detail="Unable to save PYQ analysis result",
        ) from exc

    return _serialize_analysis(record)


@router.get("/analyses", response_model=list[PYQAnalysisResponse])
def list_pyq_analyses(
    subject_id: int | None = Query(default=None, gt=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(PYQAnalysisResult).filter(
        PYQAnalysisResult.user_id == current_user.id
    )
    if subject_id is not None:
        get_owned_subject(subject_id, current_user.id, db)
        query = query.filter(PYQAnalysisResult.subject_id == subject_id)

    records = query.order_by(
        PYQAnalysisResult.created_at.desc(),
        PYQAnalysisResult.id.desc(),
    ).all()
    return [_serialize_analysis(record) for record in records]


@router.get("/analyses/{analysis_id}", response_model=PYQAnalysisResponse)
def get_pyq_analysis(
    analysis_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = (
        db.query(PYQAnalysisResult)
        .filter(
            PYQAnalysisResult.id == analysis_id,
            PYQAnalysisResult.user_id == current_user.id,
        )
        .first()
    )
    if not record:
        raise HTTPException(status_code=404, detail="PYQ analysis not found")
    return _serialize_analysis(record)


@router.delete(
    "/analyses/{analysis_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
def delete_pyq_analysis(
    analysis_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = (
        db.query(PYQAnalysisResult)
        .filter(
            PYQAnalysisResult.id == analysis_id,
            PYQAnalysisResult.user_id == current_user.id,
        )
        .first()
    )
    if not record:
        raise HTTPException(status_code=404, detail="PYQ analysis not found")
    db.delete(record)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

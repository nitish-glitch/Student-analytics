
import logging

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    UploadFile,
    File,
    Form,
    Query,
    Response,
    status
)

from fastapi.responses import FileResponse

from sqlalchemy.orm import Session, defer
from sqlalchemy.exc import SQLAlchemyError

from app.database import get_db

from app.models import (
    User,
    Subject,
    Document
)

from app.schemas import (
    DocumentResponse,
    DocumentDetailResponse,
    DocumentTextResponse
)

from app.dependencies import get_current_user

from app.file_storage import (
    save_pdf_file,
    get_pdf_path,
    delete_pdf_file
)

from app.pdf_processor import process_stored_pdf
from app.security_hardening import enforce_user_storage_quota


# =====================================
# LOGGER
# =====================================

logger = logging.getLogger(__name__)


# =====================================
# DOCUMENT ROUTER
# =====================================

router = APIRouter(
    prefix="/documents",
    tags=["AI PDF Assistant"]
)


# =====================================
# HELPER: VERIFY SUBJECT OWNERSHIP
# =====================================

def get_owned_subject(
    subject_id: int,
    user_id: int,
    db: Session
):

    subject = (
        db.query(Subject)
        .filter(
            Subject.id == subject_id,
            Subject.user_id == user_id
        )
        .first()
    )

    if not subject:

        raise HTTPException(
            status_code=404,
            detail="Subject not found"
        )

    return subject


# =====================================
# HELPER: VERIFY DOCUMENT OWNERSHIP
# =====================================

def get_owned_document(
    document_id: int,
    user_id: int,
    db: Session,
    include_text: bool = False,
    lock: bool = False
):

    query = (
        db.query(Document)
        .join(
            Subject,
            Document.subject_id == Subject.id
        )
        .filter(
            Document.id == document_id,
            Subject.user_id == user_id
        )
    )

    # Avoid loading large extracted text unnecessarily
    if not include_text:

        query = query.options(
            defer(Document.extracted_text)
        )

    # Prevent conflicting database operations
    if lock:

        query = query.with_for_update()

    document = query.first()

    if not document:

        raise HTTPException(
            status_code=404,
            detail="Document not found"
        )

    return document


# =====================================
# 1. UPLOAD PDF DOCUMENT
# =====================================

@router.post(
    "/upload",
    response_model=DocumentDetailResponse,
    status_code=status.HTTP_201_CREATED
)
async def upload_document(

    subject_id: int = Form(...),

    file: UploadFile = File(...),

    current_user: User = Depends(
        get_current_user
    ),

    db: Session = Depends(get_db)

):

    user_id = current_user.id

    # Verify subject ownership
    try:

        subject = get_owned_subject(
            subject_id,
            user_id,
            db
        )

        owned_subject_id = subject.id

    except BaseException:

        await file.close()
        raise


    # Save original PDF to disk

    saved_file = await save_pdf_file(
        file=file,
        user_id=user_id
    )


    # Create database record

    try:

        enforce_user_storage_quota(
            user_id=user_id,
            incoming_bytes=saved_file["file_size"],
            db=db,
        )

        new_document = Document(

            subject_id=owned_subject_id,

            original_filename=(
                saved_file["original_filename"]
            ),

            stored_filename=(
                saved_file["stored_filename"]
            ),

            file_size=saved_file["file_size"],

            page_count=None,

            extracted_text=None,

            extraction_status="pending",

            extraction_error=None

        )

        db.add(new_document)

        db.flush()

        db.refresh(new_document)

        response_data = (
            DocumentDetailResponse.model_validate(
                new_document
            )
        )

    except HTTPException:

        db.rollback()

        try:

            delete_pdf_file(
                user_id=user_id,
                stored_filename=(
                    saved_file["stored_filename"]
                )
            )

        except Exception:

            logger.exception(
                "Failed to clean up uploaded PDF after quota check"
            )

        raise

    except Exception:

        db.rollback()

        try:

            delete_pdf_file(
                user_id=user_id,
                stored_filename=(
                    saved_file["stored_filename"]
                )
            )

        except Exception:

            logger.exception(
                "Failed to clean up uploaded PDF"
            )

        logger.exception(
            "Failed to prepare document record"
        )

        raise HTTPException(
            status_code=500,
            detail="Unable to save document information"
        )


    # Commit database transaction

    try:

        db.commit()

    except SQLAlchemyError:

        db.rollback()

        logger.exception(
            "Document commit failed; "
            "storage reconciliation may be required"
        )

        raise HTTPException(
            status_code=500,
            detail="Unable to confirm document storage"
        )

    return response_data


# =====================================
# 2. GET ALL DOCUMENTS
# =====================================

@router.get(
    "",
    response_model=list[DocumentResponse]
)
def get_all_documents(

    subject_id: int | None = Query(
        default=None,
        gt=0
    ),

    limit: int = Query(
        default=200,
        ge=1,
        le=500
    ),

    offset: int = Query(
        default=0,
        ge=0
    ),

    current_user: User = Depends(
        get_current_user
    ),

    db: Session = Depends(get_db)

):

    # Retrieve only authenticated student's PDFs

    query = (
        db.query(Document)
        .join(
            Subject,
            Document.subject_id == Subject.id
        )
        .filter(
            Subject.user_id == current_user.id
        )
        .options(
            defer(Document.extracted_text)
        )
    )


    # Optional filter by subject

    if subject_id is not None:

        get_owned_subject(
            subject_id,
            current_user.id,
            db
        )

        query = query.filter(
            Document.subject_id == subject_id
        )


    documents = (
        query
        .order_by(
            Document.created_at.desc(),
            Document.id.desc()
        )
        .offset(offset)
        .limit(limit)
        .all()
    )

    return documents


# =====================================
# 3. GET DOCUMENT DETAILS
# =====================================

@router.get(
    "/{document_id}",
    response_model=DocumentDetailResponse
)
def get_document(

    document_id: int,

    current_user: User = Depends(
        get_current_user
    ),

    db: Session = Depends(get_db)

):

    document = get_owned_document(
        document_id,
        current_user.id,
        db
    )

    return document


# =====================================
# 4. EXTRACT PDF TEXT
# =====================================

@router.post(
    "/{document_id}/extract",
    response_model=DocumentDetailResponse
)
def extract_document_text(

    document_id: int,

    current_user: User = Depends(
        get_current_user
    ),

    db: Session = Depends(get_db)

):

    user_id = current_user.id

    # Lock the record while claiming extraction

    document = get_owned_document(
        document_id,
        user_id,
        db,
        lock=True
    )


    # Avoid duplicate processing

    if document.extraction_status == "processing":

        raise HTTPException(
            status_code=409,
            detail="Document is already being processed"
        )


    # Return existing result if already completed

    if document.extraction_status == "completed":

        response_data = (
            DocumentDetailResponse.model_validate(
                document
            )
        )

        db.commit()

        return response_data


    stored_filename = document.stored_filename


    # Set processing status

    document.extraction_status = "processing"

    document.extraction_error = None

    try:

        db.commit()

    except SQLAlchemyError:

        db.rollback()

        logger.exception(
            "Unable to start PDF extraction"
        )

        raise HTTPException(
            status_code=500,
            detail="Unable to start PDF extraction"
        )


    # =================================
    # PROCESS THE PDF
    # =================================

    try:

        result = process_stored_pdf(
            user_id=user_id,
            stored_filename=stored_filename
        )

    except Exception:

        logger.exception(
            "Unexpected PDF processing error"
        )

        result = {
            "page_count": None,
            "extracted_text": None,
            "extraction_status": "failed",
            "extraction_error": (
                "Unable to process this PDF"
            )
        }


    # =================================
    # SAVE EXTRACTION RESULTS
    # =================================

    try:

        document = get_owned_document(
            document_id,
            user_id,
            db,
            lock=True
        )

        document.page_count = (
            result["page_count"]
        )

        document.extracted_text = (
            result["extracted_text"]
        )

        document.extraction_status = (
            result["extraction_status"]
        )

        document.extraction_error = (
            result["extraction_error"]
        )

        db.flush()

        db.refresh(
            document,
            attribute_names=[
                "updated_at"
            ]
        )

        response_data = (
            DocumentDetailResponse.model_validate(
                document
            )
        )

        db.commit()

        return response_data

    except SQLAlchemyError:

        db.rollback()

        logger.exception(
            "Failed to save PDF extraction results"
        )


        # Attempt to recover processing status

        try:

            failed_document = get_owned_document(
                document_id,
                user_id,
                db,
                lock=True
            )

            if (
                failed_document.extraction_status
                == "processing"
            ):

                failed_document.extraction_status = (
                    "failed"
                )

                failed_document.extraction_error = (
                    "Unable to save extraction results. "
                    "Please try again."
                )

                db.commit()

        except Exception:

            db.rollback()

            logger.exception(
                "Unable to recover extraction status"
            )

        raise HTTPException(
            status_code=500,
            detail="Unable to save extracted text"
        )


# =====================================
# 5. GET EXTRACTED PDF TEXT
# =====================================

@router.get(
    "/{document_id}/text",
    response_model=DocumentTextResponse
)
def get_document_text(

    document_id: int,

    current_user: User = Depends(
        get_current_user
    ),

    db: Session = Depends(get_db)

):

    document = get_owned_document(
        document_id,
        current_user.id,
        db,
        include_text=True
    )

    return document


# =====================================
# 6. DOWNLOAD ORIGINAL PDF
# =====================================

@router.get(
    "/{document_id}/download"
)
def download_document(

    document_id: int,

    current_user: User = Depends(
        get_current_user
    ),

    db: Session = Depends(get_db)

):

    document = get_owned_document(
        document_id,
        current_user.id,
        db
    )

    file_path = get_pdf_path(

        user_id=current_user.id,

        stored_filename=(
            document.stored_filename
        )

    )

    if not file_path.is_file():

        raise HTTPException(
            status_code=404,
            detail="Stored PDF file not found"
        )

    return FileResponse(

        path=file_path,

        filename=document.original_filename,

        media_type="application/pdf",

        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff"
        }

    )


# =====================================
# 7. DELETE PDF DOCUMENT
# =====================================

@router.delete(
    "/{document_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response
)
def delete_document(

    document_id: int,

    current_user: User = Depends(
        get_current_user
    ),

    db: Session = Depends(get_db)

):

    user_id = current_user.id

    document = get_owned_document(
        document_id,
        user_id,
        db,
        lock=True
    )


    # Do not delete while extraction is running

    if document.extraction_status == "processing":

        raise HTTPException(
            status_code=409,
            detail=(
                "Cannot delete a document "
                "while it is being processed"
            )
        )


    stored_filename = document.stored_filename


    # Delete database record first

    try:

        db.delete(document)

        db.commit()

    except SQLAlchemyError:

        db.rollback()

        logger.exception(
            "Unable to delete document record"
        )

        raise HTTPException(
            status_code=500,
            detail="Unable to delete document"
        )


    # Remove physical PDF file

    try:

        delete_pdf_file(
            user_id=user_id,
            stored_filename=stored_filename
        )

    except Exception:

        logger.exception(
            "Document record deleted but "
            "physical file cleanup failed"
        )

        # Database deletion already succeeded.
        # Remaining file requires reconciliation.


    return Response(
        status_code=status.HTTP_204_NO_CONTENT
    )

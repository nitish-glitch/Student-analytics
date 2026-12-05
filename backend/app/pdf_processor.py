
import logging
import re

from pathlib import Path

from pypdf import PdfReader

from app.file_storage import PDF_STORAGE_DIR, get_pdf_path


# =====================================
# LOGGER
# =====================================

logger = logging.getLogger(__name__)


# =====================================
# PDF PROCESSING CONFIGURATION
# =====================================

# Maximum number of pages per PDF
MAX_PDF_PAGES = 300

# Maximum extracted text characters
MAX_TEXT_LENGTH = 1_000_000


# =====================================
# CLEAN EXTRACTED TEXT
# =====================================

def clean_extracted_text(text: str):

    if not text:
        return ""

    # Remove null characters
    text = text.replace("\x00", "")

    # Normalize line breaks
    text = text.replace("\r\n", "\n")
    text = text.replace("\r", "\n")

    # Remove unnecessary horizontal whitespace
    text = re.sub(r"[ \t]+", " ", text)

    # Remove excessive empty lines
    text = re.sub(r"\n{3,}", "\n\n", text)

    return text.strip()


# =====================================
# CREATE EXTRACTION RESULT
# =====================================

def create_extraction_result(
    extraction_status: str,
    page_count: int | None = None,
    extracted_text: str | None = None,
    extraction_error: str | None = None
):

    return {
        "page_count": page_count,
        "extracted_text": extracted_text,
        "extraction_status": extraction_status,
        "extraction_error": extraction_error
    }


# =====================================
# EXTRACT TEXT FROM PDF
# =====================================

def extract_pdf_text(
    file_path: str | Path
):

    file_path = Path(file_path)

    page_count = None


    # Check whether the file exists

    if not file_path.is_file():

        return create_extraction_result(
            extraction_status="failed",
            extraction_error="PDF file not found"
        )


    try:

        # Open PDF safely

        with file_path.open("rb") as pdf_file:

            reader = PdfReader(
                pdf_file,
                strict=False
            )


            # Reject encrypted PDFs

            if reader.is_encrypted:

                return create_extraction_result(
                    extraction_status="failed",
                    extraction_error=(
                        "Encrypted or password-protected "
                        "PDFs are not supported"
                    )
                )


            # Count PDF pages

            page_count = len(reader.pages)


            # Check empty PDF

            if page_count == 0:

                return create_extraction_result(
                    extraction_status="no_text",
                    page_count=0,
                    extraction_error=(
                        "The PDF does not contain any pages"
                    )
                )


            # Check maximum page limit

            if page_count > MAX_PDF_PAGES:

                return create_extraction_result(
                    extraction_status="failed",
                    page_count=page_count,
                    extraction_error=(
                        f"PDF cannot exceed "
                        f"{MAX_PDF_PAGES} pages"
                    )
                )


            # Store extracted pages

            extracted_pages = []

            total_characters = 0


            # Extract text page by page

            for page_number, page in enumerate(
                reader.pages,
                start=1
            ):

                raw_text = page.extract_text() or ""

                page_text = clean_extracted_text(
                    raw_text
                )


                # Skip pages without readable text

                if not page_text:
                    continue


                # Preserve original page numbers

                formatted_page = (
                    f"[Page {page_number}]\n"
                    f"{page_text}"
                )


                # Check extracted text size

                separator_length = (
                    2 if extracted_pages else 0
                )

                total_characters += (
                    len(formatted_page)
                    + separator_length
                )

                if total_characters > MAX_TEXT_LENGTH:

                    return create_extraction_result(
                        extraction_status="failed",
                        page_count=page_count,
                        extraction_error=(
                            "Extracted text exceeds "
                            "the supported character limit"
                        )
                    )


                extracted_pages.append(
                    formatted_page
                )


            # Combine all extracted pages

            full_text = "\n\n".join(
                extracted_pages
            )


            # Detect documents without readable text

            if not full_text.strip():

                return create_extraction_result(
                    extraction_status="no_text",
                    page_count=page_count,
                    extraction_error=(
                        "No readable text was found. "
                        "This PDF may require OCR."
                    )
                )


            # Successful extraction

            return create_extraction_result(
                extraction_status="completed",
                page_count=page_count,
                extracted_text=full_text,
                extraction_error=None
            )


    except Exception:

        logger.exception(
            "PDF text extraction failed"
        )

        return create_extraction_result(
            extraction_status="failed",
            page_count=page_count,
            extraction_error=(
                "Unable to read or process this PDF"
            )
        )


# =====================================
# PROCESS A STUDENT'S STORED PDF
# =====================================

def process_stored_pdf(
    user_id: int,
    stored_filename: str,
    base_dir: Path = PDF_STORAGE_DIR
):

    file_path = get_pdf_path(
        user_id=user_id,
        stored_filename=stored_filename,
        base_dir=base_dir
    )

    return extract_pdf_text(file_path)

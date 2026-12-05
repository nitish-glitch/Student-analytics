
from pathlib import Path
from uuid import uuid4

from fastapi import UploadFile, HTTPException


# =====================================
# STORAGE CONFIGURATION
# =====================================

# Backend root directory
BASE_DIR = Path(__file__).resolve().parent.parent


# Main PDF storage directory
PDF_STORAGE_DIR = BASE_DIR / "uploads" / "pdfs"

# PYQ PDF storage directory
PYQ_STORAGE_DIR = BASE_DIR / "uploads" / "pyqs"


# Maximum allowed file size: 20 MB
MAX_FILE_SIZE = 20 * 1024 * 1024


# Read files in 1 MB chunks
CHUNK_SIZE = 1024 * 1024


# =====================================
# INITIALIZE STORAGE
# =====================================

def initialize_storage(base_dir: Path = PDF_STORAGE_DIR):

    base_dir.mkdir(
        parents=True,
        exist_ok=True
    )

    return base_dir


# =====================================
# CREATE USER STORAGE DIRECTORY
# =====================================

def get_user_storage_directory(
    user_id: int,
    base_dir: Path = PDF_STORAGE_DIR
):

    if user_id <= 0:

        raise ValueError("Invalid user ID")

    initialize_storage(base_dir=base_dir)

    user_directory = (
        base_dir / f"user_{user_id}"
    )

    user_directory.mkdir(
        parents=True,
        exist_ok=True
    )

    return user_directory


# =====================================
# VALIDATE PDF FILENAME
# =====================================

def validate_pdf_filename(filename: str):

    if not filename:

        raise HTTPException(
            status_code=400,
            detail="Filename is required"
        )

    # Remove any directory information
    clean_filename = (
        filename.replace("\\", "/").split("/")[-1]
    )

    if (
        not clean_filename
        or len(clean_filename) > 255
        or any(ord(char) < 32 for char in clean_filename)
    ):

        raise HTTPException(
            status_code=400,
            detail="Invalid filename"
        )

    if Path(clean_filename).suffix.lower() != ".pdf":

        raise HTTPException(
            status_code=400,
            detail="Only PDF files are allowed"
        )

    return clean_filename


# =====================================
# SAVE UPLOADED PDF
# =====================================

async def save_pdf_file(
    file: UploadFile,
    user_id: int,
    base_dir: Path = PDF_STORAGE_DIR
):

    file_path = None
    file_created = False

    try:

        # Validate original filename
        original_filename = validate_pdf_filename(
            file.filename or ""
        )

        # Check actual PDF file signature
        header = await file.read(5)

        if header != b"%PDF-":

            raise HTTPException(
                status_code=400,
                detail="Invalid PDF file"
            )

        # Return to beginning of the file
        await file.seek(0)


        # Create student's storage directory
        user_directory = get_user_storage_directory(
            user_id,
            base_dir=base_dir
        )


        # Generate a unique filename
        stored_filename = f"{uuid4().hex}.pdf"

        file_path = user_directory / stored_filename

        total_size = 0


        # Save file in small chunks
        with file_path.open("xb") as destination:

            file_created = True

            while True:

                chunk = await file.read(CHUNK_SIZE)

                if not chunk:
                    break

                total_size += len(chunk)


                # Check maximum file size
                if total_size > MAX_FILE_SIZE:

                    raise HTTPException(
                        status_code=413,
                        detail="PDF size cannot exceed 20 MB"
                    )

                destination.write(chunk)


        # Return saved document information
        return {
            "original_filename": original_filename,
            "stored_filename": stored_filename,
            "file_size": total_size,
            "file_path": str(file_path),
        }


    except BaseException:

        # Remove incomplete file if saving fails
        if file_created and file_path is not None:

            file_path.unlink(missing_ok=True)

        raise


    finally:

        await file.close()


# =====================================
# GET STORED PDF PATH
# =====================================

def get_pdf_path(
    user_id: int,
    stored_filename: str,
    base_dir: Path = PDF_STORAGE_DIR
):

    if user_id <= 0:

        raise ValueError("Invalid user ID")


    # Accept only generated UUID filenames
    file_id = Path(stored_filename).stem

    if (
        len(file_id) != 32
        or any(
            char not in "0123456789abcdef"
            for char in file_id
        )
        or stored_filename != f"{file_id}.pdf"
    ):

        raise HTTPException(
            status_code=400,
            detail="Invalid stored filename"
        )


    user_directory = (
        base_dir / f"user_{user_id}"
    ).resolve()

    file_path = (
        user_directory / stored_filename
    ).resolve()


    # Prevent access outside user's directory
    if not file_path.is_relative_to(user_directory):

        raise HTTPException(
            status_code=400,
            detail="Invalid file path"
        )

    return file_path


# =====================================
# DELETE STORED PDF
# =====================================

def delete_pdf_file(
    user_id: int,
    stored_filename: str,
    base_dir: Path = PDF_STORAGE_DIR
):

    file_path = get_pdf_path(
        user_id,
        stored_filename,
        base_dir=base_dir
    )

    if file_path.is_file():

        file_path.unlink()

        return True

    return False

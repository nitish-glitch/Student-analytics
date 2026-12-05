
from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Response,
    status
)

from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.database import get_db

from app.models import User, Subject

from app.schemas import (
    SubjectCreate,
    SubjectUpdate,
    SubjectResponse
)

from app.dependencies import get_current_user


router = APIRouter(
    prefix="/subjects",
    tags=["Subject Workspace"]
)


# =====================================
# HELPER FUNCTION: CHECK SUBJECT OWNER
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
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Subject not found"
        )

    return subject


# =====================================
# 1. CREATE SUBJECT
# =====================================

@router.post(
    "",
    response_model=SubjectResponse,
    status_code=status.HTTP_201_CREATED
)
def create_subject(
    subject_data: SubjectCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    # Check duplicate subject code
    existing_subject = (
        db.query(Subject)
        .filter(
            Subject.user_id == current_user.id,
            Subject.code == subject_data.code
        )
        .first()
    )

    if existing_subject:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A subject with this code already exists"
        )

    # Create subject for the logged-in student
    new_subject = Subject(
        user_id=current_user.id,
        name=subject_data.name,
        code=subject_data.code,
        description=subject_data.description or None
    )

    db.add(new_subject)

    try:
        db.commit()

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Unable to create subject due to a database conflict"
        )

    db.refresh(new_subject)

    return new_subject


# =====================================
# 2. GET ALL SUBJECTS
# =====================================

@router.get(
    "",
    response_model=list[SubjectResponse]
)
def get_all_subjects(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    subjects = (
        db.query(Subject)
        .filter(
            Subject.user_id == current_user.id
        )
        .order_by(
            Subject.created_at.desc(),
            Subject.id.desc()
        )
        .all()
    )

    return subjects


# =====================================
# 3. GET INDIVIDUAL SUBJECT
# =====================================

@router.get(
    "/{subject_id}",
    response_model=SubjectResponse
)
def get_subject(
    subject_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    subject = get_owned_subject(
        subject_id,
        current_user.id,
        db
    )

    return subject


# =====================================
# 4. UPDATE SUBJECT
# =====================================

@router.patch(
    "/{subject_id}",
    response_model=SubjectResponse
)
def update_subject(
    subject_id: int,
    subject_data: SubjectUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    # Verify subject ownership
    subject = get_owned_subject(
        subject_id,
        current_user.id,
        db
    )

    # Get only submitted fields
    updated_data = subject_data.model_dump(
        exclude_unset=True
    )

    # Check duplicate code when changing subject code
    if "code" in updated_data:
        existing_subject = (
            db.query(Subject)
            .filter(
                Subject.user_id == current_user.id,
                Subject.code == updated_data["code"],
                Subject.id != subject.id
            )
            .first()
        )

        if existing_subject:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A subject with this code already exists"
            )

    # Update subject name
    if "name" in updated_data:
        subject.name = updated_data["name"]

    # Update subject code
    if "code" in updated_data:
        subject.code = updated_data["code"]

    # Update subject description
    if "description" in updated_data:
        subject.description = (
            updated_data["description"] or None
        )

    try:
        db.commit()

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Unable to update subject due to a database conflict"
        )

    db.refresh(subject)

    return subject


# =====================================
# 5. DELETE SUBJECT
# =====================================

@router.delete(
    "/{subject_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response
)
def delete_subject(
    subject_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    # Verify subject ownership
    subject = get_owned_subject(
        subject_id,
        current_user.id,
        db
    )

    # Delete subject from MySQL
    db.delete(subject)

    try:
        db.commit()

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Subject cannot be deleted because related records exist"
        )

    return Response(
        status_code=status.HTTP_204_NO_CONTENT
    )

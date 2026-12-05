
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User

from app.schemas import (
    PasswordChangeRequest,
    PasswordChangeResponse,
    UserCreate,
    UserResponse,
    UserLogin,
    UserUpdate
)

from app.security import (
    hash_password,
    verify_password,
    create_access_token
)

from app.dependencies import get_current_user
from app.security_hardening import check_auth_rate_limit


router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)


# 1. STUDENT REGISTRATION
@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(check_auth_rate_limit)],
)
def register_user(
    user_data: UserCreate,
    db: Session = Depends(get_db)
):
    existing_user = (
        db.query(User)
        .filter(User.email == user_data.email)
        .first()
    )

    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email is already registered"
        )

    hashed_password = hash_password(user_data.password)

    new_user = User(
        full_name=user_data.full_name,
        email=user_data.email,
        password_hash=hashed_password,
        role="student"
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    return new_user


# 2. STUDENT LOGIN
@router.post(
    "/login",
    dependencies=[Depends(check_auth_rate_limit)],
)
def login_user(
    user_data: UserLogin,
    db: Session = Depends(get_db)
):
    user = (
        db.query(User)
        .filter(User.email == user_data.email)
        .first()
    )

    if not user or not verify_password(
        user_data.password,
        user.password_hash
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password"
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is inactive"
        )

    access_token = create_access_token(
        user_id=user.id,
        role=user.role
    )

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": UserResponse.model_validate(user)
    }


# 3. GET CURRENT LOGGED-IN USER
@router.get(
    "/me",
    response_model=UserResponse
)
def read_current_user(
    current_user: User = Depends(get_current_user)
):
    return current_user


# 4. UPDATE CURRENT STUDENT PROFILE
@router.patch(
    "/me",
    response_model=UserResponse
)
def update_current_user(
    user_data: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    # Get only the fields submitted by the student
    updated_data = user_data.model_dump(
        exclude_unset=True
    )

    # Update full name
    if "full_name" in updated_data:
        current_user.full_name = updated_data["full_name"]

    # Update academic information
    academic_fields = [
        "course",
        "semester",
        "specialization",
        "institution"
    ]

    for field in academic_fields:
        if field in updated_data:
            value = updated_data[field]

            setattr(
                current_user,
                field,
                value or None
            )

    # Save updated information in MySQL
    db.commit()

    # Retrieve the latest student information
    db.refresh(current_user)

    return current_user


# 5. CHANGE CURRENT USER PASSWORD
@router.post(
    "/change-password",
    response_model=PasswordChangeResponse
)
def change_current_user_password(
    payload: PasswordChangeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect."
        )

    if payload.current_password == payload.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from your current password."
        )

    current_user.password_hash = hash_password(payload.new_password)
    db.commit()

    return PasswordChangeResponse(
        message="Password updated successfully."
    )

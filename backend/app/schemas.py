
from datetime import datetime
from typing import Literal

from pydantic import (
    BaseModel,
    EmailStr,
    Field,
    ConfigDict,
    field_validator
)


# =====================================
# USER AUTHENTICATION SCHEMAS
# =====================================


# 1. Student registration
class UserCreate(BaseModel):
    full_name: str = Field(
        min_length=2,
        max_length=100
    )

    email: EmailStr

    password: str = Field(
        min_length=8,
        max_length=128
    )


# 2. Student login
class UserLogin(BaseModel):
    email: EmailStr
    password: str


# 3. Update student profile
class UserUpdate(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True
    )

    full_name: str = Field(
        min_length=2,
        max_length=100
    )

    course: str | None = Field(
        default=None,
        max_length=100
    )

    semester: str | None = Field(
        default=None,
        max_length=20
    )

    specialization: str | None = Field(
        default=None,
        max_length=150
    )

    institution: str | None = Field(
        default=None,
        max_length=200
    )


# 4. Return student information
class UserResponse(BaseModel):
    model_config = ConfigDict(
        from_attributes=True
    )

    id: int
    full_name: str
    email: EmailStr
    role: str
    is_active: bool

    course: str | None = None
    semester: str | None = None
    specialization: str | None = None
    institution: str | None = None


class PasswordChangeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class PasswordChangeResponse(BaseModel):
    message: str


# =====================================
# SUBJECT WORKSPACE SCHEMAS
# =====================================


# 5. Create a new subject
class SubjectCreate(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True
    )

    name: str = Field(
        min_length=2,
        max_length=150
    )

    code: str = Field(
        min_length=1,
        max_length=20
    )

    description: str | None = Field(
        default=None,
        max_length=500
    )

    @field_validator("code", mode="before")
    @classmethod
    def normalize_code(cls, value):
        if isinstance(value, str):
            return value.strip().upper()
        return value


# 6. Update an existing subject
class SubjectUpdate(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True
    )

    name: str | None = Field(
        default=None,
        min_length=2,
        max_length=150
    )

    code: str | None = Field(
        default=None,
        min_length=1,
        max_length=20
    )

    description: str | None = Field(
        default=None,
        max_length=500
    )

    @field_validator("name", "code", mode="before")
    @classmethod
    def prevent_null_required_fields(cls, value):
        if value is None:
            raise ValueError(
                "This field cannot be null"
            )
        return value

    @field_validator("code", mode="before")
    @classmethod
    def normalize_code(cls, value):
        if isinstance(value, str):
            return value.strip().upper()
        return value


# 7. Return subject information
class SubjectResponse(BaseModel):
    model_config = ConfigDict(
        from_attributes=True
    )

    id: int
    user_id: int

    name: str
    code: str

    description: str | None = None

    created_at: datetime
    updated_at: datetime


# =====================================
# AI PDF ASSISTANT SCHEMAS
# =====================================


# Allowed PDF extraction statuses
ExtractionStatus = Literal[
    "pending",
    "processing",
    "completed",
    "no_text",
    "failed"
]


# 8. Return basic PDF information
class DocumentResponse(BaseModel):
    model_config = ConfigDict(
        from_attributes=True
    )

    id: int

    subject_id: int

    original_filename: str

    file_size: int = Field(
        gt=0
    )

    page_count: int | None = Field(
        default=None,
        ge=0
    )

    extraction_status: ExtractionStatus

    created_at: datetime

    updated_at: datetime


# 9. Return detailed PDF information
class DocumentDetailResponse(DocumentResponse):

    extraction_error: str | None = None


# 10. Return extracted PDF text
class DocumentTextResponse(BaseModel):
    model_config = ConfigDict(
        from_attributes=True
    )

    id: int

    subject_id: int

    original_filename: str

    page_count: int | None = Field(
        default=None,
        ge=0
    )

    extraction_status: ExtractionStatus

    extracted_text: str | None = None

    extraction_error: str | None = None



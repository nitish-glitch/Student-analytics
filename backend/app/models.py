
from sqlalchemy import (
    Column,
    Integer,
    String,
    Boolean,
    DateTime,
    ForeignKey,
    UniqueConstraint
)

from sqlalchemy.sql import func

from sqlalchemy.dialects.mysql import LONGTEXT

from app.database import Base


# =====================================
# 1. USER MODEL
# =====================================

class User(Base):
    __tablename__ = "users"

    # Basic account information

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    full_name = Column(
        String(100),
        nullable=False
    )

    email = Column(
        String(150),
        unique=True,
        index=True,
        nullable=False
    )

    # Authentication information

    password_hash = Column(
        String(255),
        nullable=False
    )

    role = Column(
        String(20),
        default="student",
        nullable=False
    )

    is_active = Column(
        Boolean,
        default=True
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    # Academic information

    course = Column(
        String(100),
        nullable=True
    )

    semester = Column(
        String(20),
        nullable=True
    )

    specialization = Column(
        String(150),
        nullable=True
    )

    institution = Column(
        String(200),
        nullable=True
    )


# =====================================
# 2. SUBJECT MODEL
# =====================================

class Subject(Base):
    __tablename__ = "subjects"

    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "code",
            name="uq_subject_user_code"
        ),
    )

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    user_id = Column(
        Integer,
        ForeignKey(
            "users.id",
            ondelete="CASCADE"
        ),
        nullable=False,
        index=True
    )

    name = Column(
        String(150),
        nullable=False
    )

    code = Column(
        String(20),
        nullable=False
    )

    description = Column(
        String(500),
        nullable=True
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False
    )


# =====================================
# 3. DOCUMENT MODEL
# =====================================

class Document(Base):
    __tablename__ = "documents"

    # Unique document ID

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    # Subject associated with the PDF

    subject_id = Column(
        Integer,
        ForeignKey(
            "subjects.id",
            ondelete="RESTRICT"
        ),
        nullable=False,
        index=True
    )

    # Original PDF filename

    original_filename = Column(
        String(255),
        nullable=False
    )

    # Unique filename generated using UUID

    stored_filename = Column(
        String(255),
        unique=True,
        nullable=False
    )

    # File size in bytes

    file_size = Column(
        Integer,
        nullable=False
    )

    # Number of pages in the PDF

    page_count = Column(
        Integer,
        nullable=True
    )

    # Extracted PDF text

    extracted_text = Column(
        LONGTEXT,
        nullable=True
    )

    # PDF text extraction status

    extraction_status = Column(
        String(20),
        default="pending",
        server_default="pending",
        nullable=False,
        index=True
    )

    # Error message if extraction fails

    extraction_error = Column(
        String(500),
        nullable=True
    )

    # Document creation timestamp

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    # Last modification timestamp

    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False
    )

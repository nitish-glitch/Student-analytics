
from sqlalchemy import (
    Column,
    Integer,
    String,
    Boolean,
    DateTime,
    Text,
    ForeignKey,
    UniqueConstraint,
    Index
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


# =====================================
# 4. DOCUMENT AI OUTPUT MODEL
# =====================================

class DocumentAIOutput(Base):
    __tablename__ = "document_ai_outputs"

    __table_args__ = (
        Index(
            "ix_doc_ai_outputs_doc_type_created",
            "document_id",
            "output_type",
            "created_at",
        ),
    )

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    document_id = Column(
        Integer,
        ForeignKey(
            "documents.id",
            ondelete="CASCADE"
        ),
        nullable=False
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

    output_type = Column(
        String(32),
        nullable=False
    )

    options_json = Column(
        Text,
        nullable=False
    )

    content_json = Column(
        LONGTEXT,
        nullable=False
    )

    cited_pages_json = Column(
        Text,
        nullable=True
    )

    provider = Column(
        String(32),
        nullable=False
    )

    model = Column(
        String(100),
        nullable=False
    )

    version = Column(
        Integer,
        default=1,
        server_default="1",
        nullable=False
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
# 5. DOCUMENT CHAT SESSION MODEL
# =====================================

class DocumentChatSession(Base):
    __tablename__ = "document_chat_sessions"

    __table_args__ = (
        Index(
            "ix_doc_chat_sessions_doc_user",
            "document_id",
            "user_id",
            "updated_at",
        ),
    )

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    document_id = Column(
        Integer,
        ForeignKey(
            "documents.id",
            ondelete="CASCADE"
        ),
        nullable=False
    )

    user_id = Column(
        Integer,
        ForeignKey(
            "users.id",
            ondelete="CASCADE"
        ),
        nullable=False
    )

    title = Column(
        String(150),
        default="New Conversation",
        server_default="New Conversation",
        nullable=False
    )

    provider = Column(
        String(32),
        nullable=False
    )

    model = Column(
        String(100),
        nullable=False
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
# 6. DOCUMENT CHAT MESSAGE MODEL
# =====================================

class DocumentChatMessage(Base):
    __tablename__ = "document_chat_messages"

    __table_args__ = (
        Index(
            "ix_doc_chat_messages_session_created",
            "session_id",
            "created_at",
            "id",
        ),
    )

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    session_id = Column(
        Integer,
        ForeignKey(
            "document_chat_sessions.id",
            ondelete="CASCADE"
        ),
        nullable=False
    )

    role = Column(
        String(20),
        nullable=False
    )

    content = Column(
        LONGTEXT,
        nullable=False
    )

    cited_pages_json = Column(
        Text,
        nullable=True
    )

    is_grounded = Column(
        Boolean,
        default=True,
        server_default="1",
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )


# =====================================
# 7. PREVIOUS YEAR PAPER MODEL
# =====================================

class PreviousYearPaper(Base):
    __tablename__ = "previous_year_papers"

    __table_args__ = (
        Index(
            "ix_pyq_papers_user_subject_year",
            "user_id",
            "subject_id",
            "exam_year",
        ),
    )

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    subject_id = Column(
        Integer,
        ForeignKey(
            "subjects.id",
            ondelete="RESTRICT"
        ),
        nullable=False
    )

    user_id = Column(
        Integer,
        ForeignKey(
            "users.id",
            ondelete="CASCADE"
        ),
        nullable=False
    )

    exam_title = Column(
        String(150),
        nullable=False
    )

    exam_year = Column(
        Integer,
        nullable=False
    )

    semester_label = Column(
        String(50),
        nullable=False
    )

    total_marks = Column(
        Integer,
        nullable=True
    )

    original_filename = Column(
        String(255),
        nullable=False
    )

    stored_filename = Column(
        String(255),
        unique=True,
        nullable=False
    )

    file_size = Column(
        Integer,
        nullable=False
    )

    page_count = Column(
        Integer,
        nullable=True
    )

    extracted_text = Column(
        LONGTEXT,
        nullable=True
    )

    extraction_status = Column(
        String(20),
        default="pending",
        server_default="pending",
        nullable=False,
        index=True
    )

    extraction_error = Column(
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
# 8. PYQ ANALYSIS RESULT MODEL
# =====================================

class PYQAnalysisResult(Base):
    __tablename__ = "pyq_analysis_results"

    __table_args__ = (
        Index(
            "ix_pyq_analysis_subject_user_created",
            "subject_id",
            "user_id",
            "created_at",
        ),
    )

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    subject_id = Column(
        Integer,
        ForeignKey(
            "subjects.id",
            ondelete="CASCADE"
        ),
        nullable=False
    )

    user_id = Column(
        Integer,
        ForeignKey(
            "users.id",
            ondelete="CASCADE"
        ),
        nullable=False
    )

    analysis_title = Column(
        String(200),
        nullable=False
    )

    source_paper_ids_json = Column(
        Text,
        nullable=False
    )

    source_papers_json = Column(
        LONGTEXT,
        nullable=False
    )

    analysis_mode = Column(
        String(32),
        default="deterministic",
        server_default="deterministic",
        nullable=False
    )

    extracted_questions_json = Column(
        LONGTEXT,
        nullable=False
    )

    repeated_questions_json = Column(
        LONGTEXT,
        nullable=False
    )

    similar_questions_json = Column(
        LONGTEXT,
        nullable=False
    )

    topic_frequency_json = Column(
        LONGTEXT,
        nullable=False
    )

    unit_distribution_json = Column(
        LONGTEXT,
        nullable=False
    )

    marks_distribution_json = Column(
        LONGTEXT,
        nullable=False
    )

    recommendations_json = Column(
        LONGTEXT,
        nullable=False
    )

    ai_used = Column(
        Boolean,
        default=False,
        server_default="0",
        nullable=False
    )

    provider = Column(
        String(32),
        nullable=True
    )

    model = Column(
        String(100),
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
# 9. ASSIGNMENT HELPER MODEL
# =====================================

class Assignment(Base):
    __tablename__ = "assignments"

    __table_args__ = (
        Index(
            "ix_assignments_user_created",
            "user_id",
            "created_at",
        ),
        Index(
            "ix_assignments_user_subject_type",
            "user_id",
            "subject_id",
            "assignment_type",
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
        nullable=False
    )

    subject_id = Column(
        Integer,
        ForeignKey(
            "subjects.id",
            ondelete="SET NULL"
        ),
        nullable=True
    )

    title = Column(
        String(180),
        nullable=False
    )

    question_text = Column(
        LONGTEXT,
        nullable=False
    )

    code_or_context = Column(
        LONGTEXT,
        nullable=True
    )

    code_language = Column(
        String(40),
        nullable=True
    )

    assignment_type = Column(
        String(32),
        default="conceptual",
        server_default="conceptual",
        nullable=False
    )

    answer_length = Column(
        String(20),
        default="medium",
        server_default="medium",
        nullable=False
    )

    solution_json = Column(
        LONGTEXT,
        nullable=False
    )

    ai_used = Column(
        Boolean,
        default=False,
        server_default="0",
        nullable=False
    )

    ai_status_note = Column(
        String(500),
        nullable=False
    )

    provider = Column(
        String(32),
        nullable=True
    )

    model = Column(
        String(100),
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

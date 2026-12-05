from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


SummaryMode = Literal["short", "detailed", "exam_focused"]
NotesMode = Literal["short", "detailed", "exam_focused"]
QuestionDifficulty = Literal["easy", "medium", "hard", "mixed"]
QuestionCategory = Literal[
    "very_short",
    "2_mark",
    "5_mark",
    "8_mark",
    "long_answer",
    "mcq",
    "conceptual",
    "numerical",
]


class AIStatusResponse(BaseModel):
    enabled: bool
    provider: str
    model: str
    configured: bool
    privacy_notice: str


# =====================================
# TASK 58: AI SUMMARY SCHEMAS
# =====================================


class SummaryGenerateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mode: SummaryMode = "short"
    consent_confirmed: bool = False


class SummaryConceptItem(BaseModel):
    term: str
    explanation: str


class SummaryAIContent(BaseModel):
    title: str
    overview: str
    main_topics: list[str]
    important_concepts: list[SummaryConceptItem]
    key_takeaways: list[str]
    cited_pages: list[int] = Field(default_factory=list)


# =====================================
# TASK 59: AI STUDY NOTES SCHEMAS
# =====================================


class NotesGenerateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mode: NotesMode = "detailed"
    consent_confirmed: bool = False


class NotesTopicSection(BaseModel):
    topic: str
    explanation: str
    step_by_step: list[str] = Field(default_factory=list)
    page_references: list[int] = Field(default_factory=list)


class NotesDefinitionItem(BaseModel):
    term: str
    definition: str


class NotesAIContent(BaseModel):
    title: str
    topic_explanations: list[NotesTopicSection]
    important_definitions: list[NotesDefinitionItem]
    key_concepts: list[str]
    formulas: list[str] = Field(default_factory=list)
    examples: list[str] = Field(default_factory=list)
    revision_points: list[str]
    exam_prep_notes: list[str]
    cited_pages: list[int] = Field(default_factory=list)


# =====================================
# TASK 60: IMPORTANT QUESTIONS SCHEMAS
# =====================================


class QuestionsGenerateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question_count: int = Field(default=6, ge=1, le=20)
    difficulty: QuestionDifficulty = "mixed"
    categories: list[QuestionCategory] = Field(
        default_factory=lambda: ["2_mark", "5_mark", "mcq", "conceptual"],
        min_length=1,
        max_length=8,
    )
    consent_confirmed: bool = False


class QuestionItem(BaseModel):
    category: QuestionCategory
    difficulty: Literal["easy", "medium", "hard"]
    question: str
    options: list[str] = Field(default_factory=list)
    suggested_answer: str
    explanation: str
    cited_pages: list[int] = Field(default_factory=list)


class QuestionsAIContent(BaseModel):
    practice_disclaimer: str
    questions: list[QuestionItem]


# =====================================
# PERSISTED AI OUTPUT RESPONSE
# =====================================


class DocumentAIOutputResponse(BaseModel):
    id: int
    document_id: int
    output_type: Literal["summary", "notes", "questions"]
    options: dict[str, Any]
    content: dict[str, Any]
    cited_pages: list[int]
    provider: str
    model: str
    version: int
    created_at: datetime
    updated_at: datetime


# =====================================
# TASK 61: CHAT WITH PDF SCHEMAS
# =====================================


class ChatSessionCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    title: str = Field(default="New Conversation", min_length=1, max_length=150)


class ChatMessageRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    session_id: int | None = Field(default=None, gt=0)
    message: str = Field(min_length=1, max_length=2000)
    consent_confirmed: bool = False


class ChatAIContent(BaseModel):
    answer: str
    found_in_document: bool
    cited_pages: list[int] = Field(default_factory=list)


class ChatSessionResponse(BaseModel):
    id: int
    document_id: int
    title: str
    provider: str
    model: str
    created_at: datetime
    updated_at: datetime


class ChatMessageResponse(BaseModel):
    id: int
    session_id: int
    role: Literal["user", "assistant"]
    content: str
    cited_pages: list[int]
    is_grounded: bool
    created_at: datetime


class ChatSessionDetailResponse(BaseModel):
    session: ChatSessionResponse
    messages: list[ChatMessageResponse]


class ChatSendResponse(BaseModel):
    session: ChatSessionResponse
    user_message: ChatMessageResponse
    assistant_message: ChatMessageResponse

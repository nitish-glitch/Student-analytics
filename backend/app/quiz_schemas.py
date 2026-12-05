from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


QuizSourceType = Literal["subject", "pdf", "manual"]
QuizQuestionType = Literal["mcq", "true_false", "mixed"]
QuizItemType = Literal["mcq", "true_false"]
QuizDifficulty = Literal["easy", "medium", "hard"]


class QuizGenerateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    source_type: Literal["subject", "pdf"] = "subject"
    subject_id: int | None = Field(default=None, gt=0)
    document_id: int | None = Field(default=None, gt=0)
    title: str | None = Field(default=None, max_length=180)
    question_type: QuizQuestionType = "mixed"
    difficulty: QuizDifficulty = "medium"
    question_count: int = Field(default=5, ge=1, le=20)
    time_limit_minutes: int | None = Field(default=None, ge=1, le=180)
    consent_confirmed: bool = False


class ManualQuizQuestionInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    question_type: QuizItemType
    question_text: str = Field(min_length=5, max_length=1500)
    options: list[str] = Field(min_length=2, max_length=6)
    correct_answer: str = Field(min_length=1, max_length=500)
    explanation: str = Field(min_length=2, max_length=1500)
    topic_tag: str | None = Field(default=None, max_length=100)


class ManualQuizCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    subject_id: int | None = Field(default=None, gt=0)
    title: str = Field(min_length=2, max_length=180)
    difficulty: QuizDifficulty = "medium"
    time_limit_minutes: int | None = Field(default=None, ge=1, le=180)
    questions: list[ManualQuizQuestionInput] = Field(min_length=1, max_length=20)


class AIQuizItemSchema(BaseModel):
    question_type: QuizItemType
    question_text: str
    options: list[str]
    correct_answer: str
    explanation: str
    topic_tag: str


class AIQuizOutputSchema(BaseModel):
    questions: list[AIQuizItemSchema]


class QuizQuestionPublicResponse(BaseModel):
    """Public quiz question payload — NEVER includes correct_answer or explanation."""

    id: int
    question_order: int
    question_type: QuizItemType
    question_text: str
    options: list[str]
    topic_tag: str | None = None


class QuizSummaryResponse(BaseModel):
    id: int
    subject_id: int | None = None
    document_id: int | None = None
    title: str
    source_type: QuizSourceType
    question_type: QuizQuestionType
    difficulty: QuizDifficulty
    question_count: int
    time_limit_minutes: int | None = None
    ai_used: bool
    ai_status_note: str
    provider: str | None = None
    model: str | None = None
    created_at: datetime


class QuizTakeResponse(BaseModel):
    quiz: QuizSummaryResponse
    questions: list[QuizQuestionPublicResponse]


class QuizAnswerSubmitItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question_id: int = Field(gt=0)
    selected_answer: str | None = Field(default=None, max_length=500)


class QuizSubmitRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    answers: list[QuizAnswerSubmitItem]
    time_taken_seconds: int | None = Field(default=None, ge=0, le=86400)


class QuizReviewItemResponse(BaseModel):
    question_id: int
    question_order: int
    question_type: QuizItemType
    question_text: str
    options: list[str]
    selected_answer: str | None = None
    correct_answer: str
    is_correct: bool
    explanation: str
    topic_tag: str | None = None


class QuizAttemptSummaryResponse(BaseModel):
    id: int
    quiz_id: int
    quiz_title: str
    subject_id: int | None = None
    total_questions: int
    correct_count: int
    score_percent: float
    time_taken_seconds: int | None = None
    submitted_at: datetime


class QuizAttemptDetailResponse(BaseModel):
    attempt: QuizAttemptSummaryResponse
    reviews: list[QuizReviewItemResponse]


class SubjectQuizPerformanceItem(BaseModel):
    subject_id: int | None = None
    subject_name: str
    attempts_count: int
    average_score: float
    best_score: float


class QuizHistoryResponse(BaseModel):
    attempts: list[QuizAttemptSummaryResponse]
    subject_performance: list[SubjectQuizPerformanceItem]

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


ExtractionStatus = Literal[
    "pending",
    "processing",
    "completed",
    "no_text",
    "failed",
]


class PYQPaperResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    subject_id: int
    exam_title: str
    exam_year: int
    semester_label: str
    total_marks: int | None = None
    original_filename: str
    file_size: int = Field(gt=0)
    page_count: int | None = Field(default=None, ge=0)
    extraction_status: ExtractionStatus
    extraction_error: str | None = None
    created_at: datetime
    updated_at: datetime


class PYQPaperTextResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    subject_id: int
    exam_title: str
    exam_year: int
    semester_label: str
    original_filename: str
    page_count: int | None = Field(default=None, ge=0)
    extraction_status: ExtractionStatus
    extracted_text: str | None = None
    extraction_error: str | None = None


class PYQAnalyzeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    subject_id: int = Field(gt=0)
    paper_ids: list[int] = Field(min_length=1, max_length=25)
    analysis_title: str | None = Field(default=None, max_length=200)
    include_ai_recommendations: bool = False
    consent_confirmed: bool = False


class PYQAIRecommendationSchema(BaseModel):
    study_priorities: list[str]
    preparation_tips: list[str]
    important_disclaimer: str


class PYQAnalysisResponse(BaseModel):
    id: int
    subject_id: int
    analysis_title: str
    source_paper_ids: list[int]
    source_papers: list[dict[str, Any]]
    analysis_mode: str
    extracted_questions: list[dict[str, Any]]
    repeated_questions: list[dict[str, Any]]
    similar_questions: list[dict[str, Any]]
    topic_frequency: list[dict[str, Any]]
    unit_distribution: list[dict[str, Any]]
    marks_distribution: list[dict[str, Any]]
    historical_patterns: list[str]
    ai_recommendations: list[str]
    ai_disclaimer: str | None = None
    ai_status_note: str
    ai_used: bool
    provider: str | None = None
    model: str | None = None
    created_at: datetime
    updated_at: datetime

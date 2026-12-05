from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


AssignmentType = Literal["conceptual", "programming", "math", "general"]
AnswerLength = Literal["short", "medium", "detailed"]


class AssignmentSolveRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    subject_id: int | None = Field(default=None, gt=0)
    title: str | None = Field(default=None, max_length=180)
    question_text: str = Field(min_length=5, max_length=8000)
    code_or_context: str | None = Field(default=None, max_length=12000)
    code_language: str | None = Field(default=None, max_length=40)
    assignment_type: AssignmentType = "conceptual"
    answer_length: AnswerLength = "medium"
    consent_confirmed: bool = False


class AssignmentReprocessRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    consent_confirmed: bool = False


class AssignmentSolutionContent(BaseModel):
    concept_overview: str
    step_by_step_approach: list[str]
    worked_example_or_code: str
    important_formulas_or_syntax: list[str] = Field(default_factory=list)
    common_mistakes: list[str] = Field(default_factory=list)
    self_check_questions: list[str] = Field(default_factory=list)
    final_structured_answer: str


class AssignmentResponse(BaseModel):
    id: int
    subject_id: int | None = None
    title: str
    question_text: str
    code_or_context: str | None = None
    code_language: str | None = None
    assignment_type: AssignmentType
    answer_length: AnswerLength
    solution: AssignmentSolutionContent
    ai_used: bool
    ai_status_note: str
    provider: str | None = None
    model: str | None = None
    created_at: datetime
    updated_at: datetime

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


RoadmapStageKey = Literal["foundation", "intermediate", "advanced", "projects"]
MilestoneType = Literal["skill", "coursework", "project", "interview"]


class CareerRoleTemplateSummary(BaseModel):
    role_key: str
    target_role: str
    category: str
    description: str
    recommended_skills: list[str]
    core_topics: list[str]
    project_ideas: list[str]


class CareerGenerateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    target_role: str = Field(min_length=2, max_length=120)
    career_goal: str = Field(min_length=3, max_length=300)
    interests: list[str] = Field(default_factory=list, max_length=15)
    existing_skills: list[str] = Field(default_factory=list, max_length=30)
    consent_confirmed: bool = False


class AICareerMilestoneItem(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=5, max_length=1000)
    milestone_type: MilestoneType = "skill"


class AICareerStageSchema(BaseModel):
    stage: RoadmapStageKey
    title: str = Field(min_length=2, max_length=120)
    overview: str = Field(min_length=5, max_length=1000)
    skills: list[str] = Field(default_factory=list)
    milestones: list[AICareerMilestoneItem] = Field(default_factory=list)


class AICareerRoadmapOutput(BaseModel):
    skill_gaps: list[str]
    roadmap_summary: str
    stages: list[AICareerStageSchema]


class CareerRoadmapStage(BaseModel):
    stage: RoadmapStageKey
    title: str
    overview: str
    skills: list[str]


class RoadmapMilestoneResponse(BaseModel):
    id: int
    roadmap_id: int
    stage: str
    title: str
    description: str
    milestone_type: str
    is_completed: bool
    completed_at: datetime | None = None
    milestone_order: int


class MilestoneToggleRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    is_completed: bool


class CareerRoadmapSummaryResponse(BaseModel):
    id: int
    target_role: str
    career_goal: str
    skill_gaps_count: int
    completed_milestones: int
    total_milestones: int
    completion_percentage: float
    ai_used: bool
    ai_status_note: str
    created_at: datetime
    updated_at: datetime


class CareerRoadmapDetailResponse(BaseModel):
    id: int
    user_id: int
    target_role: str
    career_goal: str
    interests: list[str]
    existing_skills: list[str]
    skill_gaps: list[str]
    roadmap_summary: str
    stages: list[CareerRoadmapStage]
    milestones: list[RoadmapMilestoneResponse]
    completed_milestones: int
    total_milestones: int
    completion_percentage: float
    ai_used: bool
    ai_status_note: str
    provider: str | None = None
    model: str | None = None
    created_at: datetime
    updated_at: datetime

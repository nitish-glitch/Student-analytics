from datetime import date, datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models import (
    Assignment,
    CareerRoadmap,
    Document,
    DocumentAIOutput,
    PreviousYearPaper,
    Quiz,
    QuizAttempt,
    QuizAttemptAnswer,
    QuizQuestion,
    RoadmapMilestone,
    Subject,
    User,
)


router = APIRouter(
    prefix="/analytics",
    tags=["Performance Analytics"],
)


class KPIOverview(BaseModel):
    subjects_count: int
    documents_count: int
    extracted_documents_count: int
    ai_outputs_count: int
    pyq_papers_count: int
    assignments_count: int
    quizzes_count: int
    quizzes_taken_count: int
    average_quiz_score: float | None = None
    study_streak_days: int
    career_roadmaps_count: int
    completed_milestones: int
    total_milestones: int
    career_completion_percentage: float


class TrendPoint(BaseModel):
    label: str
    value: int
    activity_count: int


class StudyRangeData(BaseModel):
    overall_percent: float
    points: list[TrendPoint]


class SubjectBreakdownItem(BaseModel):
    subject_id: int
    subject_name: str
    subject_code: str
    documents_count: int
    assignments_count: int
    quizzes_count: int
    attempts_count: int
    average_score: float | None = None
    last_activity_at: datetime | None = None


class TopicAccuracyItem(BaseModel):
    topic_tag: str
    total_answered: int
    correct_count: int
    accuracy_percentage: float
    status: Literal["strong", "developing", "needs_review"]


class RecentActivityItem(BaseModel):
    activity_type: Literal["document", "quiz_attempt", "assignment", "roadmap"]
    title: str
    detail: str
    timestamp: datetime


class AnalyticsInsightItem(BaseModel):
    id: str
    text: str


class AnalyticsDashboardResponse(BaseModel):
    kpi: KPIOverview
    progress_by_range: dict[str, StudyRangeData]
    insights: list[AnalyticsInsightItem]
    subject_breakdown: list[SubjectBreakdownItem]
    strong_topics: list[TopicAccuracyItem]
    weak_topics: list[TopicAccuracyItem]
    recent_activities: list[RecentActivityItem]


def _normalize_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _compute_study_streak(activity_dates: set[date], today: date) -> int:
    if not activity_dates:
        return 0

    if today in activity_dates:
        cursor = today
    elif (today - timedelta(days=1)) in activity_dates:
        cursor = today - timedelta(days=1)
    else:
        return 0

    streak = 0
    while cursor in activity_dates:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def _build_week_points(week_start: date, counts_by_date: dict[date, int]) -> list[TrendPoint]:
    day_labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    raw_counts = [counts_by_date.get(week_start + timedelta(days=i), 0) for i in range(7)]
    max_count = max(raw_counts) if raw_counts else 0
    points: list[TrendPoint] = []
    for idx, label in enumerate(day_labels):
        cnt = raw_counts[idx]
        scaled = min(100, round((cnt / max(max_count, 1)) * 100)) if cnt > 0 else 0
        points.append(TrendPoint(label=label, value=scaled, activity_count=cnt))
    return points


def _build_month_points(month_start: date, counts_by_date: dict[date, int]) -> list[TrendPoint]:
    bucket_counts = [0, 0, 0, 0]
    for d, cnt in counts_by_date.items():
        if d.year == month_start.year and d.month == month_start.month:
            bucket_idx = min(3, (d.day - 1) // 7)
            bucket_counts[bucket_idx] += cnt

    max_count = max(bucket_counts) if bucket_counts else 0
    labels = ["W1", "W2", "W3", "W4"]
    return [
        TrendPoint(
            label=labels[i],
            value=min(100, round((bucket_counts[i] / max(max_count, 1)) * 100))
            if bucket_counts[i] > 0
            else 0,
            activity_count=bucket_counts[i],
        )
        for i in range(4)
    ]


def _collect_analytics_data(user_id: int, db: Session) -> AnalyticsDashboardResponse:
    subjects = (
        db.query(Subject)
        .filter(Subject.user_id == user_id)
        .order_by(Subject.name.asc(), Subject.id.asc())
        .all()
    )
    subject_ids = [sub.id for sub in subjects]
    documents = (
        db.query(Document)
        .filter(Document.subject_id.in_(subject_ids))
        .order_by(Document.created_at.desc())
        .all()
        if subject_ids
        else []
    )
    ai_outputs = (
        db.query(DocumentAIOutput)
        .filter(DocumentAIOutput.user_id == user_id)
        .all()
    )
    pyq_papers = (
        db.query(PreviousYearPaper)
        .filter(PreviousYearPaper.user_id == user_id)
        .all()
    )
    assignments = (
        db.query(Assignment)
        .filter(Assignment.user_id == user_id)
        .order_by(Assignment.created_at.desc())
        .all()
    )
    quizzes = (
        db.query(Quiz)
        .filter(Quiz.user_id == user_id)
        .all()
    )
    attempts = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == user_id)
        .order_by(QuizAttempt.submitted_at.desc())
        .all()
    )
    roadmaps = (
        db.query(CareerRoadmap)
        .filter(CareerRoadmap.user_id == user_id)
        .order_by(CareerRoadmap.created_at.desc())
        .all()
    )

    roadmap_ids = [rm.id for rm in roadmaps]
    milestones = (
        db.query(RoadmapMilestone)
        .filter(RoadmapMilestone.roadmap_id.in_(roadmap_ids))
        .all()
        if roadmap_ids
        else []
    )
    completed_milestones = sum(1 for ms in milestones if ms.is_completed)
    total_milestones = len(milestones)
    career_completion_pct = (
        round((completed_milestones / total_milestones) * 100.0, 1)
        if total_milestones > 0
        else 0.0
    )

    extracted_documents_count = sum(1 for doc in documents if doc.extraction_status == "completed")
    avg_quiz_score = (
        round(sum(a.score_percent for a in attempts) / len(attempts), 1)
        if attempts
        else None
    )

    # Real activity timestamps across modules
    counts_by_date: dict[date, int] = {}

    def record_dt(dt: datetime | None) -> None:
        norm = _normalize_utc(dt)
        if norm is not None:
            d = norm.date()
            counts_by_date[d] = counts_by_date.get(d, 0) + 1

    for doc in documents:
        record_dt(doc.created_at)
    for out in ai_outputs:
        record_dt(out.created_at)
    for paper in pyq_papers:
        record_dt(paper.created_at)
    for assign in assignments:
        record_dt(assign.created_at)
    for att in attempts:
        record_dt(att.submitted_at)
    for ms in milestones:
        if ms.is_completed:
            record_dt(ms.completed_at)

    today_utc = datetime.now(timezone.utc).date()
    streak_days = _compute_study_streak(set(counts_by_date.keys()), today_utc)

    kpi = KPIOverview(
        subjects_count=len(subjects),
        documents_count=len(documents),
        extracted_documents_count=extracted_documents_count,
        ai_outputs_count=len(ai_outputs),
        pyq_papers_count=len(pyq_papers),
        assignments_count=len(assignments),
        quizzes_count=len(quizzes),
        quizzes_taken_count=len(attempts),
        average_quiz_score=avg_quiz_score,
        study_streak_days=streak_days,
        career_roadmaps_count=len(roadmaps),
        completed_milestones=completed_milestones,
        total_milestones=total_milestones,
        career_completion_percentage=career_completion_pct,
    )

    # Study progress time windows (based strictly on real activity & real quiz/milestone progress)
    this_week_start = today_utc - timedelta(days=today_utc.weekday())
    last_week_start = this_week_start - timedelta(days=7)
    this_month_start = today_utc.replace(day=1)

    this_week_points = _build_week_points(this_week_start, counts_by_date)
    last_week_points = _build_week_points(last_week_start, counts_by_date)
    this_month_points = _build_month_points(this_month_start, counts_by_date)

    def window_percent(points: list[TrendPoint]) -> float:
        active_days = sum(1 for pt in points if pt.activity_count > 0)
        if active_days == 0:
            return 0.0
        if avg_quiz_score is not None:
            return round(avg_quiz_score, 1)
        return round((active_days / len(points)) * 100.0, 1)

    progress_by_range = {
        "This Week": StudyRangeData(
            overall_percent=window_percent(this_week_points),
            points=this_week_points,
        ),
        "Last Week": StudyRangeData(
            overall_percent=window_percent(last_week_points),
            points=last_week_points,
        ),
        "This Month": StudyRangeData(
            overall_percent=window_percent(this_month_points),
            points=this_month_points,
        ),
    }

    # Subject-wise breakdown
    docs_by_subject: dict[int, int] = {}
    last_dt_by_subject: dict[int, datetime] = {}

    def bump_last_dt(subject_id: int | None, dt: datetime | None) -> None:
        if subject_id is None:
            return
        norm = _normalize_utc(dt)
        if norm is None:
            return
        prev = last_dt_by_subject.get(subject_id)
        if prev is None or norm > prev:
            last_dt_by_subject[subject_id] = norm

    for doc in documents:
        docs_by_subject[doc.subject_id] = docs_by_subject.get(doc.subject_id, 0) + 1
        bump_last_dt(doc.subject_id, doc.created_at)

    assignments_by_subject: dict[int, int] = {}
    for assign in assignments:
        if assign.subject_id is not None:
            assignments_by_subject[assign.subject_id] = (
                assignments_by_subject.get(assign.subject_id, 0) + 1
            )
            bump_last_dt(assign.subject_id, assign.created_at)

    quiz_subject_map = {q.id: q.subject_id for q in quizzes}
    quizzes_by_subject: dict[int, int] = {}
    for q in quizzes:
        if q.subject_id is not None:
            quizzes_by_subject[q.subject_id] = quizzes_by_subject.get(q.subject_id, 0) + 1
            bump_last_dt(q.subject_id, q.created_at)

    scores_by_subject: dict[int, list[float]] = {}
    for att in attempts:
        sid = quiz_subject_map.get(att.quiz_id)
        if sid is not None:
            scores_by_subject.setdefault(sid, []).append(att.score_percent)
            bump_last_dt(sid, att.submitted_at)

    subject_breakdown: list[SubjectBreakdownItem] = []
    for sub in subjects:
        scores = scores_by_subject.get(sub.id, [])
        subject_breakdown.append(
            SubjectBreakdownItem(
                subject_id=sub.id,
                subject_name=sub.name,
                subject_code=sub.code,
                documents_count=docs_by_subject.get(sub.id, 0),
                assignments_count=assignments_by_subject.get(sub.id, 0),
                quizzes_count=quizzes_by_subject.get(sub.id, 0),
                attempts_count=len(scores),
                average_score=round(sum(scores) / len(scores), 1) if scores else None,
                last_activity_at=last_dt_by_subject.get(sub.id),
            )
        )

    # Topic-wise accuracy from real QuizAttemptAnswer rows
    attempt_ids = [att.id for att in attempts]
    topic_totals: dict[str, list[int]] = {}
    if attempt_ids:
        answer_rows = (
            db.query(QuizAttemptAnswer, QuizQuestion)
            .join(QuizQuestion, QuizAttemptAnswer.question_id == QuizQuestion.id)
            .filter(QuizAttemptAnswer.attempt_id.in_(attempt_ids))
            .all()
        )
        for ans, question in answer_rows:
            tag = (question.topic_tag or "General").strip() or "General"
            total_c, right_c = topic_totals.get(tag, [0, 0])
            topic_totals[tag] = [total_c + 1, right_c + (1 if ans.is_correct else 0)]

    strong_topics: list[TopicAccuracyItem] = []
    weak_topics: list[TopicAccuracyItem] = []
    for tag, (total_c, right_c) in sorted(topic_totals.items()):
        acc = round((right_c / total_c) * 100.0, 1) if total_c > 0 else 0.0
        if acc >= 70.0:
            strong_topics.append(
                TopicAccuracyItem(
                    topic_tag=tag,
                    total_answered=total_c,
                    correct_count=right_c,
                    accuracy_percentage=acc,
                    status="strong",
                )
            )
        else:
            weak_topics.append(
                TopicAccuracyItem(
                    topic_tag=tag,
                    total_answered=total_c,
                    correct_count=right_c,
                    accuracy_percentage=acc,
                    status="needs_review" if acc < 50.0 else "developing",
                )
            )

    strong_topics.sort(key=lambda item: (-item.accuracy_percentage, -item.total_answered))
    weak_topics.sort(key=lambda item: (item.accuracy_percentage, -item.total_answered))

    # Recent real activities
    recent: list[RecentActivityItem] = []
    for doc in documents[:5]:
        ts = _normalize_utc(doc.created_at)
        if ts:
            recent.append(
                RecentActivityItem(
                    activity_type="document",
                    title=f"Uploaded PDF: {doc.original_filename}",
                    detail=f"Extraction status: {doc.extraction_status}",
                    timestamp=ts,
                )
            )
    quiz_title_map = {q.id: q.title for q in quizzes}
    for att in attempts[:5]:
        ts = _normalize_utc(att.submitted_at)
        if ts:
            recent.append(
                RecentActivityItem(
                    activity_type="quiz_attempt",
                    title=f"Completed Quiz: {quiz_title_map.get(att.quiz_id, f'Quiz #{att.quiz_id}')}",
                    detail=f"Score: {att.score_percent}% ({att.correct_count}/{att.total_questions})",
                    timestamp=ts,
                )
            )
    for assign in assignments[:5]:
        ts = _normalize_utc(assign.created_at)
        if ts:
            recent.append(
                RecentActivityItem(
                    activity_type="assignment",
                    title=f"Assignment Helper: {assign.title}",
                    detail=f"Type: {assign.assignment_type} · Status: {assign.status}",
                    timestamp=ts,
                )
            )
    for rm in roadmaps[:3]:
        ts = _normalize_utc(rm.updated_at or rm.created_at)
        if ts:
            recent.append(
                RecentActivityItem(
                    activity_type="roadmap",
                    title=f"Career Roadmap: {rm.target_role}",
                    detail=rm.career_goal,
                    timestamp=ts,
                )
            )
    recent.sort(key=lambda item: item.timestamp, reverse=True)
    recent_activities = recent[:8]

    # Honest data-grounded insights
    insights: list[AnalyticsInsightItem] = []
    if len(subjects) == 0 and len(documents) == 0 and len(attempts) == 0:
        insights.append(
            AnalyticsInsightItem(
                id="insight-start",
                text="Add your first subject, upload study PDFs, or take a quiz to build real analytics.",
            )
        )
    else:
        if len(documents) > 0:
            insights.append(
                AnalyticsInsightItem(
                    id="insight-docs",
                    text=f"You have {extracted_documents_count} of {len(documents)} study PDFs ready with extracted text.",
                )
            )
        if weak_topics:
            worst = weak_topics[0]
            insights.append(
                AnalyticsInsightItem(
                    id="insight-weak",
                    text=f"Priority revision topic: '{worst.topic_tag}' currently at {worst.accuracy_percentage}% accuracy ({worst.correct_count}/{worst.total_answered}).",
                )
            )
        elif strong_topics:
            best = strong_topics[0]
            insights.append(
                AnalyticsInsightItem(
                    id="insight-strong",
                    text=f"Strongest quiz topic: '{best.topic_tag}' at {best.accuracy_percentage}% accuracy across {best.total_answered} questions.",
                )
            )
        if total_milestones > 0:
            insights.append(
                AnalyticsInsightItem(
                    id="insight-career",
                    text=f"Career roadmap progress: {completed_milestones} of {total_milestones} milestones completed ({career_completion_pct}%).",
                )
            )
        if not insights:
            insights.append(
                AnalyticsInsightItem(
                    id="insight-next",
                    text="Try generating a topic quiz or uploading a PYQ paper to unlock deeper score and topic trends.",
                )
            )

    return AnalyticsDashboardResponse(
        kpi=kpi,
        progress_by_range=progress_by_range,
        insights=insights[:4],
        subject_breakdown=subject_breakdown,
        strong_topics=strong_topics,
        weak_topics=weak_topics,
        recent_activities=recent_activities,
    )


@router.get("/summary", response_model=KPIOverview)
def get_analytics_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return _collect_analytics_data(current_user.id, db).kpi


@router.get("/dashboard", response_model=AnalyticsDashboardResponse)
def get_analytics_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return _collect_analytics_data(current_user.id, db)

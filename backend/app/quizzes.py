import json
import logging
import re

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.ai_chunking import (
    DocumentContextError,
    build_untrusted_document_prompt,
    chunk_document_pages,
    ensure_document_ready_for_ai,
    select_balanced_chunks,
)
from app.ai_service import AIGenerationRequest, AIServiceError, CentralAIService
from app.database import get_db
from app.dependencies import get_current_user
from app.document_ai import get_ai_service
from app.documents import get_owned_document, get_owned_subject
from app.models import Quiz, QuizAttempt, QuizAttemptAnswer, QuizQuestion, Subject, User
from app.quiz_schemas import (
    AIQuizOutputSchema,
    ManualQuizCreateRequest,
    QuizAttemptDetailResponse,
    QuizAttemptSummaryResponse,
    QuizGenerateRequest,
    QuizHistoryResponse,
    QuizQuestionPublicResponse,
    QuizReviewItemResponse,
    QuizSubmitRequest,
    QuizSummaryResponse,
    QuizTakeResponse,
    SubjectQuizPerformanceItem,
)


logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/quizzes",
    tags=["AI Quiz Generator"],
)


BUILTIN_PRACTICE_BANK = [
    {
        "question_type": "mcq",
        "question_text": "Which data structure follows Last-In, First-Out (LIFO) ordering?",
        "options": ["Queue", "Stack", "Linked List", "Hash Table"],
        "correct_answer": "Stack",
        "explanation": "A Stack pushes and pops elements from the top, following LIFO.",
        "topic_tag": "Data Structures",
    },
    {
        "question_type": "true_false",
        "question_text": "In relational databases, a foreign key enforces referential integrity between tables.",
        "options": ["True", "False"],
        "correct_answer": "True",
        "explanation": "Foreign keys ensure child records reference valid parent rows.",
        "topic_tag": "Databases",
    },
    {
        "question_type": "mcq",
        "question_text": "What is the worst-case time complexity of binary search on a sorted array of size n?",
        "options": ["O(1)", "O(log n)", "O(n)", "O(n log n)"],
        "correct_answer": "O(log n)",
        "explanation": "Binary search halves the remaining search interval on every comparison.",
        "topic_tag": "Algorithms",
    },
    {
        "question_type": "true_false",
        "question_text": "Round Robin CPU scheduling is a non-preemptive scheduling algorithm.",
        "options": ["True", "False"],
        "correct_answer": "False",
        "explanation": "Round Robin preempts running processes once their time quantum expires.",
        "topic_tag": "Operating Systems",
    },
    {
        "question_type": "mcq",
        "question_text": "Which HTTP status code indicates that an authenticated user lacks permission for an action?",
        "options": ["400 Bad Request", "401 Unauthorized", "403 Forbidden", "404 Not Found"],
        "correct_answer": "403 Forbidden",
        "explanation": "401 means authentication is missing/invalid; 403 means permission is denied.",
        "topic_tag": "Web Security",
    },
]


def _build_non_ai_questions_from_text(
    extracted_text: str,
    question_type: str,
    count: int,
    subject_name: str,
) -> list[dict]:
    """Deterministically build non-AI practice questions from PDF sentences or bank."""
    cleaned_lines = [
        re.sub(r"^\[Page\s+\d+\]\s*", "", line).strip()
        for line in extracted_text.splitlines()
    ]
    sentences = [
        s.strip()
        for line in cleaned_lines
        for s in re.split(r"(?<=[.!?])\s+", line)
        if 28 <= len(s.strip()) <= 200 and not s.strip().lower().startswith("page ")
    ]

    questions: list[dict] = []
    for idx, sentence in enumerate(sentences[:count]):
        words = [w for w in re.findall(r"[A-Za-z]{5,}", sentence)]
        use_tf = question_type == "true_false" or (question_type == "mixed" and idx % 2 == 1)
        if use_tf or not words:
            questions.append(
                {
                    "question_type": "true_false",
                    "question_text": f"According to your study material: \"{sentence}\"",
                    "options": ["True", "False"],
                    "correct_answer": "True",
                    "explanation": "This statement appears directly in your extracted PDF material.",
                    "topic_tag": subject_name[:80],
                }
            )
        else:
            target = max(words, key=len)
            blanked = re.sub(rf"\b{re.escape(target)}\b", "______", sentence, count=1)
            distractors = ["Protocol", "Abstraction", "Iteration", "Constraint"]
            options = [target] + [d for d in distractors if d.lower() != target.lower()][:3]
            questions.append(
                {
                    "question_type": "mcq",
                    "question_text": f"Complete the key term from your PDF: \"{blanked}\"",
                    "options": options,
                    "correct_answer": target,
                    "explanation": f"The original statement in your material uses '{target}'.",
                    "topic_tag": subject_name[:80],
                }
            )

    while len(questions) < count:
        template = BUILTIN_PRACTICE_BANK[len(questions) % len(BUILTIN_PRACTICE_BANK)]
        if question_type in ("mcq", "true_false") and template["question_type"] != question_type:
            matching = [q for q in BUILTIN_PRACTICE_BANK if q["question_type"] == question_type]
            if matching:
                template = matching[len(questions) % len(matching)]
        questions.append(
            {
                **template,
                "topic_tag": subject_name[:80] if subject_name else template["topic_tag"],
            }
        )

    return questions[:count]


def _normalize_validated_questions(raw_questions: list[dict], expected_type: str) -> list[dict]:
    normalized = []
    for item in raw_questions:
        q_type = item["question_type"]
        options = [str(o).strip() for o in item["options"] if str(o).strip()]
        correct = str(item["correct_answer"]).strip()

        if q_type == "true_false":
            options = ["True", "False"]
            if correct.lower() not in {"true", "false"}:
                correct = "True"
            else:
                correct = "True" if correct.lower() == "true" else "False"
        else:
            if len(options) < 2:
                raise HTTPException(
                    status_code=400,
                    detail="Multiple-choice questions must have at least 2 options.",
                )
            if correct not in options:
                raise HTTPException(
                    status_code=400,
                    detail=f"Correct answer '{correct}' must match one of the provided options.",
                )

        normalized.append(
            {
                "question_type": q_type,
                "question_text": str(item["question_text"]).strip(),
                "options": options,
                "correct_answer": correct,
                "explanation": str(item["explanation"]).strip(),
                "topic_tag": str(item.get("topic_tag") or "General").strip()[:100],
            }
        )
    return normalized


def _serialize_quiz_summary(quiz: Quiz) -> QuizSummaryResponse:
    return QuizSummaryResponse(
        id=quiz.id,
        subject_id=quiz.subject_id,
        document_id=quiz.document_id,
        title=quiz.title,
        source_type=quiz.source_type,
        question_type=quiz.question_type,
        difficulty=quiz.difficulty,
        question_count=quiz.question_count,
        time_limit_minutes=quiz.time_limit_minutes,
        ai_used=bool(quiz.ai_used),
        ai_status_note=quiz.ai_status_note,
        provider=quiz.provider,
        model=quiz.model,
        created_at=quiz.created_at,
    )


def _get_owned_quiz(quiz_id: int, user_id: int, db: Session) -> Quiz:
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id, Quiz.user_id == user_id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")
    return quiz


@router.post(
    "/generate",
    response_model=QuizTakeResponse,
    status_code=status.HTTP_201_CREATED,
)
def generate_quiz(
    payload: QuizGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    ai_service: CentralAIService = Depends(get_ai_service),
):
    subject = None
    document = None
    ready_text = ""

    if payload.source_type == "pdf":
        if payload.document_id is None:
            raise HTTPException(status_code=400, detail="document_id is required for PDF quizzes.")
        document = get_owned_document(payload.document_id, current_user.id, db, include_text=True)
        try:
            ready_text = ensure_document_ready_for_ai(
                document.extraction_status,
                document.extracted_text,
            )
        except DocumentContextError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        subject = get_owned_subject(document.subject_id, current_user.id, db)
    else:
        if payload.subject_id is None:
            raise HTTPException(status_code=400, detail="subject_id is required for subject quizzes.")
        subject = get_owned_subject(payload.subject_id, current_user.id, db)

    subject_name = subject.name if subject else "General Study"
    quiz_title = (
        payload.title
        or (
            f"{document.original_filename} Quiz"
            if document
            else f"{subject.code} {payload.difficulty.capitalize()} Quiz"
        )
    )[:180]

    ai_used = False
    provider: str | None = None
    model: str | None = None

    if not ai_service.settings.ai_enabled:
        raw_items = _build_non_ai_questions_from_text(
            extracted_text=ready_text,
            question_type=payload.question_type,
            count=payload.question_count,
            subject_name=subject_name,
        )
        ai_status_note = (
            "Non-AI Practice Quiz (AI_ENABLED=false): Generated from extracted PDF text / "
            "built-in practice bank."
        )
    else:
        if not payload.consent_confirmed:
            raise HTTPException(
                status_code=400,
                detail="Please confirm external AI processing consent before generating a quiz.",
            )

        if document is not None:
            chunks = chunk_document_pages(ready_text, max_page_count=document.page_count)
            selected, _ = select_balanced_chunks(chunks, max_total_chars=24000, max_chunks=6)
            prompt = build_untrusted_document_prompt(
                task_instruction=(
                    f"Create {payload.question_count} {payload.difficulty} quiz questions "
                    f"(question_type: {payload.question_type}) grounded in these excerpts. "
                    "For 'mcq', provide 4 options and ensure correct_answer matches one option verbatim. "
                    "For 'true_false', set options to ['True', 'False'] and correct_answer to 'True' or 'False'."
                ),
                chunks=selected,
            )
        else:
            prompt = (
                f"Create {payload.question_count} {payload.difficulty} educational quiz questions "
                f"for subject '{subject.name} ({subject.code})'. "
                f"Description: {subject.description or 'College course'}. "
                f"question_type={payload.question_type}."
            )

        try:
            ai_res = ai_service.generate(
                user_id=current_user.id,
                request=AIGenerationRequest(
                    system_instruction=(
                        "You are EduAI Quiz Generator. Produce accurate educational questions, "
                        "valid options, exact correct answers, and clear explanations."
                    ),
                    prompt=prompt,
                    response_schema=AIQuizOutputSchema,
                    temperature=0.3,
                ),
            )
            structured: AIQuizOutputSchema = ai_res.structured_data  # type: ignore[assignment]
            raw_items = [q.model_dump() for q in structured.questions[: payload.question_count]]
            ai_used = True
            provider = ai_res.provider
            model = ai_res.model
            ai_status_note = f"AI-generated quiz using {provider} ({model})."
        except AIServiceError as exc:
            raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    validated_items = _normalize_validated_questions(raw_items, payload.question_type)
    if not validated_items:
        raise HTTPException(status_code=502, detail="No valid quiz questions were produced.")

    quiz = Quiz(
        user_id=current_user.id,
        subject_id=subject.id if subject else None,
        document_id=document.id if document else None,
        title=quiz_title,
        source_type=payload.source_type,
        question_type=payload.question_type,
        difficulty=payload.difficulty,
        question_count=len(validated_items),
        time_limit_minutes=payload.time_limit_minutes,
        ai_used=ai_used,
        ai_status_note=ai_status_note,
        provider=provider,
        model=model,
    )

    try:
        db.add(quiz)
        db.flush()
        question_rows: list[QuizQuestion] = []
        for idx, item in enumerate(validated_items, start=1):
            q_row = QuizQuestion(
                quiz_id=quiz.id,
                question_order=idx,
                question_type=item["question_type"],
                question_text=item["question_text"],
                options_json=json.dumps(item["options"]),
                correct_answer=item["correct_answer"],
                explanation=item["explanation"],
                topic_tag=item["topic_tag"],
            )
            db.add(q_row)
            question_rows.append(q_row)
        db.commit()
        db.refresh(quiz)
        for q_row in question_rows:
            db.refresh(q_row)
    except SQLAlchemyError as exc:
        db.rollback()
        logger.exception("Failed to save quiz")
        raise HTTPException(status_code=500, detail="Unable to save quiz") from exc

    return QuizTakeResponse(
        quiz=_serialize_quiz_summary(quiz),
        questions=[
            QuizQuestionPublicResponse(
                id=q.id,
                question_order=q.question_order,
                question_type=q.question_type,
                question_text=q.question_text,
                options=json.loads(q.options_json),
                topic_tag=q.topic_tag,
            )
            for q in question_rows
        ],
    )


@router.post(
    "/manual",
    response_model=QuizTakeResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_manual_quiz(
    payload: ManualQuizCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.subject_id is not None:
        get_owned_subject(payload.subject_id, current_user.id, db)

    validated = _normalize_validated_questions(
        [q.model_dump() for q in payload.questions],
        "mixed",
    )

    quiz = Quiz(
        user_id=current_user.id,
        subject_id=payload.subject_id,
        document_id=None,
        title=payload.title,
        source_type="manual",
        question_type="mixed",
        difficulty=payload.difficulty,
        question_count=len(validated),
        time_limit_minutes=payload.time_limit_minutes,
        ai_used=False,
        ai_status_note="Manually created custom practice quiz.",
        provider=None,
        model=None,
    )
    db.add(quiz)
    db.flush()
    q_rows = []
    for idx, item in enumerate(validated, start=1):
        row = QuizQuestion(
            quiz_id=quiz.id,
            question_order=idx,
            question_type=item["question_type"],
            question_text=item["question_text"],
            options_json=json.dumps(item["options"]),
            correct_answer=item["correct_answer"],
            explanation=item["explanation"],
            topic_tag=item["topic_tag"],
        )
        db.add(row)
        q_rows.append(row)
    db.commit()
    db.refresh(quiz)
    for row in q_rows:
        db.refresh(row)

    return QuizTakeResponse(
        quiz=_serialize_quiz_summary(quiz),
        questions=[
            QuizQuestionPublicResponse(
                id=q.id,
                question_order=q.question_order,
                question_type=q.question_type,
                question_text=q.question_text,
                options=json.loads(q.options_json),
                topic_tag=q.topic_tag,
            )
            for q in q_rows
        ],
    )


@router.get("", response_model=list[QuizSummaryResponse])
def list_quizzes(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    quizzes = (
        db.query(Quiz)
        .filter(Quiz.user_id == current_user.id)
        .order_by(Quiz.created_at.desc(), Quiz.id.desc())
        .all()
    )
    return [_serialize_quiz_summary(q) for q in quizzes]


@router.get("/attempts/history", response_model=QuizHistoryResponse)
def get_quiz_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    attempts = (
        db.query(QuizAttempt, Quiz)
        .join(Quiz, QuizAttempt.quiz_id == Quiz.id)
        .filter(QuizAttempt.user_id == current_user.id)
        .order_by(QuizAttempt.submitted_at.desc(), QuizAttempt.id.desc())
        .all()
    )

    subjects = (
        db.query(Subject).filter(Subject.user_id == current_user.id).all()
    )
    subject_map = {s.id: s.name for s in subjects}

    attempt_summaries = []
    grouped: dict[int | None, list[float]] = {}

    for attempt, quiz in attempts:
        attempt_summaries.append(
            QuizAttemptSummaryResponse(
                id=attempt.id,
                quiz_id=quiz.id,
                quiz_title=quiz.title,
                subject_id=quiz.subject_id,
                total_questions=attempt.total_questions,
                correct_count=attempt.correct_count,
                score_percent=round(float(attempt.score_percent), 1),
                time_taken_seconds=attempt.time_taken_seconds,
                submitted_at=attempt.submitted_at,
            )
        )
        grouped.setdefault(quiz.subject_id, []).append(float(attempt.score_percent))

    subject_perf = []
    for subj_id, scores in grouped.items():
        subject_perf.append(
            SubjectQuizPerformanceItem(
                subject_id=subj_id,
                subject_name=subject_map.get(subj_id, "General / Deleted Subject")
                if subj_id is not None
                else "General",
                attempts_count=len(scores),
                average_score=round(sum(scores) / len(scores), 1),
                best_score=round(max(scores), 1),
            )
        )

    return QuizHistoryResponse(
        attempts=attempt_summaries,
        subject_performance=subject_perf,
    )


@router.get("/attempts/{attempt_id}", response_model=QuizAttemptDetailResponse)
def get_quiz_attempt_detail(
    attempt_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = (
        db.query(QuizAttempt, Quiz)
        .join(Quiz, QuizAttempt.quiz_id == Quiz.id)
        .filter(QuizAttempt.id == attempt_id, QuizAttempt.user_id == current_user.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Quiz attempt not found")

    attempt, quiz = row
    answer_rows = (
        db.query(QuizAttemptAnswer, QuizQuestion)
        .join(QuizQuestion, QuizAttemptAnswer.question_id == QuizQuestion.id)
        .filter(QuizAttemptAnswer.attempt_id == attempt.id)
        .order_by(QuizQuestion.question_order.asc())
        .all()
    )

    reviews = [
        QuizReviewItemResponse(
            question_id=q.id,
            question_order=q.question_order,
            question_type=q.question_type,
            question_text=q.question_text,
            options=json.loads(q.options_json),
            selected_answer=ans.selected_answer,
            correct_answer=q.correct_answer,
            is_correct=bool(ans.is_correct),
            explanation=q.explanation,
            topic_tag=q.topic_tag,
        )
        for ans, q in answer_rows
    ]

    return QuizAttemptDetailResponse(
        attempt=QuizAttemptSummaryResponse(
            id=attempt.id,
            quiz_id=quiz.id,
            quiz_title=quiz.title,
            subject_id=quiz.subject_id,
            total_questions=attempt.total_questions,
            correct_count=attempt.correct_count,
            score_percent=round(float(attempt.score_percent), 1),
            time_taken_seconds=attempt.time_taken_seconds,
            submitted_at=attempt.submitted_at,
        ),
        reviews=reviews,
    )


@router.get("/{quiz_id}", response_model=QuizTakeResponse)
def get_quiz_for_taking(
    quiz_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    quiz = _get_owned_quiz(quiz_id, current_user.id, db)
    questions = (
        db.query(QuizQuestion)
        .filter(QuizQuestion.quiz_id == quiz.id)
        .order_by(QuizQuestion.question_order.asc())
        .all()
    )
    return QuizTakeResponse(
        quiz=_serialize_quiz_summary(quiz),
        questions=[
            QuizQuestionPublicResponse(
                id=q.id,
                question_order=q.question_order,
                question_type=q.question_type,
                question_text=q.question_text,
                options=json.loads(q.options_json),
                topic_tag=q.topic_tag,
            )
            for q in questions
        ],
    )


@router.post("/{quiz_id}/attempts/submit", response_model=QuizAttemptDetailResponse)
def submit_quiz_attempt(
    quiz_id: int,
    payload: QuizSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    quiz = _get_owned_quiz(quiz_id, current_user.id, db)
    questions = (
        db.query(QuizQuestion)
        .filter(QuizQuestion.quiz_id == quiz.id)
        .order_by(QuizQuestion.question_order.asc())
        .all()
    )
    if not questions:
        raise HTTPException(status_code=400, detail="Quiz has no questions.")

    submitted_map = {
        item.question_id: (item.selected_answer.strip() if item.selected_answer else None)
        for item in payload.answers
    }

    correct_count = 0
    reviews: list[QuizReviewItemResponse] = []
    answer_records: list[tuple[QuizQuestion, str | None, bool]] = []

    for q in questions:
        selected = submitted_map.get(q.id)
        is_correct = (
            selected is not None
            and selected.strip().lower() == q.correct_answer.strip().lower()
        )
        if is_correct:
            correct_count += 1
        answer_records.append((q, selected, is_correct))

    total_questions = len(questions)
    score_percent = round((correct_count / total_questions) * 100, 1)

    attempt = QuizAttempt(
        quiz_id=quiz.id,
        user_id=current_user.id,
        total_questions=total_questions,
        correct_count=correct_count,
        score_percent=score_percent,
        time_taken_seconds=payload.time_taken_seconds,
    )
    db.add(attempt)
    db.flush()

    for q, selected, is_correct in answer_records:
        db.add(
            QuizAttemptAnswer(
                attempt_id=attempt.id,
                question_id=q.id,
                selected_answer=selected,
                is_correct=is_correct,
            )
        )
        reviews.append(
            QuizReviewItemResponse(
                question_id=q.id,
                question_order=q.question_order,
                question_type=q.question_type,
                question_text=q.question_text,
                options=json.loads(q.options_json),
                selected_answer=selected,
                correct_answer=q.correct_answer,
                is_correct=is_correct,
                explanation=q.explanation,
                topic_tag=q.topic_tag,
            )
        )

    db.commit()
    db.refresh(attempt)

    return QuizAttemptDetailResponse(
        attempt=QuizAttemptSummaryResponse(
            id=attempt.id,
            quiz_id=quiz.id,
            quiz_title=quiz.title,
            subject_id=quiz.subject_id,
            total_questions=total_questions,
            correct_count=correct_count,
            score_percent=score_percent,
            time_taken_seconds=attempt.time_taken_seconds,
            submitted_at=attempt.submitted_at,
        ),
        reviews=reviews,
    )


@router.delete(
    "/{quiz_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
def delete_quiz(
    quiz_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    quiz = _get_owned_quiz(quiz_id, current_user.id, db)
    db.delete(quiz)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

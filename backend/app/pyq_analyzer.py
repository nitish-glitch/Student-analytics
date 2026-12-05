from collections import Counter, defaultdict
import re
from typing import Any

from app.ai_chunking import build_untrusted_document_prompt, parse_page_segments, TextChunk
from app.ai_service import AIGenerationRequest, AIServiceError, CentralAIService
from app.pyq_schemas import PYQAIRecommendationSchema


UNIT_HEADER_RE = re.compile(
    r"^\s*(?:unit|module|part|section)\s*[-:\s]*([ivx]+|\d+|[a-e])\b[:.\-\s]*(.*)$",
    re.IGNORECASE,
)
QUESTION_START_RE = re.compile(
    r"^\s*(?:q(?:uestion)?\.?\s*\d+|\d+[.)]|\([a-z0-9]{1,3}\)|[a-z]\))\s+(.+)$",
    re.IGNORECASE,
)
MARKS_INLINE_RE = re.compile(
    r"(?:\(|\[)?(\d{1,3})\s*(?:marks?|m)\b(?:\)|\])?|\[\s*(\d{1,3})\s*\]\s*$",
    re.IGNORECASE,
)
WORD_RE = re.compile(r"[a-zA-Z][a-zA-Z0-9\-]{2,}")

GENERIC_EXAM_WORDS = {
    "explain", "define", "describe", "discuss", "write", "what", "why", "how",
    "which", "when", "where", "list", "state", "give", "compare", "contrast",
    "differentiate", "between", "short", "note", "notes", "example", "examples",
    "suitable", "diagram", "diagrams", "detail", "detailed", "briefly", "with",
    "the", "and", "for", "from", "that", "this", "are", "into", "using", "used",
    "question", "questions", "answer", "marks", "mark", "unit", "module", "section",
    "part", "any", "two", "three", "four", "five", "following", "each", "solve",
    "find", "calculate", "prove", "derive", "illustrate", "mention", "neat",
    "attempt", "all", "required", "paper", "semester", "exam", "time", "hours",
    "maximum", "total",
}


def _extract_marks(text: str) -> tuple[int | None, str]:
    match = MARKS_INLINE_RE.search(text)
    if not match:
        return None, text.strip()
    raw_num = match.group(1) or match.group(2)
    marks_val = int(raw_num) if raw_num and 1 <= int(raw_num) <= 100 else None
    cleaned = (text[: match.start()] + " " + text[match.end() :]).strip()
    cleaned = re.sub(r"\s{2,}", " ", cleaned).strip(" -:;.")
    return marks_val, cleaned or text.strip()


def _normalize_question(text: str) -> str:
    lowered = text.lower()
    lowered = re.sub(r"^(?:q(?:uestion)?\.?\s*\d+|\d+[.)]|\([a-z0-9]{1,3}\))\s*", "", lowered)
    lowered = re.sub(r"[^a-z0-9\s]", " ", lowered)
    return re.sub(r"\s+", " ", lowered).strip()


def _question_tokens(text: str) -> set[str]:
    return {
        word.lower()
        for word in WORD_RE.findall(text)
        if word.lower() not in GENERIC_EXAM_WORDS
    }


def extract_questions_from_paper(paper) -> list[dict[str, Any]]:
    """Deterministically extract questions, units, marks, and page numbers from a paper."""
    segments = parse_page_segments(
        paper.extracted_text or "",
        max_page_count=paper.page_count,
    )

    extracted: list[dict[str, Any]] = []
    current_unit = "Unspecified"
    pending_text = ""
    pending_page = 1
    pending_unit = "Unspecified"

    def flush_pending() -> None:
        nonlocal pending_text
        candidate = pending_text.strip()
        pending_text = ""
        if len(candidate) < 8:
            return
        marks, clean_text = _extract_marks(candidate)
        if len(clean_text) < 8:
            return
        extracted.append(
            {
                "paper_id": paper.id,
                "exam_title": paper.exam_title,
                "exam_year": paper.exam_year,
                "semester_label": paper.semester_label,
                "page_number": pending_page,
                "unit": pending_unit,
                "marks": marks,
                "question_text": clean_text,
            }
        )

    for segment in segments:
        lines = [line.strip() for line in segment.text.splitlines() if line.strip()]
        for line in lines:
            unit_match = UNIT_HEADER_RE.match(line)
            if unit_match and len(line) <= 80:
                flush_pending()
                label_type = line.split()[0].capitalize()
                unit_num = unit_match.group(1).upper()
                current_unit = f"{label_type} {unit_num}"
                continue

            q_match = QUESTION_START_RE.match(line)
            if q_match:
                flush_pending()
                pending_text = q_match.group(1).strip()
                pending_page = segment.page_number
                pending_unit = current_unit
                continue

            if pending_text:
                # Avoid merging unrelated headers
                if len(pending_text) < 450:
                    pending_text = f"{pending_text} {line}"
                else:
                    flush_pending()
            elif line.endswith("?") and len(line) >= 12:
                pending_text = line
                pending_page = segment.page_number
                pending_unit = current_unit
                flush_pending()

    flush_pending()

    # Fallback: if a paper had unstructured lines ending in '?' or clear sentences
    if not extracted:
        for segment in segments:
            for sentence in re.split(r"(?<=[.?])\s+|\n+", segment.text):
                cleaned = sentence.strip()
                if len(cleaned) >= 18 and ("?" in cleaned or any(k in cleaned.lower() for k in ("explain", "define", "discuss", "describe", "what", "write", "solve"))):
                    marks, clean_text = _extract_marks(cleaned)
                    extracted.append(
                        {
                            "paper_id": paper.id,
                            "exam_title": paper.exam_title,
                            "exam_year": paper.exam_year,
                            "semester_label": paper.semester_label,
                            "page_number": segment.page_number,
                            "unit": "Unspecified",
                            "marks": marks,
                            "question_text": clean_text,
                        }
                    )

    return extracted


def _jaccard_similarity(tokens_a: set[str], tokens_b: set[str]) -> float:
    if not tokens_a or not tokens_b:
        return 0.0
    union = tokens_a | tokens_b
    return len(tokens_a & tokens_b) / len(union)


def detect_repeated_and_similar_questions(
    questions: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Identify exact/near-duplicate repeated questions and moderately similar pairs."""
    if not questions:
        return [], []

    normalized = [_normalize_question(q["question_text"]) for q in questions]
    token_sets = [_question_tokens(q["question_text"]) for q in questions]

    visited: set[int] = set()
    repeated_groups: list[dict[str, Any]] = []
    similar_pairs: list[dict[str, Any]] = []
    seen_pairs: set[tuple[int, int]] = set()

    for i in range(len(questions)):
        if i in visited:
            continue

        group_indices = [i]
        for j in range(i + 1, len(questions)):
            if j in visited:
                continue

            is_exact = normalized[i] == normalized[j]
            sim = 1.0 if is_exact else _jaccard_similarity(token_sets[i], token_sets[j])

            if is_exact or sim >= 0.80:
                group_indices.append(j)
                visited.add(j)
            elif sim >= 0.40 and len(token_sets[i] & token_sets[j]) >= 2:
                pair_key = (i, j)
                if pair_key not in seen_pairs:
                    seen_pairs.add(pair_key)
                    similar_pairs.append(
                        {
                            "similarity_percent": round(sim * 100),
                            "shared_keywords": sorted(token_sets[i] & token_sets[j])[:6],
                            "question_a": questions[i]["question_text"],
                            "paper_a": f"{questions[i]['exam_title']} ({questions[i]['exam_year']})",
                            "question_b": questions[j]["question_text"],
                            "paper_b": f"{questions[j]['exam_title']} ({questions[j]['exam_year']})",
                        }
                    )

        if len(group_indices) >= 2:
            visited.add(i)
            occurrences = [
                {
                    "paper_id": questions[idx]["paper_id"],
                    "exam_title": questions[idx]["exam_title"],
                    "exam_year": questions[idx]["exam_year"],
                    "marks": questions[idx]["marks"],
                    "page_number": questions[idx]["page_number"],
                }
                for idx in group_indices
            ]
            years = sorted({occ["exam_year"] for occ in occurrences})
            repeated_groups.append(
                {
                    "question_text": questions[i]["question_text"],
                    "occurrence_count": len(group_indices),
                    "years": years,
                    "occurrences": occurrences,
                }
            )

    repeated_groups.sort(key=lambda item: (-item["occurrence_count"], item["question_text"]))
    similar_pairs.sort(key=lambda item: -item["similarity_percent"])
    return repeated_groups, similar_pairs[:20]


def analyze_topic_frequency(questions: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Count exact question mentions and detectable marks per keyword topic."""
    topic_counts: Counter[str] = Counter()
    topic_marks: Counter[str] = Counter()
    topic_years: dict[str, set[int]] = defaultdict(set)

    for q in questions:
        tokens = _question_tokens(q["question_text"])
        for token in tokens:
            topic_counts[token] += 1
            if isinstance(q.get("marks"), int):
                topic_marks[token] += q["marks"]
            topic_years[token].add(q["exam_year"])

    results = []
    for topic, count in topic_counts.most_common(12):
        results.append(
            {
                "topic": topic,
                "question_count": count,
                "total_marks": topic_marks[topic] if topic_marks[topic] > 0 else None,
                "years": sorted(topic_years[topic]),
            }
        )
    return results


def analyze_unit_distribution(questions: list[dict[str, Any]]) -> list[dict[str, Any]]:
    unit_counts: Counter[str] = Counter()
    unit_marks: Counter[str] = Counter()
    has_marks: dict[str, bool] = defaultdict(bool)

    for q in questions:
        unit = q.get("unit") or "Unspecified"
        unit_counts[unit] += 1
        if isinstance(q.get("marks"), int):
            unit_marks[unit] += q["marks"]
            has_marks[unit] = True

    total = len(questions) or 1
    distribution = []
    for unit, count in unit_counts.most_common():
        distribution.append(
            {
                "unit": unit,
                "question_count": count,
                "percentage": round((count / total) * 100, 1),
                "total_marks": unit_marks[unit] if has_marks[unit] else None,
            }
        )
    return distribution


def analyze_marks_distribution(questions: list[dict[str, Any]]) -> list[dict[str, Any]]:
    marks_counts: Counter[str] = Counter()
    for q in questions:
        marks = q.get("marks")
        label = f"{marks} Marks" if isinstance(marks, int) else "Marks not specified"
        marks_counts[label] += 1

    total = len(questions) or 1
    results = []
    for label, count in marks_counts.most_common():
        results.append(
            {
                "marks_label": label,
                "question_count": count,
                "percentage": round((count / total) * 100, 1),
            }
        )
    return results


def build_historical_patterns(
    questions: list[dict[str, Any]],
    repeated_questions: list[dict[str, Any]],
    topic_frequency: list[dict[str, Any]],
    unit_distribution: list[dict[str, Any]],
    marks_distribution: list[dict[str, Any]],
    paper_count: int,
) -> list[str]:
    """Generate factual historical pattern statements solely from observed counts."""
    patterns: list[str] = [
        f"Analyzed {len(questions)} extracted question(s) across {paper_count} uploaded question paper(s)."
    ]

    if repeated_questions:
        top_repeat = repeated_questions[0]
        years_str = ", ".join(str(y) for y in top_repeat["years"])
        patterns.append(
            f"Detected {len(repeated_questions)} repeated question group(s); "
            f"most frequent appeared {top_repeat['occurrence_count']} times (years: {years_str})."
        )
    else:
        patterns.append("No exact or near-identical repeated questions were detected across the selected paper(s).")

    specified_units = [u for u in unit_distribution if u["unit"] != "Unspecified"]
    if specified_units:
        top_unit = specified_units[0]
        patterns.append(
            f"Highest observed unit share: {top_unit['unit']} with {top_unit['question_count']} question(s) ({top_unit['percentage']}%)."
        )

    if topic_frequency:
        top_topics = ", ".join(
            f"{item['topic']} ({item['question_count']})"
            for item in topic_frequency[:3]
        )
        patterns.append(f"Most frequent topic keywords in extracted questions: {top_topics}.")

    specified_marks = [m for m in marks_distribution if m["marks_label"] != "Marks not specified"]
    if specified_marks:
        top_mark = specified_marks[0]
        patterns.append(
            f"Most common explicit marks weightage: {top_mark['marks_label']} ({top_mark['question_count']} question(s))."
        )

    return patterns


def run_pyq_analysis(
    papers: list[Any],
    user_id: int,
    include_ai_recommendations: bool,
    consent_confirmed: bool,
    ai_service: CentralAIService,
) -> dict[str, Any]:
    """Execute deterministic multi-paper PYQ analysis and optional AI recommendations."""
    all_questions: list[dict[str, Any]] = []
    for paper in papers:
        all_questions.extend(extract_questions_from_paper(paper))

    repeated_questions, similar_questions = detect_repeated_and_similar_questions(all_questions)
    topic_frequency = analyze_topic_frequency(all_questions)
    unit_distribution = analyze_unit_distribution(all_questions)
    marks_distribution = analyze_marks_distribution(all_questions)
    historical_patterns = build_historical_patterns(
        questions=all_questions,
        repeated_questions=repeated_questions,
        topic_frequency=topic_frequency,
        unit_distribution=unit_distribution,
        marks_distribution=marks_distribution,
        paper_count=len(papers),
    )

    ai_recommendations: list[str] = []
    ai_disclaimer: str | None = None
    ai_used = False
    provider_name: str | None = None
    model_name: str | None = None
    analysis_mode = "deterministic"

    if not include_ai_recommendations:
        ai_status_note = (
            "Showing deterministic historical pattern analysis only "
            "(AI recommendations were not requested)."
        )
    elif not consent_confirmed:
        ai_status_note = (
            "AI recommendations skipped because external AI consent was not confirmed. "
            "Showing deterministic historical pattern analysis only."
        )
    elif not ai_service.settings.ai_enabled:
        ai_status_note = (
            "AI recommendations unavailable because AI_ENABLED=false. "
            "Showing verified deterministic historical pattern analysis only."
        )
    else:
        # Prepare compact, bounded summary of historical counts as passive context
        summary_lines = [
            f"Historical patterns: {'; '.join(historical_patterns)}",
            "Top topics: " + ", ".join(
                f"{t['topic']} ({t['question_count']}q)" for t in topic_frequency[:10]
            ),
            "Sample extracted questions:",
            *[
                f"- ({q['exam_year']}, {q['unit']}, marks={q['marks']}): {q['question_text'][:180]}"
                for q in all_questions[:15]
            ],
        ]
        chunk = TextChunk(chunk_index=0, page_numbers=(1,), text="\n".join(summary_lines))
        prompt = build_untrusted_document_prompt(
            task_instruction=(
                "Based ONLY on these historical previous-year question statistics, suggest "
                "prioritized revision topics and exam preparation tips for the student. "
                "Never guarantee that any question or topic will appear on future exams."
            ),
            chunks=[chunk],
        )
        try:
            ai_result = ai_service.generate(
                user_id=user_id,
                request=AIGenerationRequest(
                    system_instruction=(
                        "You are EduAI, an academic exam-prep advisor. Distinguish past paper "
                        "statistics from study advice and never predict guaranteed exam questions."
                    ),
                    prompt=prompt,
                    response_schema=PYQAIRecommendationSchema,
                    temperature=0.2,
                ),
            )
            structured: PYQAIRecommendationSchema = ai_result.structured_data  # type: ignore[assignment]
            ai_recommendations = [
                *structured.study_priorities,
                *structured.preparation_tips,
            ]
            ai_disclaimer = (
                "AI-generated study recommendations based on past paper patterns. "
                "These are revision suggestions only and never guarantee future exam questions."
            )
            ai_used = True
            provider_name = ai_result.provider
            model_name = ai_result.model
            analysis_mode = "deterministic_plus_ai"
            ai_status_note = "Includes both historical pattern analysis and AI study recommendations."
        except AIServiceError as exc:
            ai_status_note = (
                f"AI recommendations could not be generated ({exc.message}). "
                "Showing deterministic historical pattern analysis only."
            )

    return {
        "analysis_mode": analysis_mode,
        "extracted_questions": all_questions,
        "repeated_questions": repeated_questions,
        "similar_questions": similar_questions,
        "topic_frequency": topic_frequency,
        "unit_distribution": unit_distribution,
        "marks_distribution": marks_distribution,
        "historical_patterns": historical_patterns,
        "ai_recommendations": ai_recommendations,
        "ai_disclaimer": ai_disclaimer,
        "ai_status_note": ai_status_note,
        "ai_used": ai_used,
        "provider": provider_name,
        "model": model_name,
    }

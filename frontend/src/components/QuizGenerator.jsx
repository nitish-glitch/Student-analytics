import { useEffect, useRef, useState } from 'react'
import {
  createManualQuiz,
  deleteQuiz,
  generateQuiz,
  getDocumentAIStatus,
  getDocuments,
  getQuizAttemptDetail,
  getQuizForTaking,
  getQuizHistory,
  getQuizzes,
  getSubjects,
  submitQuizAttempt,
} from '../services/api'

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50'

function formatSeconds(sec) {
  const mins = Math.floor(sec / 60)
  const rem = sec % 60
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
}

export function QuizGenerator() {
  const [subjects, setSubjects] = useState([])
  const [documents, setDocuments] = useState([])
  const [quizzes, setQuizzes] = useState([])
  const [history, setHistory] = useState({ attempts: [], subject_performance: [] })
  const [aiStatus, setAiStatus] = useState(null)

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  // Generator state
  const [sourceType, setSourceType] = useState('subject')
  const [subjectId, setSubjectId] = useState('')
  const [documentId, setDocumentId] = useState('')
  const [title, setTitle] = useState('')
  const [questionType, setQuestionType] = useState('mixed')
  const [difficulty, setDifficulty] = useState('medium')
  const [questionCount, setQuestionCount] = useState(5)
  const [timeLimitMinutes, setTimeLimitMinutes] = useState('')
  const [consentConfirmed, setConsentConfirmed] = useState(false)
  const [generating, setGenerating] = useState(false)

  // Manual quiz builder toggle
  const [showManualForm, setShowManualForm] = useState(false)
  const [manualTitle, setManualTitle] = useState('')
  const [manualSubjectId, setManualSubjectId] = useState('')
  const [manualQuestionText, setManualQuestionText] = useState('')
  const [manualOptionsText, setManualOptionsText] = useState('Option A, Option B, Option C, Option D')
  const [manualCorrectAnswer, setManualCorrectAnswer] = useState('Option A')
  const [manualExplanation, setManualExplanation] = useState('')

  // Active quiz taking / review state
  const [activeQuiz, setActiveQuiz] = useState(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [answersMap, setAnswersMap] = useState({})
  const [secondsLeft, setSecondsLeft] = useState(null)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [activeReview, setActiveReview] = useState(null)
  const [incorrectOnly, setIncorrectOnly] = useState(false)

  const autoSubmittedRef = useRef(false)

  useEffect(() => {
    let cancelled = false

    async function loadAll() {
      setLoading(true)
      setLoadError('')
      try {
        const [subj, docs, quizList, hist, statusData] = await Promise.all([
          getSubjects(),
          getDocuments().catch(() => []),
          getQuizzes(),
          getQuizHistory(),
          getDocumentAIStatus().catch(() => null),
        ])
        if (cancelled) return
        const validSubj = Array.isArray(subj) ? subj : []
        const completedDocs = (Array.isArray(docs) ? docs : []).filter(
          (d) => d.extraction_status === 'completed',
        )
        setSubjects(validSubj)
        setDocuments(completedDocs)
        setQuizzes(Array.isArray(quizList) ? quizList : [])
        setHistory(hist || { attempts: [], subject_performance: [] })
        setAiStatus(statusData)

        if (validSubj[0]) {
          setSubjectId((prev) => prev || String(validSubj[0].id))
          setManualSubjectId((prev) => prev || String(validSubj[0].id))
        }
        if (completedDocs[0]) {
          setDocumentId((prev) => prev || String(completedDocs[0].id))
        }
      } catch (err) {
        if (!cancelled) setLoadError(err.message || 'Unable to load Quiz Generator.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadAll()
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  // Timer tick while taking a quiz
  useEffect(() => {
    if (!activeQuiz) return undefined
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1)
      setSecondsLeft((prev) => {
        if (prev === null) return null
        if (prev <= 1) {
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [activeQuiz])

  async function refreshHistoryAndQuizzes() {
    const [quizList, hist] = await Promise.all([getQuizzes(), getQuizHistory()])
    setQuizzes(Array.isArray(quizList) ? quizList : [])
    setHistory(hist || { attempts: [], subject_performance: [] })
  }

  function startQuizSession(quizPayload) {
    autoSubmittedRef.current = false
    setActiveReview(null)
    setActiveQuiz(quizPayload)
    setCurrentIndex(0)
    setAnswersMap({})
    setElapsedSeconds(0)
    setSecondsLeft(
      quizPayload.quiz.time_limit_minutes
        ? quizPayload.quiz.time_limit_minutes * 60
        : null,
    )
  }

  async function handleGenerateQuiz(event) {
    event.preventDefault()
    if (generating) return
    setError('')
    setSuccess('')

    if (aiStatus?.enabled && !consentConfirmed) {
      setError('Please confirm external AI consent before generating a quiz.')
      return
    }
    if (sourceType === 'subject' && !subjectId) {
      setError('Please select a subject (or create one in Subject Workspace).')
      return
    }
    if (sourceType === 'pdf' && !documentId) {
      setError('Please select an extracted PDF document.')
      return
    }

    setGenerating(true)
    try {
      const created = await generateQuiz({
        source_type: sourceType,
        subject_id: sourceType === 'subject' ? Number(subjectId) : null,
        document_id: sourceType === 'pdf' ? Number(documentId) : null,
        title: title.trim() || null,
        question_type: questionType,
        difficulty,
        question_count: Number(questionCount),
        time_limit_minutes: timeLimitMinutes ? Number(timeLimitMinutes) : null,
        consent_confirmed: consentConfirmed,
      })
      await refreshHistoryAndQuizzes()
      startQuizSession(created)
      setTitle('')
      setSuccess('Quiz ready! Answer the questions below and submit for instant scoring.')
    } catch (err) {
      setError(err.message || 'Unable to generate quiz.')
    } finally {
      setGenerating(false)
    }
  }

  async function handleCreateManualQuiz(event) {
    event.preventDefault()
    setError('')
    setSuccess('')
    const options = manualOptionsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    if (!manualTitle.trim() || !manualQuestionText.trim() || options.length < 2) {
      setError('Enter a quiz title, question, and at least 2 comma-separated options.')
      return
    }

    try {
      const created = await createManualQuiz({
        subject_id: manualSubjectId ? Number(manualSubjectId) : null,
        title: manualTitle.trim(),
        difficulty: 'medium',
        questions: [
          {
            question_type: 'mcq',
            question_text: manualQuestionText.trim(),
            options,
            correct_answer: manualCorrectAnswer.trim(),
            explanation: manualExplanation.trim() || 'Custom practice question explanation.',
            topic_tag: 'Custom',
          },
        ],
      })
      await refreshHistoryAndQuizzes()
      setShowManualForm(false)
      setManualTitle('')
      setManualQuestionText('')
      setManualExplanation('')
      startQuizSession(created)
    } catch (err) {
      setError(err.message || 'Unable to create custom quiz.')
    }
  }

  async function handleSubmitQuiz() {
    if (!activeQuiz || submitting) return
    setSubmitting(true)
    setError('')
    try {
      const payload = {
        answers: activeQuiz.questions.map((q) => ({
          question_id: q.id,
          selected_answer: answersMap[q.id] ?? null,
        })),
        time_taken_seconds: elapsedSeconds,
      }
      const result = await submitQuizAttempt(activeQuiz.quiz.id, payload)
      setActiveQuiz(null)
      setSecondsLeft(null)
      setActiveReview(result)
      setIncorrectOnly(false)
      await refreshHistoryAndQuizzes()
    } catch (err) {
      setError(err.message || 'Unable to submit quiz.')
    } finally {
      setSubmitting(false)
    }
  }

  // Auto-submit when countdown hits 0
  useEffect(() => {
    if (activeQuiz && secondsLeft === 0 && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true
      handleSubmitQuiz()
    }
  })

  async function handleTakeExistingQuiz(quizId) {
    setError('')
    try {
      const data = await getQuizForTaking(quizId)
      startQuizSession(data)
    } catch (err) {
      setError(err.message || 'Unable to load quiz.')
    }
  }

  async function handleViewAttempt(attemptId) {
    setError('')
    try {
      const detail = await getQuizAttemptDetail(attemptId)
      setActiveQuiz(null)
      setActiveReview(detail)
      setIncorrectOnly(false)
    } catch (err) {
      setError(err.message || 'Unable to load quiz review.')
    }
  }

  async function handleDeleteQuiz(quizId) {
    setError('')
    try {
      await deleteQuiz(quizId)
      if (activeQuiz?.quiz.id === quizId) setActiveQuiz(null)
      await refreshHistoryAndQuizzes()
      setSuccess('Quiz deleted.')
    } catch (err) {
      setError(err.message || 'Unable to delete quiz.')
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
        <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
        <p className="text-sm font-medium text-slate-500">Loading Quiz Generator...</p>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="rounded-2xl border border-red-200 bg-white p-10 text-center">
        <h2 className="text-lg font-bold text-slate-900">Unable to load Quiz Generator</h2>
        <p className="mt-2 text-sm text-red-600">{loadError}</p>
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="mt-4 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Try Again
        </button>
      </div>
    )
  }

  const currentQuestion = activeQuiz?.questions?.[currentIndex] ?? null
  const answeredCount = activeQuiz
    ? activeQuiz.questions.filter((q) => Boolean(answersMap[q.id])).length
    : 0
  const reviewItems = (activeReview?.reviews || []).filter((r) =>
    incorrectOnly ? !r.is_correct : true,
  )

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-gradient-to-r from-[#4345E6] via-[#4D3CE0] to-[#6B21A8] p-6 text-white shadow-sm sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold sm:text-3xl">AI Quiz Generator</h1>
            <p className="mt-2 max-w-2xl text-sm text-indigo-100">
              Practice timed or untimed assessments from your subjects or PDFs, with backend-verified
              scoring, explanations, and attempt history.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowManualForm((v) => !v)}
            className="rounded-xl bg-white/20 px-4 py-2 text-xs font-semibold text-white ring-1 ring-white/25 hover:bg-white/30"
          >
            {showManualForm ? 'Close Custom Quiz' : '+ Create Custom Quiz'}
          </button>
        </div>
      </section>

      {!aiStatus?.enabled && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <strong>Non-AI Practice Mode (AI_ENABLED=false):</strong> Quizzes are built from your
          extracted PDF sentences or the built-in CS practice bank (never faking AI results).
        </div>
      )}

      {success && (
        <div role="status" className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <span>{success}</span>
          <button type="button" onClick={() => setSuccess('')} className="text-xs font-semibold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="text-xs font-semibold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Custom Manual Quiz Builder */}
      {showManualForm && (
        <section className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">Create Custom Practice Quiz</h2>
          <form onSubmit={handleCreateManualQuiz} className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <input
              type="text"
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              placeholder="Quiz Title *"
              required
              className={INPUT_CLASS}
            />
            <select
              value={manualSubjectId}
              onChange={(e) => setManualSubjectId(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">General</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
            <input
              type="text"
              value={manualQuestionText}
              onChange={(e) => setManualQuestionText(e.target.value)}
              placeholder="Question prompt *"
              required
              className={`${INPUT_CLASS} md:col-span-2`}
            />
            <input
              type="text"
              value={manualOptionsText}
              onChange={(e) => setManualOptionsText(e.target.value)}
              placeholder="Comma-separated options *"
              required
              className={INPUT_CLASS}
            />
            <input
              type="text"
              value={manualCorrectAnswer}
              onChange={(e) => setManualCorrectAnswer(e.target.value)}
              placeholder="Exact correct option *"
              required
              className={INPUT_CLASS}
            />
            <input
              type="text"
              value={manualExplanation}
              onChange={(e) => setManualExplanation(e.target.value)}
              placeholder="Answer explanation"
              className={`${INPUT_CLASS} md:col-span-2`}
            />
            <div className="md:col-span-2 flex justify-end">
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Save &amp; Start Quiz
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Active Quiz Taking View */}
      {activeQuiz && currentQuestion && (
        <section className="rounded-2xl border-2 border-indigo-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{activeQuiz.quiz.title}</h2>
              <p className="text-xs text-slate-500">
                Question {currentIndex + 1} of {activeQuiz.questions.length} · Answered {answeredCount}/
                {activeQuiz.questions.length}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {secondsLeft !== null && (
                <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700">
                  Time Left: {formatSeconds(secondsLeft)}
                </span>
              )}
              <button
                type="button"
                onClick={() => setActiveQuiz(null)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600"
              >
                Exit
              </button>
            </div>
          </div>

          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-indigo-600 transition-all"
              style={{
                width: `${Math.round(((currentIndex + 1) / activeQuiz.questions.length) * 100)}%`,
              }}
            />
          </div>

          {/* Question Navigator Pills */}
          <div className="mt-4 flex flex-wrap gap-1.5">
            {activeQuiz.questions.map((q, idx) => {
              const answered = Boolean(answersMap[q.id])
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-8 w-8 rounded-lg text-xs font-bold transition ${
                    idx === currentIndex
                      ? 'bg-indigo-600 text-white'
                      : answered
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {idx + 1}
                </button>
              )
            })}
          </div>

          <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-5">
            <p className="text-base font-bold text-slate-900">
              {currentIndex + 1}. {currentQuestion.question_text}
            </p>
            <div className="mt-4 space-y-2.5">
              {currentQuestion.options.map((option) => {
                const checked = answersMap[currentQuestion.id] === option
                return (
                  <label
                    key={option}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 text-sm transition ${
                      checked
                        ? 'border-indigo-500 bg-indigo-50 font-semibold text-indigo-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name={`q-${currentQuestion.id}`}
                      checked={checked}
                      onChange={() =>
                        setAnswersMap((prev) => ({ ...prev, [currentQuestion.id]: option }))
                      }
                      className="h-4 w-4 accent-indigo-600"
                    />
                    <span>{option}</span>
                  </label>
                )
              })}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              disabled={currentIndex === 0}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 disabled:opacity-40"
            >
              Previous
            </button>

            <div className="flex gap-2">
              {currentIndex < activeQuiz.questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIndex((i) => i + 1)}
                  className="rounded-xl bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  Next Question
                </button>
              ) : null}

              <button
                type="button"
                onClick={handleSubmitQuiz}
                disabled={submitting}
                className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit Quiz'}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Attempt Review View */}
      {activeReview && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Result: {activeReview.attempt.quiz_title}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Score: <strong>{activeReview.attempt.score_percent}%</strong> (
                {activeReview.attempt.correct_count}/{activeReview.attempt.total_questions} correct)
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setIncorrectOnly((v) => !v)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                {incorrectOnly ? 'Show All Questions' : 'Review Incorrect Only'}
              </button>
              <button
                type="button"
                onClick={() => handleTakeExistingQuiz(activeReview.attempt.quiz_id)}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Retake Quiz
              </button>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {reviewItems.length === 0 ? (
              <p className="rounded-xl bg-emerald-50 p-4 text-center text-sm font-medium text-emerald-700">
                No incorrect answers to review — great work!
              </p>
            ) : (
              reviewItems.map((item) => (
                <article
                  key={item.question_id}
                  className={`rounded-xl border p-4 text-sm ${
                    item.is_correct
                      ? 'border-emerald-200 bg-emerald-50/40'
                      : 'border-rose-200 bg-rose-50/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-slate-900">
                      {item.question_order}. {item.question_text}
                    </p>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        item.is_correct
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {item.is_correct ? 'Correct' : 'Incorrect'}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-700">
                    Your Answer: <strong>{item.selected_answer || 'Unanswered'}</strong> · Correct
                    Answer: <strong className="text-emerald-700">{item.correct_answer}</strong>
                  </p>
                  <p className="mt-1 text-xs text-slate-600">Explanation: {item.explanation}</p>
                </article>
              ))
            )}
          </div>
        </section>
      )}

      {/* Quiz Generator Form */}
      {!activeQuiz && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-lg font-bold text-slate-900">Generate a Practice Quiz</h2>
          <form onSubmit={handleGenerateQuiz} className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-3">
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">Source</label>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="subject">By Subject</option>
                <option value="pdf">From Extracted PDF</option>
              </select>
            </div>

            <div className="md:col-span-4">
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                {sourceType === 'pdf' ? 'Extracted PDF *' : 'Subject *'}
              </label>
              {sourceType === 'pdf' ? (
                <select
                  value={documentId}
                  onChange={(e) => setDocumentId(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {documents.length === 0 && <option value="">No extracted PDFs yet</option>}
                  {documents.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.original_filename}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {subjects.length === 0 && <option value="">No subjects yet</option>}
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="md:col-span-5">
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                Quiz Title (Optional)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. OS Scheduling Quick Test"
                className={INPUT_CLASS}
              />
            </div>

            <div className="md:col-span-3">
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">Type</label>
              <select
                value={questionType}
                onChange={(e) => setQuestionType(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="mixed">Mixed (MCQ + True/False)</option>
                <option value="mcq">Multiple Choice Only</option>
                <option value="true_false">True / False Only</option>
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">Difficulty</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">Questions</label>
              <select
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className={INPUT_CLASS}
              >
                {[3, 5, 8, 10, 15].map((n) => (
                  <option key={n} value={n}>
                    {n} questions
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">Timer</label>
              <select
                value={timeLimitMinutes}
                onChange={(e) => setTimeLimitMinutes(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Untimed</option>
                <option value="5">5 Minutes</option>
                <option value="10">10 Minutes</option>
                <option value="15">15 Minutes</option>
                <option value="30">30 Minutes</option>
              </select>
            </div>

            <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={consentConfirmed}
                  onChange={(e) => setConsentConfirmed(e.target.checked)}
                  className="h-4 w-4 accent-indigo-600"
                />
                <span>Confirm external AI consent (when AI is enabled)</span>
              </label>

              <button
                type="submit"
                disabled={generating}
                className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {generating ? 'Generating Quiz...' : 'Generate & Start Quiz'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Saved Quizzes + Attempt History + Subject Performance */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <h2 className="text-base font-bold text-slate-900">Your Quizzes ({quizzes.length})</h2>
          {quizzes.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 py-8 text-center text-xs text-slate-400">
              No quizzes created yet.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {quizzes.map((q) => (
                <li key={q.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-900">{q.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {q.question_count}q · {q.difficulty} · {q.ai_used ? 'AI' : 'Practice'}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleTakeExistingQuiz(q.id)}
                      className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      Take
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteQuiz(q.id)}
                      className="rounded-lg bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-100"
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <h2 className="text-base font-bold text-slate-900">
            Attempt History &amp; Subject Performance
          </h2>

          {history.subject_performance.length > 0 && (
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {history.subject_performance.map((sp) => (
                <div key={String(sp.subject_id)} className="rounded-xl bg-indigo-50/60 p-3 text-xs">
                  <p className="font-bold text-slate-900">{sp.subject_name}</p>
                  <p className="mt-0.5 text-slate-600">
                    Avg: <strong>{sp.average_score}%</strong> · Best: <strong>{sp.best_score}%</strong> (
                    {sp.attempts_count} attempt{sp.attempts_count > 1 ? 's' : ''})
                  </p>
                </div>
              ))}
            </div>
          )}

          {history.attempts.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 py-8 text-center text-xs text-slate-400">
              Complete a quiz to view attempt history and detailed answer reviews.
            </p>
          ) : (
            <ul className="mt-4 space-y-2">
              {history.attempts.map((a) => (
                <li
                  key={a.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">{a.quiz_title}</p>
                    <p className="text-slate-500">
                      Score: <strong>{a.score_percent}%</strong> ({a.correct_count}/{a.total_questions})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleViewAttempt(a.id)}
                    className="rounded-lg bg-indigo-50 px-3 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-100"
                  >
                    Review
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}

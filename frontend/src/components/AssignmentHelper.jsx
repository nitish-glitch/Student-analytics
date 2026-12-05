import { useEffect, useState } from 'react'
import {
  deleteAssignment,
  getAssignments,
  getDocumentAIStatus,
  getSubjects,
  reprocessAssignment,
  solveAssignment,
} from '../services/api'

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50'

const TYPE_OPTIONS = [
  { id: 'conceptual', label: 'Conceptual' },
  { id: 'programming', label: 'Programming / Debug' },
  { id: 'math', label: 'Mathematics' },
  { id: 'general', label: 'General Academic' },
]

const LENGTH_OPTIONS = [
  { id: 'short', label: 'Short' },
  { id: 'medium', label: 'Medium' },
  { id: 'detailed', label: 'Detailed' },
]

function formatAssignmentText(item) {
  if (!item?.solution) return ''
  const s = item.solution
  return [
    item.title,
    '',
    'Concept Overview:',
    s.concept_overview,
    '',
    'Step-by-Step Approach:',
    ...(s.step_by_step_approach || []).map((step, i) => `${i + 1}. ${step}`),
    '',
    'Worked Example / Code:',
    s.worked_example_or_code,
    '',
    'Important Formulas / Syntax:',
    ...(s.important_formulas_or_syntax || []).map((f) => `- ${f}`),
    '',
    'Common Mistakes to Avoid:',
    ...(s.common_mistakes || []).map((m) => `- ${m}`),
    '',
    'Self-Check Questions:',
    ...(s.self_check_questions || []).map((q) => `- ${q}`),
    '',
    'Final Structured Answer:',
    s.final_structured_answer,
  ].join('\n')
}

export function AssignmentHelper() {
  const [subjects, setSubjects] = useState([])
  const [assignments, setAssignments] = useState([])
  const [aiStatus, setAiStatus] = useState(null)

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [reprocessing, setReprocessing] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Form
  const [subjectId, setSubjectId] = useState('')
  const [title, setTitle] = useState('')
  const [assignmentType, setAssignmentType] = useState('conceptual')
  const [answerLength, setAnswerLength] = useState('medium')
  const [codeLanguage, setCodeLanguage] = useState('')
  const [questionText, setQuestionText] = useState('')
  const [codeOrContext, setCodeOrContext] = useState('')
  const [consentConfirmed, setConsentConfirmed] = useState(false)

  // History filters & active item
  const [filterSubject, setFilterSubject] = useState('all')
  const [filterType, setFilterType] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [activeId, setActiveId] = useState(null)
  const [itemToDelete, setItemToDelete] = useState(null)
  const [copied, setCopied] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false

    async function loadData() {
      setLoading(true)
      setLoadError('')
      try {
        const [subjectData, assignmentData, statusData] = await Promise.all([
          getSubjects(),
          getAssignments(),
          getDocumentAIStatus().catch(() => null),
        ])
        if (cancelled) return
        setSubjects(Array.isArray(subjectData) ? subjectData : [])
        const validAssignments = Array.isArray(assignmentData) ? assignmentData : []
        setAssignments(validAssignments)
        setAiStatus(statusData)
        setActiveId((prev) =>
          validAssignments.some((a) => a.id === prev)
            ? prev
            : validAssignments[0]?.id ?? null,
        )
      } catch (err) {
        if (!cancelled) {
          setLoadError(err.message || 'Unable to load Assignment Helper.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadData()
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return
    setError('')
    setSuccess('')
    setCopied(false)

    if (questionText.trim().length < 5) {
      setError('Please enter an assignment question (at least 5 characters).')
      return
    }

    if (aiStatus?.enabled && !consentConfirmed) {
      setError('Please confirm the external AI consent checkbox before generating.')
      return
    }

    setSubmitting(true)
    try {
      const created = await solveAssignment({
        subject_id: subjectId ? Number(subjectId) : null,
        title: title.trim() || null,
        question_text: questionText.trim(),
        code_or_context: codeOrContext.trim() || null,
        code_language: codeLanguage.trim() || null,
        assignment_type: assignmentType,
        answer_length: answerLength,
        consent_confirmed: consentConfirmed,
      })
      setAssignments((prev) => [created, ...prev])
      setActiveId(created.id)
      setTitle('')
      setQuestionText('')
      setCodeOrContext('')
      setSuccess(
        created.ai_used
          ? 'Step-by-step AI learning walkthrough generated and saved!'
          : 'Assignment saved with a non-AI structured study framework.',
      )
    } catch (err) {
      setError(err.message || 'Unable to process assignment.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleReprocess(item) {
    if (!aiStatus?.enabled) {
      setError('AI service is currently disabled (AI_ENABLED=false).')
      return
    }
    if (!consentConfirmed) {
      setError('Please confirm external AI processing consent first.')
      return
    }
    setReprocessing(true)
    setError('')
    setSuccess('')
    try {
      const updated = await reprocessAssignment(item.id, true)
      setAssignments((prev) => prev.map((a) => (a.id === updated.id ? updated : a)))
      setSuccess('Assignment updated with AI learning walkthrough!')
    } catch (err) {
      setError(err.message || 'Unable to regenerate explanation.')
    } finally {
      setReprocessing(false)
    }
  }

  async function handleDeleteConfirmed() {
    if (!itemToDelete) return
    setError('')
    try {
      await deleteAssignment(itemToDelete.id)
      const remaining = assignments.filter((a) => a.id !== itemToDelete.id)
      setAssignments(remaining)
      if (activeId === itemToDelete.id) {
        setActiveId(remaining[0]?.id ?? null)
      }
      setItemToDelete(null)
      setSuccess('Assignment deleted from history.')
    } catch (err) {
      setError(err.message || 'Unable to delete assignment.')
    }
  }

  async function handleCopy(item) {
    try {
      await navigator.clipboard.writeText(formatAssignmentText(item))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Clipboard copy failed.')
    }
  }

  function getSubjectName(id) {
    if (!id) return 'General'
    return subjects.find((s) => s.id === id)?.name || 'Subject'
  }

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const filteredAssignments = assignments.filter((item) => {
    const matchSubject =
      filterSubject === 'all' || String(item.subject_id || '') === filterSubject
    const matchType = filterType === 'all' || item.assignment_type === filterType
    const matchQuery =
      !normalizedQuery ||
      item.title.toLowerCase().includes(normalizedQuery) ||
      item.question_text.toLowerCase().includes(normalizedQuery)
    return matchSubject && matchType && matchQuery
  })

  const activeAssignment =
    filteredAssignments.find((a) => a.id === activeId) ??
    assignments.find((a) => a.id === activeId) ??
    null

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
        <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
        <p className="text-sm font-medium text-slate-500">Loading Assignment Helper...</p>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="rounded-2xl border border-red-200 bg-white p-10 text-center">
        <h2 className="text-lg font-bold text-slate-900">Unable to load Assignment Helper</h2>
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

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-gradient-to-r from-[#4345E6] via-[#4D3CE0] to-[#6B21A8] p-6 text-white shadow-sm sm:p-7">
        <h1 className="text-2xl font-bold sm:text-3xl">AI Assignment Helper</h1>
        <p className="mt-2 max-w-2xl text-sm text-indigo-100">
          Understand conceptual, programming, and math assignments step by step with worked examples,
          formulas, common mistakes, and self-check prompts.
        </p>
      </section>

      {!aiStatus?.enabled && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <strong>Non-AI Study Mode Active (AI_ENABLED=false):</strong> New assignments will be saved
          with a structured non-AI study guide so you can draft your solution now and run AI
          explanations later.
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

      {/* Input Form */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-lg font-bold text-slate-900">Ask or Save an Assignment Question</h2>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-4">
              <label htmlFor="assign-title" className="mb-1.5 block text-xs font-semibold text-slate-600">
                Title (Optional)
              </label>
              <input
                id="assign-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Deadlock Prevention Proof"
                maxLength={180}
                className={INPUT_CLASS}
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="assign-subject" className="mb-1.5 block text-xs font-semibold text-slate-600">
                Subject (Optional)
              </label>
              <select
                id="assign-subject"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">General / No Subject</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label htmlFor="assign-type" className="mb-1.5 block text-xs font-semibold text-slate-600">
                Question Type
              </label>
              <select
                id="assign-type"
                value={assignmentType}
                onChange={(e) => setAssignmentType(e.target.value)}
                className={INPUT_CLASS}
              >
                {TYPE_OPTIONS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="assign-length" className="mb-1.5 block text-xs font-semibold text-slate-600">
                Answer Length
              </label>
              <select
                id="assign-length"
                value={answerLength}
                onChange={(e) => setAnswerLength(e.target.value)}
                className={INPUT_CLASS}
              >
                {LENGTH_OPTIONS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="assign-question" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Assignment Question *
            </label>
            <textarea
              id="assign-question"
              rows={3}
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="Paste your assignment question, problem statement, or bug description..."
              required
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-9">
              <label htmlFor="assign-code" className="mb-1.5 block text-xs font-semibold text-slate-600">
                Optional Code / Formula / Additional Context
              </label>
              <textarea
                id="assign-code"
                rows={3}
                value={codeOrContext}
                onChange={(e) => setCodeOrContext(e.target.value)}
                placeholder="Paste your existing code attempt, error trace, or extra constraints..."
                className={`${INPUT_CLASS} font-mono text-xs`}
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="assign-lang" className="mb-1.5 block text-xs font-semibold text-slate-600">
                Language (Optional)
              </label>
              <input
                id="assign-lang"
                type="text"
                value={codeLanguage}
                onChange={(e) => setCodeLanguage(e.target.value)}
                placeholder="e.g. Python, C++, SQL"
                maxLength={40}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={consentConfirmed}
                onChange={(e) => setConsentConfirmed(e.target.checked)}
                className="h-4 w-4 accent-indigo-600"
              />
              <span>Confirm external AI processing consent (required when AI is enabled)</span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting
                ? 'Processing...'
                : aiStatus?.enabled
                  ? 'Generate Learning Guide'
                  : 'Save Study Guide'}
            </button>
          </div>
        </form>
      </section>

      {/* History + Detail View */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-4">
          <h2 className="text-base font-bold text-slate-900">Assignment History ({assignments.length})</h2>

          <div className="mt-3 space-y-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search assignments..."
              className={INPUT_CLASS}
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={filterSubject}
                onChange={(e) => setFilterSubject(e.target.value)}
                aria-label="Filter history by subject"
                className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs text-slate-700"
              >
                <option value="all">All Subjects</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code}
                  </option>
                ))}
              </select>

              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                aria-label="Filter history by type"
                className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs text-slate-700"
              >
                <option value="all">All Types</option>
                {TYPE_OPTIONS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredAssignments.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 py-8 text-center text-xs text-slate-400">
              No saved assignments match your filter.
            </p>
          ) : (
            <ul className="mt-4 max-h-[460px] space-y-2 overflow-y-auto">
              {filteredAssignments.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveId(item.id)
                      setCopied(false)
                    }}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      item.id === activeId
                        ? 'border-indigo-400 bg-indigo-50/70'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <p className="truncate text-xs font-bold text-slate-900">{item.title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5">{item.assignment_type}</span>
                      <span>{getSubjectName(item.subject_id)}</span>
                      <span>· {item.ai_used ? 'AI Guide' : 'Study Template'}</span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-8">
          {!activeAssignment ? (
            <div className="py-16 text-center">
              <p className="text-sm font-semibold text-slate-700">No assignment selected</p>
              <p className="mt-1 text-xs text-slate-400">
                Submit a question above or pick one from Assignment History.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-slate-900">{activeAssignment.title}</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {getSubjectName(activeAssignment.subject_id)} · {activeAssignment.assignment_type} ·{' '}
                    {activeAssignment.answer_length} length
                  </p>
                  <p className="mt-1.5 text-xs text-indigo-700">{activeAssignment.ai_status_note}</p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {!activeAssignment.ai_used && aiStatus?.enabled && (
                    <button
                      type="button"
                      onClick={() => handleReprocess(activeAssignment)}
                      disabled={reprocessing}
                      className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      {reprocessing ? 'Generating...' : 'Generate AI Walkthrough'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCopy(activeAssignment)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    {copied ? 'Copied!' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setItemToDelete(activeAssignment)}
                    className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-100"
                  >
                    Delete
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-800">
                <p className="text-xs font-bold uppercase text-slate-500">Original Prompt</p>
                <p className="mt-1 whitespace-pre-wrap">{activeAssignment.question_text}</p>
                {activeAssignment.code_or_context && (
                  <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-100">
                    {activeAssignment.code_or_context}
                  </pre>
                )}
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-indigo-600">
                  Concept Overview
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">
                  {activeAssignment.solution.concept_overview}
                </p>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-indigo-600">
                  Step-by-Step Approach
                </h3>
                <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-slate-700">
                  {activeAssignment.solution.step_by_step_approach.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-indigo-600">
                  Worked Example / Code
                </h3>
                <pre className="mt-2 whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800">
                  {activeAssignment.solution.worked_example_or_code}
                </pre>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {activeAssignment.solution.important_formulas_or_syntax?.length > 0 && (
                  <div className="rounded-xl bg-indigo-50/70 p-4">
                    <h3 className="text-xs font-bold uppercase text-indigo-800">
                      Formulas &amp; Syntax
                    </h3>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-indigo-900">
                      {activeAssignment.solution.important_formulas_or_syntax.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeAssignment.solution.common_mistakes?.length > 0 && (
                  <div className="rounded-xl bg-amber-50/70 p-4">
                    <h3 className="text-xs font-bold uppercase text-amber-800">
                      Common Mistakes
                    </h3>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-amber-900">
                      {activeAssignment.solution.common_mistakes.map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {activeAssignment.solution.self_check_questions?.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <h3 className="text-xs font-bold uppercase text-slate-600">
                    Self-Check Questions
                  </h3>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700">
                    {activeAssignment.solution.self_check_questions.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                <h3 className="text-xs font-bold uppercase text-emerald-800">
                  Structured Final Answer / Guidance
                </h3>
                <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                  {activeAssignment.solution.final_structured_answer}
                </p>
              </div>
            </div>
          )}
        </section>
      </div>

      {itemToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div role="alertdialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Delete Assignment?</h3>
            <p className="mt-2 text-sm text-slate-600">
              Delete <strong>{itemToDelete.title}</strong> from your Assignment History?
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setItemToDelete(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirmed}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

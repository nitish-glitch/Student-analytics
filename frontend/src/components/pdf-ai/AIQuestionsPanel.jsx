import { useEffect, useState } from 'react'
import {
  generateDocumentQuestions,
  getDocumentQuestions,
} from '../../services/api'

const CATEGORY_OPTIONS = [
  { id: 'very_short', label: 'Very Short' },
  { id: '2_mark', label: '2 Marks' },
  { id: '5_mark', label: '5 Marks' },
  { id: '8_mark', label: '8 Marks' },
  { id: 'long_answer', label: 'Long Answer' },
  { id: 'mcq', label: 'MCQ' },
  { id: 'conceptual', label: 'Conceptual' },
  { id: 'numerical', label: 'Numerical' },
]

function formatQuestionsAsText(record) {
  const c = record?.content || {}
  const lines = [c.practice_disclaimer || 'Practice & Revision Questions', '']
  ;(c.questions || []).forEach((q, idx) => {
    lines.push(`${idx + 1}. [${q.category} | ${q.difficulty}] ${q.question}`)
    if (q.options?.length) {
      q.options.forEach((opt, oIdx) => lines.push(`   ${String.fromCharCode(65 + oIdx)}) ${opt}`))
    }
    lines.push(`   Answer: ${q.suggested_answer}`)
    lines.push(`   Explanation: ${q.explanation}`)
    if (q.cited_pages?.length) {
      lines.push(`   Pages: ${q.cited_pages.join(', ')}`)
    }
    lines.push('')
  })
  return lines.join('\n')
}

export function AIQuestionsPanel({
  documentItem,
  aiEnabled,
  consentConfirmed,
  onRequireConsent,
}) {
  const [questionCount, setQuestionCount] = useState(6)
  const [difficulty, setDifficulty] = useState('mixed')
  const [categories, setCategories] = useState(['2_mark', '5_mark', 'mcq', 'conceptual'])
  const [savedList, setSavedList] = useState([])
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [revealedMap, setRevealedMap] = useState({})
  const [loadingSaved, setLoadingSaved] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function loadSaved() {
      setLoadingSaved(true)
      setError('')
      try {
        const items = await getDocumentQuestions(documentItem.id)
        if (!cancelled) {
          setSavedList(Array.isArray(items) ? items : [])
          setSelectedIndex(0)
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Unable to load saved questions.')
        }
      } finally {
        if (!cancelled) setLoadingSaved(false)
      }
    }

    loadSaved()
    return () => {
      cancelled = true
    }
  }, [documentItem.id])

  function toggleCategory(catId) {
    setCategories((prev) => {
      if (prev.includes(catId)) {
        return prev.length > 1 ? prev.filter((id) => id !== catId) : prev
      }
      return [...prev, catId]
    })
  }

  async function handleGenerate() {
    if (!consentConfirmed) {
      onRequireConsent()
      return
    }

    setGenerating(true)
    setError('')
    setCopied(false)

    try {
      const created = await generateDocumentQuestions(documentItem.id, {
        question_count: Number(questionCount),
        difficulty,
        categories,
        consent_confirmed: true,
      })
      setSavedList((prev) => [created, ...prev])
      setSelectedIndex(0)
      setRevealedMap({})
    } catch (err) {
      setError(err.message || 'Unable to generate questions.')
    } finally {
      setGenerating(false)
    }
  }

  async function handleCopy(record) {
    try {
      await navigator.clipboard.writeText(formatQuestionsAsText(record))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Clipboard copy failed in this browser.')
    }
  }

  const activeRecord = savedList[selectedIndex] ?? null
  const content = activeRecord?.content ?? null

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-semibold text-slate-700">
              Count:
              <select
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                disabled={generating}
                className="ml-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                {[3, 5, 6, 8, 10, 15].map((n) => (
                  <option key={n} value={n}>
                    {n} questions
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs font-semibold text-slate-700">
              Difficulty:
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                disabled={generating}
                className="ml-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="mixed">Mixed</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </label>
          </div>

          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating || !aiEnabled}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {generating
              ? 'Generating Questions...'
              : savedList.length > 0
                ? 'Regenerate Questions'
                : 'Generate Questions'}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {CATEGORY_OPTIONS.map((cat) => {
            const active = categories.includes(cat.id)
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => toggleCategory(cat.id)}
                disabled={generating}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? 'bg-indigo-100 text-indigo-700 ring-1 ring-indigo-300'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                {cat.label}
              </button>
            )
          })}
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {loadingSaved ? (
        <p className="py-8 text-center text-sm text-slate-500">Loading saved questions...</p>
      ) : !activeRecord ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-slate-800">No practice questions generated yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Select question types, difficulty, and count to generate PDF-grounded practice questions.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
            <span>{content?.practice_disclaimer}</span>
            <div className="flex items-center gap-2">
              {savedList.length > 1 && (
                <select
                  value={selectedIndex}
                  onChange={(e) => setSelectedIndex(Number(e.target.value))}
                  aria-label="Select question set version"
                  className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                >
                  {savedList.map((item, idx) => (
                    <option key={item.id} value={idx}>
                      v{item.version} ({item.options?.difficulty})
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => handleCopy(activeRecord)}
                className="rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {(content?.questions || []).map((q, idx) => {
              const isOpen = Boolean(revealedMap[idx])
              return (
                <article
                  key={idx}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold uppercase text-indigo-700">
                        {q.category.replace('_', ' ')}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-slate-600">
                        {q.difficulty}
                      </span>
                    </div>

                    {q.cited_pages?.length > 0 && (
                      <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        Pages {q.cited_pages.join(', ')}
                      </span>
                    )}
                  </div>

                  <p className="mt-2.5 text-sm font-semibold text-slate-900">
                    {idx + 1}. {q.question}
                  </p>

                  {q.options?.length > 0 && (
                    <ul className="mt-2 space-y-1 pl-2 text-xs text-slate-700">
                      {q.options.map((opt, oIdx) => (
                        <li key={oIdx}>
                          <strong>{String.fromCharCode(65 + oIdx)}.</strong> {opt}
                        </li>
                      ))}
                    </ul>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setRevealedMap((prev) => ({ ...prev, [idx]: !prev[idx] }))
                    }
                    className="mt-3 text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    {isOpen ? 'Hide Suggested Answer' : 'Show Suggested Answer'}
                  </button>

                  {isOpen && (
                    <div className="mt-2 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                      <p>
                        <strong className="text-slate-900">Suggested Answer:</strong>{' '}
                        {q.suggested_answer}
                      </p>
                      <p className="mt-1">
                        <strong className="text-slate-900">Explanation:</strong>{' '}
                        {q.explanation}
                      </p>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

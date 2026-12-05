import { useEffect, useState } from 'react'
import {
  generateDocumentNotes,
  getDocumentNotes,
} from '../../services/api'

const MODE_OPTIONS = [
  { id: 'short', label: 'Short Notes' },
  { id: 'detailed', label: 'Detailed Notes' },
  { id: 'exam_focused', label: 'Exam Oriented' },
]

function formatNotesAsText(record) {
  const c = record?.content || {}
  const lines = [c.title || 'Study Notes', '']

  if (c.topic_explanations?.length) {
    lines.push('Topic Explanations:')
    c.topic_explanations.forEach((sec) => {
      lines.push(`## ${sec.topic}`, sec.explanation)
      if (sec.step_by_step?.length) {
        sec.step_by_step.forEach((s, i) => lines.push(`  ${i + 1}. ${s}`))
      }
      if (sec.page_references?.length) {
        lines.push(`  (Pages: ${sec.page_references.join(', ')})`)
      }
      lines.push('')
    })
  }

  if (c.important_definitions?.length) {
    lines.push('Definitions:')
    c.important_definitions.forEach((d) => lines.push(`- ${d.term}: ${d.definition}`))
    lines.push('')
  }

  if (c.formulas?.length) {
    lines.push('Formulas:', ...c.formulas.map((f) => `- ${f}`), '')
  }

  if (c.examples?.length) {
    lines.push('Examples:', ...c.examples.map((e) => `- ${e}`), '')
  }

  if (c.revision_points?.length) {
    lines.push('Revision Points:', ...c.revision_points.map((r) => `- ${r}`), '')
  }

  if (c.exam_prep_notes?.length) {
    lines.push('Exam Prep Notes:', ...c.exam_prep_notes.map((p) => `- ${p}`))
  }

  return lines.join('\n')
}

export function AINotesPanel({
  documentItem,
  aiEnabled,
  consentConfirmed,
  onRequireConsent,
}) {
  const [mode, setMode] = useState('detailed')
  const [savedList, setSavedList] = useState([])
  const [selectedIndex, setSelectedIndex] = useState(0)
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
        const items = await getDocumentNotes(documentItem.id)
        if (!cancelled) {
          setSavedList(Array.isArray(items) ? items : [])
          setSelectedIndex(0)
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Unable to load saved study notes.')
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

  async function handleGenerate() {
    if (!consentConfirmed) {
      onRequireConsent()
      return
    }

    setGenerating(true)
    setError('')
    setCopied(false)

    try {
      const created = await generateDocumentNotes(documentItem.id, {
        mode,
        consent_confirmed: true,
      })
      setSavedList((prev) => [created, ...prev])
      setSelectedIndex(0)
    } catch (err) {
      setError(err.message || 'Unable to generate study notes.')
    } finally {
      setGenerating(false)
    }
  }

  async function handleCopy(record) {
    try {
      await navigator.clipboard.writeText(formatNotesAsText(record))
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex flex-wrap items-center gap-2">
          {MODE_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setMode(option.id)}
              disabled={generating}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                mode === option.id
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={generating || !aiEnabled}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {generating
            ? 'Generating Notes...'
            : savedList.length > 0
              ? 'Regenerate Notes'
              : 'Generate Notes'}
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {loadingSaved ? (
        <p className="py-8 text-center text-sm text-slate-500">Loading saved study notes...</p>
      ) : !activeRecord ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-slate-800">No study notes generated yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Generate structured notes with definitions, formulas, examples, and revision points.
          </p>
        </div>
      ) : (
        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {content?.title || 'Study Notes'}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Version {activeRecord.version} · Mode: {activeRecord.options?.mode?.replace('_', ' ')}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {savedList.length > 1 && (
                <select
                  value={selectedIndex}
                  onChange={(e) => setSelectedIndex(Number(e.target.value))}
                  aria-label="Select notes version"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                >
                  {savedList.map((item, idx) => (
                    <option key={item.id} value={idx}>
                      v{item.version} ({item.options?.mode})
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => handleCopy(activeRecord)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>
          </div>

          {content?.topic_explanations?.length > 0 && (
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wide text-indigo-600">
                Topic-Wise Explanations
              </h4>
              {content.topic_explanations.map((sec, idx) => (
                <div key={idx} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h5 className="text-sm font-bold text-slate-900">{sec.topic}</h5>
                    {sec.page_references?.length > 0 && (
                      <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        Pages {sec.page_references.join(', ')}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                    {sec.explanation}
                  </p>
                  {sec.step_by_step?.length > 0 && (
                    <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-slate-600">
                      {sec.step_by_step.map((step, sIdx) => (
                        <li key={sIdx}>{step}</li>
                      ))}
                    </ol>
                  )}
                </div>
              ))}
            </div>
          )}

          {content?.important_definitions?.length > 0 && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wide text-indigo-600">
                Important Definitions
              </h4>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {content.important_definitions.map((def, idx) => (
                  <div key={idx} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                    <p className="text-xs font-bold text-slate-900">{def.term}</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{def.definition}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {content?.formulas?.length > 0 && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wide text-indigo-600">Formulas</h4>
              <ul className="mt-2 space-y-1.5 rounded-xl bg-indigo-50/70 p-3 text-xs font-medium text-indigo-900">
                {content.formulas.map((formula, idx) => (
                  <li key={idx}>{formula}</li>
                ))}
              </ul>
            </div>
          )}

          {content?.examples?.length > 0 && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wide text-indigo-600">Examples</h4>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                {content.examples.map((ex, idx) => (
                  <li key={idx}>{ex}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {content?.revision_points?.length > 0 && (
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                <h4 className="text-xs font-bold uppercase tracking-wide text-indigo-600">
                  Revision Points
                </h4>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700">
                  {content.revision_points.map((pt, idx) => (
                    <li key={idx}>{pt}</li>
                  ))}
                </ul>
              </div>
            )}

            {content?.exam_prep_notes?.length > 0 && (
              <div className="rounded-xl border border-slate-100 bg-amber-50/60 p-4">
                <h4 className="text-xs font-bold uppercase tracking-wide text-amber-800">
                  Exam Prep Notes
                </h4>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-amber-900">
                  {content.exam_prep_notes.map((pt, idx) => (
                    <li key={idx}>{pt}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

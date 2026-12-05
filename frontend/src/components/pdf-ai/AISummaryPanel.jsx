import { useEffect, useState } from 'react'
import {
  generateDocumentSummary,
  getDocumentSummaries,
} from '../../services/api'

const MODE_OPTIONS = [
  { id: 'short', label: 'Short' },
  { id: 'detailed', label: 'Detailed' },
  { id: 'exam_focused', label: 'Exam Focused' },
]

function formatSummaryAsText(record) {
  const content = record?.content || {}
  const lines = [
    content.title || 'PDF Summary',
    '',
    'Overview:',
    content.overview || '',
    '',
    'Main Topics:',
    ...(content.main_topics || []).map((t) => `- ${t}`),
    '',
    'Important Concepts:',
    ...(content.important_concepts || []).map(
      (c) => `- ${c.term}: ${c.explanation}`,
    ),
    '',
    'Key Takeaways:',
    ...(content.key_takeaways || []).map((k) => `- ${k}`),
  ]

  if (record?.cited_pages?.length) {
    lines.push('', `Source Pages: ${record.cited_pages.join(', ')}`)
  }
  return lines.join('\n')
}

export function AISummaryPanel({
  documentItem,
  aiEnabled,
  consentConfirmed,
  onRequireConsent,
}) {
  const [mode, setMode] = useState('short')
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
        const items = await getDocumentSummaries(documentItem.id)
        if (!cancelled) {
          setSavedList(Array.isArray(items) ? items : [])
          setSelectedIndex(0)
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Unable to load saved summaries.')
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
      const created = await generateDocumentSummary(documentItem.id, {
        mode,
        consent_confirmed: true,
      })
      setSavedList((prev) => [created, ...prev])
      setSelectedIndex(0)
    } catch (err) {
      setError(err.message || 'Unable to generate summary.')
    } finally {
      setGenerating(false)
    }
  }

  async function handleCopy(record) {
    try {
      await navigator.clipboard.writeText(formatSummaryAsText(record))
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
            ? 'Generating Summary...'
            : savedList.length > 0
              ? 'Regenerate Summary'
              : 'Generate Summary'}
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {loadingSaved ? (
        <p className="py-8 text-center text-sm text-slate-500">Loading saved summaries...</p>
      ) : !activeRecord ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-slate-800">No summary generated yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Choose a mode above, confirm the consent box, and generate a grounded PDF summary.
          </p>
        </div>
      ) : (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {content?.title || 'Document Summary'}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Mode: <strong className="capitalize">{activeRecord.options?.mode?.replace('_', ' ')}</strong>
                {' · '}Version {activeRecord.version}
                {' · '}Model: {activeRecord.model}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {savedList.length > 1 && (
                <select
                  value={selectedIndex}
                  onChange={(e) => setSelectedIndex(Number(e.target.value))}
                  aria-label="Select summary version"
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

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wide text-indigo-600">Overview</h4>
            <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
              {content?.overview}
            </p>
          </div>

          {content?.main_topics?.length > 0 && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wide text-indigo-600">Main Topics</h4>
              <div className="mt-2 flex flex-wrap gap-2">
                {content.main_topics.map((topic, idx) => (
                  <span
                    key={`${topic}-${idx}`}
                    className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700"
                  >
                    {topic}
                  </span>
                ))}
              </div>
            </div>
          )}

          {content?.important_concepts?.length > 0 && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wide text-indigo-600">
                Important Concepts
              </h4>
              <ul className="mt-2 space-y-2">
                {content.important_concepts.map((item, idx) => (
                  <li key={`${item.term}-${idx}`} className="rounded-xl bg-slate-50 p-3 text-sm">
                    <p className="font-semibold text-slate-900">{item.term}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                      {item.explanation}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {content?.key_takeaways?.length > 0 && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wide text-indigo-600">
                Key Takeaways
              </h4>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                {content.key_takeaways.map((point, idx) => (
                  <li key={idx}>{point}</li>
                ))}
              </ul>
            </div>
          )}

          {activeRecord.cited_pages?.length > 0 && (
            <div className="border-t border-slate-100 pt-3">
              <span className="text-xs font-semibold text-slate-500">
                Source Pages:{' '}
              </span>
              {activeRecord.cited_pages.map((page) => (
                <span
                  key={page}
                  className="mr-1.5 inline-block rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700"
                >
                  Page {page}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

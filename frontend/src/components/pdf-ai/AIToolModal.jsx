import { useState } from 'react'
import { AINotesPanel } from './AINotesPanel'
import { AIPDFChatPanel } from './AIPDFChatPanel'
import { AIQuestionsPanel } from './AIQuestionsPanel'
import { AISummaryPanel } from './AISummaryPanel'

const TABS = [
  { id: 'summary', label: '✨ AI Summary' },
  { id: 'notes', label: '📝 Study Notes' },
  { id: 'questions', label: '📋 Important Questions' },
  { id: 'chat', label: '💬 Chat with PDF' },
]

export function AIToolModal({
  documentItem,
  initialTab = 'summary',
  aiStatus,
  onClose,
}) {
  const [activeTab, setActiveTab] = useState(initialTab)
  const [consentConfirmed, setConsentConfirmed] = useState(false)
  const [consentWarning, setConsentWarning] = useState(false)

  const aiEnabled = Boolean(aiStatus?.enabled)

  function handleRequireConsent() {
    setConsentWarning(true)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-tool-modal-title"
        className="flex max-h-[92vh] w-full max-w-5xl flex-col rounded-2xl bg-white shadow-xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <h2
              id="ai-tool-modal-title"
              className="truncate text-lg font-bold text-slate-900"
            >
              {documentItem.original_filename}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {documentItem.page_count != null
                ? `${documentItem.page_count} pages`
                : 'Extracted PDF'}
              {' · '}
              Provider: {aiStatus?.provider || 'gemini'} ({aiStatus?.model || 'configurable'})
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
          >
            Close
          </button>
        </div>

        {/* Tab Bar */}
        <div className="flex flex-wrap gap-2 border-b border-slate-100 bg-slate-50/70 px-6 py-3">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === tab.id
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-6">
          {!aiEnabled && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900">
              <strong>AI Service Disabled:</strong> External AI generation is currently turned off
              (<code className="rounded bg-amber-100 px-1">AI_ENABLED=false</code>). You can still
              browse previously saved study materials below.
            </div>
          )}

          {/* Explicit Privacy & Consent Notice */}
          <label
            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-xs leading-relaxed transition ${
              consentWarning && !consentConfirmed
                ? 'border-red-300 bg-red-50 text-red-800'
                : 'border-indigo-100 bg-indigo-50/60 text-slate-700'
            }`}
          >
            <input
              type="checkbox"
              checked={consentConfirmed}
              onChange={(e) => {
                setConsentConfirmed(e.target.checked)
                if (e.target.checked) setConsentWarning(false)
              }}
              className="mt-0.5 h-4 w-4 shrink-0 accent-indigo-600"
            />
            <span>
              <strong>External AI Privacy Notice:</strong>{' '}
              {aiStatus?.privacy_notice ||
                'Document excerpts and prompts will be sent to the configured AI provider (Google Gemini). Do not process confidential personal data on free-tier API keys.'}
              {consentWarning && !consentConfirmed && (
                <span className="mt-1 block font-semibold text-red-700">
                  Please check this consent box before generating new AI content.
                </span>
              )}
            </span>
          </label>

          {activeTab === 'summary' && (
            <AISummaryPanel
              documentItem={documentItem}
              aiEnabled={aiEnabled}
              consentConfirmed={consentConfirmed}
              onRequireConsent={handleRequireConsent}
            />
          )}

          {activeTab === 'notes' && (
            <AINotesPanel
              documentItem={documentItem}
              aiEnabled={aiEnabled}
              consentConfirmed={consentConfirmed}
              onRequireConsent={handleRequireConsent}
            />
          )}

          {activeTab === 'questions' && (
            <AIQuestionsPanel
              documentItem={documentItem}
              aiEnabled={aiEnabled}
              consentConfirmed={consentConfirmed}
              onRequireConsent={handleRequireConsent}
            />
          )}

          {activeTab === 'chat' && (
            <AIPDFChatPanel
              documentItem={documentItem}
              aiEnabled={aiEnabled}
              consentConfirmed={consentConfirmed}
              onRequireConsent={handleRequireConsent}
            />
          )}
        </div>
      </div>
    </div>
  )
}

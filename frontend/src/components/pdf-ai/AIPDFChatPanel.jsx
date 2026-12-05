import { useEffect, useState } from 'react'
import {
  createDocumentChatSession,
  getDocumentChatMessages,
  getDocumentChatSessions,
  sendDocumentChatMessage,
} from '../../services/api'

export function AIPDFChatPanel({
  documentItem,
  aiEnabled,
  consentConfirmed,
  onRequireConsent,
}) {
  const [sessions, setSessions] = useState([])
  const [activeSessionId, setActiveSessionId] = useState(null)
  const [messages, setMessages] = useState([])
  const [inputText, setInputText] = useState('')
  const [loadingSessions, setLoadingSessions] = useState(true)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [lastFailedMessage, setLastFailedMessage] = useState('')

  useEffect(() => {
    let cancelled = false

    async function loadSessions() {
      setLoadingSessions(true)
      setError('')
      try {
        const list = await getDocumentChatSessions(documentItem.id)
        if (!cancelled) {
          const validList = Array.isArray(list) ? list : []
          setSessions(validList)
          setActiveSessionId(validList.length > 0 ? validList[0].id : null)
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Unable to load chat conversations.')
        }
      } finally {
        if (!cancelled) setLoadingSessions(false)
      }
    }

    loadSessions()
    return () => {
      cancelled = true
    }
  }, [documentItem.id])

  useEffect(() => {
    let cancelled = false

    async function loadMessages() {
      if (!activeSessionId) {
        setMessages([])
        return
      }
      setLoadingMessages(true)
      try {
        const data = await getDocumentChatMessages(documentItem.id, activeSessionId)
        if (!cancelled) {
          setMessages(Array.isArray(data?.messages) ? data.messages : [])
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Unable to load chat messages.')
        }
      } finally {
        if (!cancelled) setLoadingMessages(false)
      }
    }

    loadMessages()
    return () => {
      cancelled = true
    }
  }, [documentItem.id, activeSessionId])

  async function handleNewConversation() {
    setError('')
    try {
      const created = await createDocumentChatSession(
        documentItem.id,
        `Conversation ${sessions.length + 1}`,
      )
      setSessions((prev) => [created, ...prev])
      setActiveSessionId(created.id)
      setMessages([])
    } catch (err) {
      setError(err.message || 'Unable to create new conversation.')
    }
  }

  async function sendMessage(textToSend) {
    const trimmed = textToSend.trim()
    if (!trimmed || sending) return

    if (!consentConfirmed) {
      onRequireConsent()
      return
    }

    setSending(true)
    setError('')
    setLastFailedMessage('')

    try {
      const result = await sendDocumentChatMessage(documentItem.id, {
        session_id: activeSessionId,
        message: trimmed,
        consent_confirmed: true,
      })

      setSessions((prev) => {
        const withoutCurrent = prev.filter((s) => s.id !== result.session.id)
        return [result.session, ...withoutCurrent]
      })
      setActiveSessionId(result.session.id)
      setMessages((prev) => [...prev, result.user_message, result.assistant_message])
      setInputText('')
    } catch (err) {
      setLastFailedMessage(trimmed)
      setError(err.message || 'Unable to send message.')
    } finally {
      setSending(false)
    }
  }

  function handleSubmit(event) {
    event.preventDefault()
    sendMessage(inputText)
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Sessions list */}
      <aside className="rounded-xl border border-slate-200 bg-slate-50 p-3 lg:col-span-4">
        <div className="flex items-center justify-between gap-2 pb-3">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
            Conversations
          </h3>
          <button
            type="button"
            onClick={handleNewConversation}
            disabled={sending}
            className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            + New
          </button>
        </div>

        {loadingSessions ? (
          <p className="py-4 text-xs text-slate-400">Loading chats...</p>
        ) : sessions.length === 0 ? (
          <p className="rounded-lg bg-white p-3 text-xs text-slate-500">
            Ask a question to start your first conversation for this PDF.
          </p>
        ) : (
          <ul className="max-h-72 space-y-1.5 overflow-y-auto">
            {sessions.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setActiveSessionId(s.id)}
                  className={`w-full rounded-lg px-3 py-2 text-left text-xs font-medium transition ${
                    s.id === activeSessionId
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <p className="truncate">{s.title}</p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      {/* Active chat */}
      <div className="flex flex-col rounded-xl border border-slate-200 bg-white lg:col-span-8">
        <div className="flex-1 space-y-3 overflow-y-auto p-4" style={{ minHeight: '280px', maxHeight: '380px' }}>
          {loadingMessages ? (
            <p className="py-10 text-center text-xs text-slate-400">Loading messages...</p>
          ) : messages.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-semibold text-slate-700">Ask anything about this PDF</p>
              <p className="mt-1 text-xs text-slate-400">
                Answers are grounded in relevant extracted pages and include page references.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user'
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                      isUser
                        ? 'bg-indigo-600 text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-800'
                    }`}
                  >
                    <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>

                    {!isUser && !msg.is_grounded && (
                      <span className="mt-2 inline-block rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        Not found in PDF
                      </span>
                    )}

                    {!isUser && msg.cited_pages?.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {msg.cited_pages.map((page) => (
                          <span
                            key={page}
                            className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700"
                          >
                            Page {page}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )
            })
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-500">
                Thinking based on relevant PDF pages...
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="mx-4 mb-2 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            <span>{error}</span>
            {lastFailedMessage && (
              <button
                type="button"
                onClick={() => sendMessage(lastFailedMessage)}
                className="shrink-0 font-semibold underline"
              >
                Retry
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex gap-2 border-t border-slate-100 p-3">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              aiEnabled
                ? 'Ask a question about this PDF...'
                : 'AI service is disabled (AI_ENABLED=false)'
            }
            disabled={sending || !aiEnabled}
            maxLength={2000}
            className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-800 outline-none focus:border-indigo-500 disabled:bg-slate-50"
          />
          <button
            type="submit"
            disabled={sending || !aiEnabled || !inputText.trim()}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Send
          </button>
        </form>
      </div>
    </div>
  )
}

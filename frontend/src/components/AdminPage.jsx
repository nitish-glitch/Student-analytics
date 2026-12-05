import { useEffect, useState } from 'react'
import {
  getAdminAuditLogs,
  getAdminOverview,
  getAdminStorageAudit,
  getAdminUsers,
  updateAdminUserStatus,
} from '../services/api'

function formatBytes(bytes) {
  const num = Number(bytes || 0)
  if (num < 1024) return `${num} B`
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`
  return `${(num / (1024 * 1024)).toFixed(2)} MB`
}

function formatDateTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function AdminPage({ currentAdminId }) {
  const [overview, setOverview] = useState(null)
  const [users, setUsers] = useState([])
  const [totalUsers, setTotalUsers] = useState(0)
  const [auditLogs, setAuditLogs] = useState([])
  const [storageAudit, setStorageAudit] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [reloadTick, setReloadTick] = useState(0)

  const [isLoading, setIsLoading] = useState(true)
  const [busyUserId, setBusyUserId] = useState(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [statusMessage, setStatusMessage] = useState('')

  useEffect(() => {
    let isMounted = true
    async function loadAdminData() {
      setIsLoading(true)
      setErrorMessage('')
      try {
        const [ov, userRes, logs, storageRes] = await Promise.all([
          getAdminOverview(),
          getAdminUsers({ limit: 50, offset: 0, search: searchQuery }),
          getAdminAuditLogs(50),
          getAdminStorageAudit(),
        ])
        if (!isMounted) return
        setOverview(ov)
        setUsers(Array.isArray(userRes?.users) ? userRes.users : [])
        setTotalUsers(userRes?.total ?? 0)
        setAuditLogs(Array.isArray(logs) ? logs : [])
        setStorageAudit(storageRes || null)
      } catch (err) {
        if (isMounted) {
          setErrorMessage(err.message || 'Unable to load admin metrics.')
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }
    loadAdminData()
    return () => {
      isMounted = false
    }
  }, [reloadTick, searchQuery])

  async function handleToggleUserStatus(user) {
    setBusyUserId(user.id)
    setErrorMessage('')
    setStatusMessage('')
    try {
      const updated = await updateAdminUserStatus(user.id, {
        is_active: !user.is_active,
        reason: user.is_active
          ? 'Deactivated by administrator'
          : 'Reactivated by administrator',
      })
      setStatusMessage(
        `Account ${updated.email} is now ${updated.is_active ? 'Active' : 'Inactive'}.`,
      )
      setReloadTick((prev) => prev + 1)
    } catch (err) {
      setErrorMessage(err.message || 'Failed to update account status.')
    } finally {
      setBusyUserId(null)
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white">
              Module 8 · Administration
            </span>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              Platform Governance &amp; System Health
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Role-gated operational overview displaying strictly aggregate usage, account status
              controls, and immutable audit logs—never private PDFs, chats, or secrets.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setReloadTick((prev) => prev + 1)}
            className="self-start rounded-2xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Refresh
          </button>
        </div>

        {overview && (
          <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">Accounts</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{overview.users_total}</p>
              <p className="mt-0.5 text-xs text-slate-600">
                {overview.users_active} active · {overview.users_inactive} inactive ·{' '}
                {overview.users_admin} admin
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">Academic Content</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {overview.documents_total + overview.pyq_papers_total}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                {overview.subjects_total} subjects · {overview.ai_outputs_total} AI outputs
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">Managed Storage</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {formatBytes(overview.total_storage_bytes)}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                {overview.quizzes_total} quizzes · {overview.roadmaps_total} roadmaps
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">System Health</p>
              <p className="mt-1 text-lg font-bold text-emerald-700">
                DB: {overview.database_status.toUpperCase()}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                AI: {overview.ai_service_status?.enabled ? 'Enabled' : 'Disabled'} (
                {overview.ai_service_status?.model})
              </p>
            </div>
          </div>
        )}

        {storageAudit && (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-700">
            <span className="font-semibold text-slate-900">Storage Audit (Dry-Run):</span>{' '}
            {storageAudit.orphaned_files?.length ?? 0} unreferenced disk file(s) (
            {formatBytes(storageAudit.total_reclaimable_bytes)}) ·{' '}
            {storageAudit.missing_document_records ?? 0} missing document file(s) ·{' '}
            {storageAudit.missing_pyq_records ?? 0} missing PYQ file(s). No files auto-deleted.
          </div>
        )}
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {errorMessage}
        </div>
      )}

      {statusMessage && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {statusMessage}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Account Directory */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Account Directory</h3>
              <p className="text-xs text-slate-500">{totalUsers} registered accounts</p>
            </div>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by name or email..."
              className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
            />
          </div>

          {isLoading ? (
            <p className="mt-6 text-sm text-slate-500">Loading directory...</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead>
                  <tr className="text-slate-500">
                    <th className="py-2 pr-3 font-semibold">User</th>
                    <th className="px-2 py-2 font-semibold">Role</th>
                    <th className="px-2 py-2 font-semibold">Status</th>
                    <th className="pl-2 py-2 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => {
                    const isSelf = u.id === currentAdminId
                    const busy = busyUserId === u.id
                    return (
                      <tr key={u.id}>
                        <td className="py-2.5 pr-3">
                          <p className="font-semibold text-slate-900">{u.full_name}</p>
                          <p className="text-[11px] text-slate-500">{u.email}</p>
                        </td>
                        <td className="px-2 py-2.5 uppercase text-slate-600">{u.role}</td>
                        <td className="px-2 py-2.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              u.is_active
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {u.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="pl-2 py-2.5 text-right">
                          <button
                            type="button"
                            disabled={isSelf || busy}
                            onClick={() => handleToggleUserStatus(u)}
                            className="rounded-xl border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {isSelf ? 'Current Admin' : u.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Audit Logs */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
          <h3 className="text-base font-bold text-slate-900">Recent Admin Audit Logs</h3>
          {auditLogs.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">
              No administrative actions logged yet.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {auditLogs.map((log) => (
                <li
                  key={log.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{log.action}</span>
                    <span className="text-[11px] text-slate-500">
                      {formatDateTime(log.created_at)}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-700">{log.summary}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">Actor: {log.actor_email}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}

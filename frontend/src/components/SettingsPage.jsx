import { useEffect, useState } from 'react'
import {
  changePassword,
  getUserSettings,
  updateStudentProfile,
  updateUserSettings,
} from '../services/api'

function formatBytes(bytes) {
  const num = Number(bytes || 0)
  if (num < 1024) return `${num} B`
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`
  return `${(num / (1024 * 1024)).toFixed(2)} MB`
}

export function SettingsPage({ student, onProfileUpdated }) {
  const [fullName, setFullName] = useState(student?.full_name || '')
  const [course, setCourse] = useState(student?.course || '')
  const [semester, setSemester] = useState(student?.semester || '')
  const [specialization, setSpecialization] = useState(student?.specialization || '')
  const [institution, setInstitution] = useState(student?.institution || '')

  const [preferences, setPreferences] = useState({
    email_notifications: true,
    study_reminders: true,
    ai_default_consent: false,
    preferred_ai_tone: 'balanced',
    privacy_show_activity: true,
    compact_dashboard: false,
  })
  const [storageUsage, setStorageUsage] = useState(null)
  const [aiStatus, setAiStatus] = useState(null)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [isLoading, setIsLoading] = useState(true)
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingPrefs, setSavingPrefs] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)
  const [feedback, setFeedback] = useState({ type: '', text: '' })

  useEffect(() => {
    let isMounted = true
    async function loadSettings() {
      setIsLoading(true)
      try {
        const res = await getUserSettings()
        if (!isMounted) return
        if (res?.preferences) {
          setPreferences({
            email_notifications: Boolean(res.preferences.email_notifications),
            study_reminders: Boolean(res.preferences.study_reminders),
            ai_default_consent: Boolean(res.preferences.ai_default_consent),
            preferred_ai_tone: res.preferences.preferred_ai_tone || 'balanced',
            privacy_show_activity: Boolean(res.preferences.privacy_show_activity),
            compact_dashboard: Boolean(res.preferences.compact_dashboard),
          })
        }
        setStorageUsage(res?.storage_usage || null)
        setAiStatus(res?.ai_service_status || null)
      } catch (err) {
        if (isMounted) {
          setFeedback({ type: 'error', text: err.message || 'Unable to load settings.' })
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }
    loadSettings()
    return () => {
      isMounted = false
    }
  }, [])

  async function handleSaveProfile(event) {
    event.preventDefault()
    if (!fullName.trim()) {
      setFeedback({ type: 'error', text: 'Full name cannot be empty.' })
      return
    }
    setSavingProfile(true)
    setFeedback({ type: '', text: '' })
    try {
      const updated = await updateStudentProfile({
        full_name: fullName.trim(),
        course: course.trim() || null,
        semester: semester.trim() || null,
        specialization: specialization.trim() || null,
        institution: institution.trim() || null,
      })
      if (onProfileUpdated) {
        onProfileUpdated(updated)
      }
      setFeedback({ type: 'success', text: 'Academic profile saved.' })
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to save profile.' })
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleSavePreferences(event) {
    event.preventDefault()
    setSavingPrefs(true)
    setFeedback({ type: '', text: '' })
    try {
      const res = await updateUserSettings(preferences)
      if (res?.preferences) {
        setPreferences({
          email_notifications: Boolean(res.preferences.email_notifications),
          study_reminders: Boolean(res.preferences.study_reminders),
          ai_default_consent: Boolean(res.preferences.ai_default_consent),
          preferred_ai_tone: res.preferences.preferred_ai_tone || 'balanced',
          privacy_show_activity: Boolean(res.preferences.privacy_show_activity),
          compact_dashboard: Boolean(res.preferences.compact_dashboard),
        })
      }
      setFeedback({ type: 'success', text: 'Notification, AI, and privacy preferences saved.' })
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to save preferences.' })
    } finally {
      setSavingPrefs(false)
    }
  }

  async function handleChangePassword(event) {
    event.preventDefault()
    if (newPassword.length < 8) {
      setFeedback({ type: 'error', text: 'New password must be at least 8 characters long.' })
      return
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ type: 'error', text: 'New password and confirmation do not match.' })
      return
    }
    setSavingPassword(true)
    setFeedback({ type: '', text: '' })
    try {
      const res = await changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setFeedback({ type: 'success', text: res?.message || 'Password updated successfully.' })
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to change password.' })
    } finally {
      setSavingPassword(false)
    }
  }

  if (isLoading) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center shadow-sm">
        <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
        <p className="text-sm font-medium text-slate-500">Loading settings...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <span className="inline-flex rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
          Module 7 · Settings &amp; Account Management
        </span>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          Account Preferences, Security &amp; Storage Usage
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Update academic details, rotate your password securely, manage AI &amp; notification preferences,
          and inspect your PDF storage quota.
        </p>
      </section>

      {feedback.text && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-2xl border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Academic Profile */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-6">
          <h3 className="text-base font-bold text-slate-900">Academic Account Profile</h3>
          <p className="mt-1 text-xs text-slate-500">Email: {student?.email}</p>

          <form onSubmit={handleSaveProfile} className="mt-4 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-600">Course</label>
                <input
                  type="text"
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  placeholder="B.Tech CSE"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600">Semester</label>
                <input
                  type="text"
                  value={semester}
                  onChange={(e) => setSemester(e.target.value)}
                  placeholder="Semester 6"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600">Specialization</label>
              <input
                type="text"
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                placeholder="AI & Machine Learning"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600">Institution</label>
              <input
                type="text"
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="rounded-2xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {savingProfile ? 'Saving...' : 'Save Profile Changes'}
            </button>
          </form>
        </section>

        {/* Preferences */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-6">
          <h3 className="text-base font-bold text-slate-900">
            Notifications, Privacy &amp; AI Preferences
          </h3>
          <form onSubmit={handleSavePreferences} className="mt-4 space-y-3.5">
            <label className="flex items-center justify-between rounded-2xl border border-slate-200 px-4 py-3 text-sm">
              <span>
                <span className="block font-semibold text-slate-800">Study Reminders</span>
                <span className="text-xs text-slate-500">Show milestone and quiz reminders in UI</span>
              </span>
              <input
                type="checkbox"
                checked={preferences.study_reminders}
                onChange={(e) =>
                  setPreferences((prev) => ({ ...prev, study_reminders: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
            </label>

            <label className="flex items-center justify-between rounded-2xl border border-slate-200 px-4 py-3 text-sm">
              <span>
                <span className="block font-semibold text-slate-800">Email Notifications</span>
                <span className="text-xs text-slate-500">Opt into account security notices</span>
              </span>
              <input
                type="checkbox"
                checked={preferences.email_notifications}
                onChange={(e) =>
                  setPreferences((prev) => ({ ...prev, email_notifications: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
            </label>

            <label className="flex items-center justify-between rounded-2xl border border-slate-200 px-4 py-3 text-sm">
              <span>
                <span className="block font-semibold text-slate-800">Show Recent Activity Feed</span>
                <span className="text-xs text-slate-500">Display study events on Analytics view</span>
              </span>
              <input
                type="checkbox"
                checked={preferences.privacy_show_activity}
                onChange={(e) =>
                  setPreferences((prev) => ({ ...prev, privacy_show_activity: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
            </label>

            <label className="flex items-center justify-between rounded-2xl border border-slate-200 px-4 py-3 text-sm">
              <span>
                <span className="block font-semibold text-slate-800">Default AI Consent Reminder</span>
                <span className="text-xs text-slate-500">Remember preference for consented AI runs</span>
              </span>
              <input
                type="checkbox"
                checked={preferences.ai_default_consent}
                onChange={(e) =>
                  setPreferences((prev) => ({ ...prev, ai_default_consent: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
            </label>

            <div>
              <label className="block text-xs font-semibold text-slate-600">
                Preferred Explanation Style
              </label>
              <select
                value={preferences.preferred_ai_tone}
                onChange={(e) =>
                  setPreferences((prev) => ({ ...prev, preferred_ai_tone: e.target.value }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              >
                <option value="concise">Concise (Key Bullet Points)</option>
                <option value="balanced">Balanced (Clear Academic Explanation)</option>
                <option value="detailed">Detailed (Step-by-Step Examples)</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={savingPrefs}
              className="rounded-2xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {savingPrefs ? 'Saving...' : 'Save Preferences'}
            </button>
          </form>
        </section>

        {/* Password Change */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-6">
          <h3 className="text-base font-bold text-slate-900">Security &amp; Password Change</h3>
          <p className="mt-1 text-xs text-slate-500">
            Changing your password requires verifying your current password first. Permanent self-service
            account deletion is disabled to protect academic history.
          </p>

          <form onSubmit={handleChangePassword} className="mt-4 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Current Password</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600">New Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>

            <button
              type="submit"
              disabled={savingPassword}
              className="rounded-2xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {savingPassword ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        </section>

        {/* Storage Usage & AI Status */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-6">
          <h3 className="text-base font-bold text-slate-900">Storage &amp; Platform Status</h3>

          {storageUsage && (
            <div className="mt-4 space-y-4">
              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700">
                  <span>Used: {formatBytes(storageUsage.total_bytes)}</span>
                  <span>Quota: {formatBytes(storageUsage.quota_bytes)}</span>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${storageUsage.usage_percentage}%` }}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {storageUsage.usage_percentage}% of your per-account PDF quota used
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-slate-500">Subject PDFs</p>
                  <p className="mt-1 font-bold text-slate-900">
                    {storageUsage.document_files_count} ({formatBytes(storageUsage.document_bytes)})
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-slate-500">PYQ Papers</p>
                  <p className="mt-1 font-bold text-slate-900">
                    {storageUsage.pyq_files_count} ({formatBytes(storageUsage.pyq_bytes)})
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-slate-500">Saved AI Outputs</p>
                  <p className="mt-1 font-bold text-slate-900">{storageUsage.ai_outputs_count}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-slate-500">Quizzes &amp; Roadmaps</p>
                  <p className="mt-1 font-bold text-slate-900">
                    {storageUsage.quizzes_count} / {storageUsage.roadmaps_count}
                  </p>
                </div>
              </div>
            </div>
          )}

          {aiStatus && (
            <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
              <p className="font-semibold text-slate-900">AI Service Configuration</p>
              <p className="mt-1">
                Live AI Generation:{' '}
                <span className="font-semibold">
                  {aiStatus.enabled ? 'Enabled' : 'Disabled (Fallback & Manual Mode Active)'}
                </span>
              </p>
              <p className="mt-0.5">
                Provider / Model: {aiStatus.provider} / {aiStatus.model}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

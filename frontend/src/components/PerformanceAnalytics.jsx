import { useEffect, useState } from 'react'
import { getAnalyticsDashboard } from '../services/api'
import { ProgressDonutChart, WeeklyTrendChart } from './dashboard/StudyProgressCharts'

function formatDateTime(value) {
  if (!value) return '—'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return '—'
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function PerformanceAnalytics() {
  const [data, setData] = useState(null)
  const [selectedRange, setSelectedRange] = useState('This Week')
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    let isMounted = true
    async function loadAnalytics() {
      setIsLoading(true)
      setErrorMessage('')
      try {
        const response = await getAnalyticsDashboard()
        if (isMounted) {
          setData(response)
        }
      } catch (err) {
        if (isMounted) {
          setErrorMessage(err.message || 'Unable to load performance analytics.')
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }
    loadAnalytics()
    return () => {
      isMounted = false
    }
  }, [reloadTick])

  function handleRefresh() {
    setReloadTick((prev) => prev + 1)
  }

  if (isLoading) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center shadow-sm">
        <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
        <p className="text-sm font-medium text-slate-500">Computing live analytics...</p>
      </div>
    )
  }

  if (errorMessage) {
    return (
      <div className="rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <p className="text-sm font-semibold text-rose-700">{errorMessage}</p>
        <button
          type="button"
          onClick={handleRefresh}
          className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          Retry
        </button>
      </div>
    )
  }

  const kpi = data?.kpi || {}
  const ranges = data?.progress_by_range || {}
  const currentRange = ranges[selectedRange] ||
    ranges['This Week'] || {
      overall_percent: 0,
      points: [],
    }
  const strongTopics = data?.strong_topics || []
  const weakTopics = data?.weak_topics || []
  const subjectBreakdown = data?.subject_breakdown || []
  const recentActivities = data?.recent_activities || []

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex rounded-full bg-cyan-50 px-3 py-1 text-xs font-semibold text-cyan-800">
              Module 6 · Performance Analytics
            </span>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              Real-Time Study Metrics &amp; Topic Diagnostics
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Every figure below is computed directly from your uploaded materials, assignments,
              quiz attempts, and career milestones—never simulated.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            className="self-start rounded-2xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Refresh Stats
          </button>
        </div>

        {/* Summary Metric Cards */}
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs font-medium text-slate-500">Subjects &amp; PDFs</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{kpi.subjects_count ?? 0}</p>
            <p className="mt-0.5 text-xs text-slate-600">
              {kpi.documents_count ?? 0} PDFs ({kpi.extracted_documents_count ?? 0} extracted)
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs font-medium text-slate-500">Quizzes Taken</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{kpi.quizzes_taken_count ?? 0}</p>
            <p className="mt-0.5 text-xs text-slate-600">{kpi.quizzes_count ?? 0} quizzes saved</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs font-medium text-slate-500">Average Quiz Score</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">
              {kpi.average_quiz_score != null ? `${kpi.average_quiz_score}%` : '—'}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              {kpi.quizzes_taken_count ? 'Across scored attempts' : 'No attempts recorded yet'}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs font-medium text-slate-500">Study Streak</p>
            <p className="mt-1 text-2xl font-bold text-orange-600">
              {kpi.study_streak_days ?? 0} {kpi.study_streak_days === 1 ? 'Day' : 'Days'}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              {kpi.assignments_count ?? 0} assignments · {kpi.pyq_papers_count ?? 0} PYQs
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs font-medium text-slate-500">Career Milestones</p>
            <p className="mt-1 text-2xl font-bold text-indigo-700">
              {kpi.career_completion_percentage ?? 0}%
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              {kpi.completed_milestones ?? 0}/{kpi.total_milestones ?? 0} completed
            </p>
          </div>
        </div>
      </section>

      {/* Activity Chart & Insights */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Study Activity Trend</h3>
              <p className="text-xs text-slate-500">
                Normalized activity cadence across saved records and attempts
              </p>
            </div>
            <select
              value={selectedRange}
              onChange={(e) => setSelectedRange(e.target.value)}
              aria-label="Analytics timeframe"
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
            >
              {Object.keys(ranges).map((rangeName) => (
                <option key={rangeName} value={rangeName}>
                  {rangeName}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
            <ProgressDonutChart percent={currentRange.overall_percent ?? 0} />
            <div className="w-full min-w-0 flex-1">
              <WeeklyTrendChart points={currentRange.points || []} />
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
          <h3 className="text-base font-bold text-slate-900">Data-Grounded Observations</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Generated strictly from your recorded quiz scores, documents, and milestones.
          </p>
          <ul className="mt-4 space-y-2.5">
            {(data?.insights || []).map((item) => (
              <li
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-700"
              >
                {item.text}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Strong vs Weak Topics */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-base font-bold text-slate-900">Strong Topics (70%+)</h3>
          {strongTopics.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">
              Complete practice quizzes to see your strongest syllabus topics here.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {strongTopics.map((topic) => (
                <div key={topic.topic_tag} className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold text-slate-800">
                    <span>{topic.topic_tag}</span>
                    <span className="text-emerald-700">
                      {topic.accuracy_percentage}% ({topic.correct_count}/{topic.total_answered})
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${topic.accuracy_percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-base font-bold text-slate-900">Topics Needing Revision (&lt; 70%)</h3>
          {weakTopics.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">
              No weak quiz topics recorded yet. Missed quiz questions automatically highlight topics to revisit.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {weakTopics.map((topic) => (
                <div key={topic.topic_tag} className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold text-slate-800">
                    <span>{topic.topic_tag}</span>
                    <span className="text-rose-700">
                      {topic.accuracy_percentage}% ({topic.correct_count}/{topic.total_answered})
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-amber-500"
                      style={{ width: `${Math.max(4, topic.accuracy_percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Subject Breakdown & Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
          <h3 className="text-base font-bold text-slate-900">Subject-Wise Activity</h3>
          {subjectBreakdown.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">
              No subjects created yet. Create subjects in Subject Workspace to track per-subject resources and quiz scores.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead>
                  <tr className="text-slate-500">
                    <th className="py-2 pr-3 font-semibold">Subject</th>
                    <th className="px-2 py-2 font-semibold">PDFs</th>
                    <th className="px-2 py-2 font-semibold">Assignments</th>
                    <th className="px-2 py-2 font-semibold">Attempts</th>
                    <th className="pl-2 py-2 font-semibold">Avg Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {subjectBreakdown.map((row) => (
                    <tr key={row.subject_id}>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-slate-900">{row.subject_name}</p>
                        <p className="text-[11px] text-slate-500">{row.subject_code}</p>
                      </td>
                      <td className="px-2 py-2.5 text-slate-700">{row.documents_count}</td>
                      <td className="px-2 py-2.5 text-slate-700">{row.assignments_count}</td>
                      <td className="px-2 py-2.5 text-slate-700">{row.attempts_count}</td>
                      <td className="pl-2 py-2.5 font-semibold text-slate-900">
                        {row.average_score != null ? `${row.average_score}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
          <h3 className="text-base font-bold text-slate-900">Recent Recorded Activity</h3>
          {recentActivities.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">
              No study events recorded yet.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {recentActivities.map((item, idx) => (
                <li
                  key={`${item.activity_type}-${idx}`}
                  className="rounded-2xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900">{item.title}</p>
                    <span className="shrink-0 text-[11px] text-slate-500">
                      {formatDateTime(item.timestamp)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{item.detail}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}

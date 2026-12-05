
import { useState } from 'react'
import { Icon } from '../Icons'

import {
  HeroRobotIllustration,
  TargetBullseyeIllustration,
} from './EduIllustrations'

import {
  ProgressDonutChart,
  WeeklyTrendChart,
} from './StudyProgressCharts'

function matchesSearch(query, fields) {
  if (!query) return true

  return fields.some((field) =>
    field.toLowerCase().includes(query)
  )
}

export function Dashboard({
  profile,
  stats,
  quickTools,
  subjects,
  progressByRange,
  insights,
  searchQuery,
  onNavigate,
}) {
  const [selectedRange, setSelectedRange] =
    useState('This Week')

  const query = searchQuery.trim().toLowerCase()

  const filteredTools = quickTools.filter((tool) =>
    matchesSearch(query, [tool.title])
  )

  const filteredSubjects = subjects.filter((sub) =>
    matchesSearch(query, [sub.code, sub.name])
  )

  const filteredInsights = insights.filter((item) =>
    matchesSearch(query, [item.text])
  )

  const progressData =
    progressByRange[selectedRange] ??
    progressByRange['This Week']

  return (
    <div className="space-y-5">

      {/* Hero Welcome Banner */}

      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#4345E6] via-[#4D3CE0] to-[#6B21A8] px-6 py-6 text-white shadow-md shadow-indigo-950/10 sm:px-8 sm:py-7">

        <div className="pointer-events-none absolute -top-16 right-28 h-48 w-48 rounded-full bg-white/10 blur-2xl" />

        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-44 w-44 rounded-full bg-indigo-300/15 blur-2xl" />

        <div className="relative flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">

          <div className="max-w-xl">

            <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">
              Welcome back, {profile.firstName}! 👋
            </h1>

            <p className="mt-2 text-sm text-indigo-100 sm:text-[15px]">
              Study smarter with AI-powered tools and achieve
              your goals.
            </p>

            <button
              type="button"
              onClick={() => onNavigate('ai-pdf-assistant')}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white/20 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/25 backdrop-blur-xs transition hover:bg-white/30"
            >
              <span>Explore Features</span>
              <Icon name="arrowRight" size={16} />
            </button>

          </div>

          <div className="hidden sm:block">
            <HeroRobotIllustration />
          </div>

        </div>
      </section>

      {/* KPI Statistics Cards */}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

        {stats.map((stat) => (

          <div
            key={stat.id}
            className="flex items-center gap-4 rounded-2xl border border-slate-200/70 bg-white px-5 py-4 shadow-xs transition hover:shadow-sm"
          >

            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${stat.iconWrapClass}`}
            >
              <Icon name={stat.icon} size={22} />
            </div>

            <div>
              <p className="text-xs font-medium text-slate-500">
                {stat.label}
              </p>

              <p className="mt-0.5 text-xl font-bold text-slate-900">
                {stat.value}
              </p>
            </div>

          </div>

        ))}

      </section>

      {/* Quick Tools and Your Subjects */}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">

        {/* Quick Tools */}

        <section className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-xs lg:col-span-6">

          <div>

            <h2 className="text-[17px] font-bold text-slate-900">
              Quick Tools
            </h2>

            <p className="mt-0.5 text-xs text-slate-500">
              Jump into any feature instantly
            </p>

          </div>

          {filteredTools.length === 0 ? (

            <p className="mt-4 rounded-xl bg-slate-50 py-8 text-center text-sm text-slate-400">
              No tools match your search.
            </p>

          ) : (

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">

              {filteredTools.map((tool) => (

                <button
                  key={tool.id}
                  type="button"
                  onClick={() => onNavigate(tool.targetPage)}
                  className={`flex flex-col items-center justify-center rounded-2xl px-3 py-4 text-center transition ${tool.cardClass}`}
                >

                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl shadow-xs ${tool.iconClass}`}
                  >
                    <Icon name={tool.icon} size={19} />
                  </div>

                  <span className="mt-2.5 text-xs font-semibold leading-snug text-slate-800">
                    {tool.title}
                  </span>

                </button>

              ))}

            </div>

          )}

        </section>

        {/* Your Subjects */}

        <section className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-xs lg:col-span-6">

          <div className="flex items-start justify-between gap-3">

            <div>

              <h2 className="text-[17px] font-bold text-slate-900">
                Your Subjects
              </h2>

              <p className="mt-0.5 text-xs text-slate-500">
                Manage your subject files and resources
              </p>

            </div>

            <button
              type="button"
              onClick={() => onNavigate('subject-workspace')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >

              <span>View All</span>
              <Icon name="arrowRight" size={14} />

            </button>

          </div>

          {/* No subjects have been added */}

          {subjects.length === 0 ? (

            <div className="mt-4 flex flex-col items-center justify-center rounded-2xl bg-slate-50 px-5 py-7 text-center">

              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                <Icon name="folder" size={28} />
              </div>

              <h3 className="text-sm font-bold text-slate-800">
                No subjects added yet
              </h3>

              <p className="mt-2 max-w-xs text-xs leading-5 text-slate-500">
                Add your first subject to organize your
                study materials and start learning.
              </p>

              <button
                type="button"
                onClick={() =>
                  onNavigate('subject-workspace')
                }
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
              >

                Add Subjects
                <Icon name="arrowRight" size={15} />

              </button>

            </div>

          ) : filteredSubjects.length === 0 ? (

            /* Subjects exist, but search has no results */

            <p className="mt-4 rounded-xl bg-slate-50 py-8 text-center text-sm text-slate-400">
              No subjects match your search.
            </p>

          ) : (

            /* Display available subjects */

            <ul className="mt-4 divide-y divide-slate-100">

              {filteredSubjects.map((subject) => (

                <li
                  key={subject.id}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-1"
                >

                  <div className="flex min-w-0 items-center gap-3">

                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${subject.badgeClass}`}
                    >
                      {subject.code}
                    </span>

                    <div className="min-w-0">

                      <p className="truncate text-sm font-semibold text-slate-900">
                        {subject.name}
                      </p>

                      <p className="text-[11px] text-slate-400">
                        {typeof subject.filesCount === 'number'
                          ? subject.filesCount === 1
                            ? '1 file'
                            : `${subject.filesCount} files`
                          : 'File count unavailable'}
                        {' · '}
                        Last accessed: {subject.lastAccessed}
                      </p>

                    </div>

                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onNavigate('subject-workspace')
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-100"
                  >

                    <span>Open</span>
                    <Icon name="arrowRight" size={13} />

                  </button>

                </li>

              ))}

            </ul>

          )}

        </section>

      </div>

      {/* Study Progress and AI Insights */}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">

        {/* Your Study Progress */}

        <section className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-xs lg:col-span-6">

          <div className="flex flex-wrap items-start justify-between gap-3">

            <div>

              <h2 className="text-[17px] font-bold text-slate-900">
                Your Study Progress
              </h2>

              <p className="mt-0.5 text-xs text-slate-500">
                Track your performance and growth
              </p>

            </div>

            <div className="relative">

              <select
                value={selectedRange}
                onChange={(event) =>
                  setSelectedRange(event.target.value)
                }
                aria-label="Select study progress timeframe"
                className="appearance-none rounded-lg border border-slate-200 bg-white py-1.5 pr-8 pl-3 text-xs font-semibold text-slate-700 shadow-2xs focus:border-indigo-500 focus:outline-none"
              >

                {Object.keys(progressByRange).map((range) => (

                  <option key={range} value={range}>
                    {range}
                  </option>

                ))}

              </select>

              <Icon
                name="chevronDown"
                size={14}
                className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-500"
              />

            </div>

          </div>

          <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">

            <div className="shrink-0">

              <ProgressDonutChart
                percent={progressData.overallPercent}
              />

            </div>

            <div className="w-full min-w-0 flex-1">

              <WeeklyTrendChart
                points={progressData.points}
              />

            </div>

          </div>

        </section>

        {/* AI Insights */}

        <section className="relative overflow-hidden rounded-2xl border border-slate-200/70 bg-gradient-to-br from-white via-white to-indigo-50/60 p-5 shadow-xs lg:col-span-6">

          <div className="flex h-full flex-col justify-between gap-4 sm:flex-row sm:items-end">

            <div className="flex-1">

              <h2 className="text-[17px] font-bold text-slate-900">
                AI Insights
              </h2>

              <p className="mt-0.5 text-xs text-slate-500">
                Key insights to improve your learning
              </p>

              {filteredInsights.length === 0 ? (

                <p className="mt-4 rounded-xl bg-slate-50 py-6 text-center text-sm text-slate-400">
                  {query
                    ? 'No insights match your search.'
                    : 'No learning insights yet.'}
                </p>

              ) : (

                <ul className="mt-4 space-y-3">

                  {filteredInsights.map((insight) => (

                    <li
                      key={insight.id}
                      className="flex items-center gap-3"
                    >

                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-500">
                        <Icon name="bulb" size={15} />
                      </span>

                      <span className="flex items-center gap-1.5 text-sm font-medium text-slate-700">

                        <Icon
                          name="check"
                          size={14}
                          className="shrink-0 text-emerald-500"
                        />

                        <span>{insight.text}</span>

                      </span>

                    </li>

                  ))}

                </ul>

              )}

            </div>

            <div className="flex shrink-0 flex-row items-center justify-between gap-4 sm:flex-col sm:items-end">

              <TargetBullseyeIllustration />

              <button
                type="button"
                onClick={() =>
                  onNavigate('performance-analytics')
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700"
              >

                <span>View Details</span>
                <Icon name="arrowRight" size={14} />

              </button>

            </div>

          </div>

        </section>

      </div>

    </div>
  )
}

import { useEffect, useState } from 'react'
import {
  deleteCareerRoadmap,
  generateCareerRoadmap,
  getCareerRoadmap,
  getCareerRoadmaps,
  getCareerRoles,
  toggleRoadmapMilestone,
} from '../services/api'

const STAGE_STYLES = {
  foundation: {
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
    label: 'Stage 1 · Foundation',
  },
  intermediate: {
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    label: 'Stage 2 · Intermediate',
  },
  advanced: {
    badge: 'bg-violet-50 text-violet-700 border-violet-200',
    label: 'Stage 3 · Advanced',
  },
  projects: {
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    label: 'Stage 4 · Projects & Interviews',
  },
}

const MILESTONE_TYPE_BADGES = {
  skill: 'bg-slate-100 text-slate-700',
  coursework: 'bg-sky-50 text-sky-700',
  project: 'bg-emerald-50 text-emerald-700',
  interview: 'bg-amber-50 text-amber-700',
}

function parseCommaTags(rawText) {
  return rawText
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

export function CareerRoadmap() {
  const [roles, setRoles] = useState([])
  const [roadmaps, setRoadmaps] = useState([])
  const [selectedRoadmap, setSelectedRoadmap] = useState(null)

  const [targetRole, setTargetRole] = useState('AI / Machine Learning Engineer')
  const [careerGoal, setCareerGoal] = useState('')
  const [interestsInput, setInterestsInput] = useState('')
  const [skillsInput, setSkillsInput] = useState('Python, SQL')
  const [consentConfirmed, setConsentConfirmed] = useState(false)

  const [isLoading, setIsLoading] = useState(true)
  const [isGenerating, setIsGenerating] = useState(false)
  const [updatingMilestoneId, setUpdatingMilestoneId] = useState(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [statusMessage, setStatusMessage] = useState('')

  useEffect(() => {
    let isMounted = true
    async function loadInitialData() {
      setIsLoading(true)
      setErrorMessage('')
      try {
        const [roleList, roadmapList] = await Promise.all([
          getCareerRoles(),
          getCareerRoadmaps(),
        ])
        if (!isMounted) return
        setRoles(Array.isArray(roleList) ? roleList : [])
        const summaries = Array.isArray(roadmapList) ? roadmapList : []
        setRoadmaps(summaries)
        if (summaries.length > 0) {
          const detail = await getCareerRoadmap(summaries[0].id)
          if (isMounted) {
            setSelectedRoadmap(detail)
          }
        }
      } catch (err) {
        if (isMounted) {
          setErrorMessage(err.message || 'Unable to load career roadmap workspace.')
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }
    loadInitialData()
    return () => {
      isMounted = false
    }
  }, [])

  function applyRoleTemplate(role) {
    setTargetRole(role.target_role)
    if (!careerGoal.trim()) {
      setCareerGoal(`Prepare for internships and placements as a ${role.target_role}`)
    }
  }

  async function handleSelectRoadmap(roadmapId) {
    setErrorMessage('')
    setStatusMessage('')
    try {
      const detail = await getCareerRoadmap(roadmapId)
      setSelectedRoadmap(detail)
    } catch (err) {
      setErrorMessage(err.message || 'Unable to load saved roadmap.')
    }
  }

  async function handleGenerateRoadmap(event) {
    event.preventDefault()
    if (!targetRole.trim() || !careerGoal.trim()) {
      setErrorMessage('Please enter both a target role and a career goal.')
      return
    }
    setIsGenerating(true)
    setErrorMessage('')
    setStatusMessage('')
    try {
      const created = await generateCareerRoadmap({
        target_role: targetRole.trim(),
        career_goal: careerGoal.trim(),
        interests: parseCommaTags(interestsInput),
        existing_skills: parseCommaTags(skillsInput),
        consent_confirmed: consentConfirmed,
      })
      setSelectedRoadmap(created)
      const updatedList = await getCareerRoadmaps()
      setRoadmaps(Array.isArray(updatedList) ? updatedList : [])
      setStatusMessage(`Created personalized roadmap for ${created.target_role}.`)
    } catch (err) {
      setErrorMessage(err.message || 'Failed to generate career roadmap.')
    } finally {
      setIsGenerating(false)
    }
  }

  async function handleToggleMilestone(milestone) {
    setUpdatingMilestoneId(milestone.id)
    setErrorMessage('')
    try {
      const updatedDetail = await toggleRoadmapMilestone(milestone.id, !milestone.is_completed)
      setSelectedRoadmap(updatedDetail)
      setRoadmaps((prev) =>
        prev.map((item) =>
          item.id === updatedDetail.id
            ? {
                ...item,
                completed_milestones: updatedDetail.completed_milestones,
                total_milestones: updatedDetail.total_milestones,
                completion_percentage: updatedDetail.completion_percentage,
                updated_at: updatedDetail.updated_at,
              }
            : item,
        ),
      )
    } catch (err) {
      setErrorMessage(err.message || 'Failed to update milestone progress.')
    } finally {
      setUpdatingMilestoneId(null)
    }
  }

  async function handleDeleteRoadmap(roadmapId) {
    setErrorMessage('')
    setStatusMessage('')
    try {
      await deleteCareerRoadmap(roadmapId)
      const remaining = roadmaps.filter((item) => item.id !== roadmapId)
      setRoadmaps(remaining)
      if (selectedRoadmap?.id === roadmapId) {
        if (remaining.length > 0) {
          const nextDetail = await getCareerRoadmap(remaining[0].id)
          setSelectedRoadmap(nextDetail)
        } else {
          setSelectedRoadmap(null)
        }
      }
      setStatusMessage('Career roadmap deleted.')
    } catch (err) {
      setErrorMessage(err.message || 'Unable to delete career roadmap.')
    }
  }

  const milestonesByStage = (selectedRoadmap?.milestones || []).reduce((acc, item) => {
    const key = item.stage || 'foundation'
    if (!acc[key]) acc[key] = []
    acc[key].push(item)
    return acc
  }, {})

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              Module 5 · Personalized Career Roadmap
            </span>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              Goal-Aligned Skill Gap &amp; Milestone Planner
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Choose a CSE or AI/ML career track, compare your current skills against role expectations,
              and track verified milestones across four learning stages.
            </p>
          </div>
          {selectedRoadmap && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-right">
              <p className="text-xs font-medium uppercase tracking-wide text-emerald-700">
                Active Progress
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {selectedRoadmap.completion_percentage}%
              </p>
              <p className="text-xs text-slate-600">
                {selectedRoadmap.completed_milestones} of {selectedRoadmap.total_milestones} milestones
              </p>
            </div>
          )}
        </div>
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
        {/* Left Column: Role Templates + Generator Form + Saved History */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-semibold text-slate-900">1. Quick Role Tracks</h3>
            <p className="mt-1 text-xs text-slate-500">
              Pick a curated role template or type your own target role below.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
              {roles.map((role) => {
                const isSelected = targetRole.toLowerCase() === role.target_role.toLowerCase()
                return (
                  <button
                    key={role.role_key}
                    type="button"
                    onClick={() => applyRoleTemplate(role)}
                    className={`rounded-2xl border p-3 text-left transition ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-50/70 shadow-sm'
                        : 'border-slate-200 bg-slate-50/40 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">{role.target_role}</span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {role.category}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 line-clamp-2">{role.description}</p>
                  </button>
                )
              })}
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-semibold text-slate-900">2. Generate Career Roadmap</h3>
            <form onSubmit={handleGenerateRoadmap} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Target Role
                </label>
                <input
                  type="text"
                  required
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  placeholder="e.g., AI / Machine Learning Engineer"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Career Goal
                </label>
                <textarea
                  rows={2}
                  required
                  value={careerGoal}
                  onChange={(e) => setCareerGoal(e.target.value)}
                  placeholder="e.g., Land an AI engineering internship in 6 months with strong portfolio projects"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Existing Skills (comma-separated)
                </label>
                <input
                  type="text"
                  value={skillsInput}
                  onChange={(e) => setSkillsInput(e.target.value)}
                  placeholder="Python, SQL, React, Git"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Academic / Industry Interests (comma-separated)
                </label>
                <input
                  type="text"
                  value={interestsInput}
                  onChange={(e) => setInterestsInput(e.target.value)}
                  placeholder="LLMs, Backend APIs, MLOps"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <label className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={consentConfirmed}
                  onChange={(e) => setConsentConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600"
                />
                <span>
                  Use live AI synthesis when enabled on the server; otherwise generate from curated
                  CS/AI curriculum templates transparently.
                </span>
              </label>

              <button
                type="submit"
                disabled={isGenerating}
                className="w-full rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isGenerating ? 'Building Roadmap...' : 'Generate Personalized Roadmap'}
              </button>
            </form>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Saved Roadmaps</h3>
              <span className="text-xs font-medium text-slate-500">{roadmaps.length} saved</span>
            </div>

            {isLoading ? (
              <p className="mt-4 text-sm text-slate-500">Loading saved roadmaps...</p>
            ) : roadmaps.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">
                No career roadmaps yet. Generate your first roadmap above to track milestones.
              </p>
            ) : (
              <div className="mt-4 space-y-2.5">
                {roadmaps.map((item) => {
                  const active = selectedRoadmap?.id === item.id
                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl border p-3.5 transition ${
                        active
                          ? 'border-emerald-500 bg-emerald-50/60'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleSelectRoadmap(item.id)}
                          className="flex-1 text-left"
                        >
                          <p className="text-sm font-semibold text-slate-900">{item.target_role}</p>
                          <p className="mt-0.5 text-xs text-slate-600 line-clamp-1">
                            {item.career_goal}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                            <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-emerald-700">
                              {item.completion_percentage}% complete
                            </span>
                            <span>
                              {item.completed_milestones}/{item.total_milestones} milestones
                            </span>
                            <span>{item.skill_gaps_count} skill gaps</span>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRoadmap(item.id)}
                          className="rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Active Roadmap Details & Milestone Tracker */}
        <div className="space-y-6 lg:col-span-7">
          {!selectedRoadmap ? (
            <section className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm">
              <h3 className="text-lg font-semibold text-slate-900">No Roadmap Selected</h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
                Select a target role and describe your goal on the left to compute skill gaps, stage
                plans, and interactive milestones.
              </p>
            </section>
          ) : (
            <>
              <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xl font-bold text-slate-900">
                      {selectedRoadmap.target_role}
                    </h3>
                    <p className="mt-1 text-sm text-slate-600">{selectedRoadmap.career_goal}</p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      selectedRoadmap.ai_used
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {selectedRoadmap.ai_used ? 'Live AI Roadmap' : 'Curated Template Roadmap'}
                  </span>
                </div>

                <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                  {selectedRoadmap.ai_status_note}
                </div>

                <p className="mt-4 text-sm leading-relaxed text-slate-700">
                  {selectedRoadmap.roadmap_summary}
                </p>

                {/* Progress Bar */}
                <div className="mt-5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>Milestone Completion</span>
                    <span>
                      {selectedRoadmap.completed_milestones} / {selectedRoadmap.total_milestones} (
                      {selectedRoadmap.completion_percentage}%)
                    </span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{ width: `${selectedRoadmap.completion_percentage}%` }}
                    />
                  </div>
                </div>

                {/* Skill Gaps & Existing Skills */}
                <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
                      Priority Skill Gaps ({selectedRoadmap.skill_gaps.length})
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {selectedRoadmap.skill_gaps.length === 0 ? (
                        <span className="text-xs text-slate-600">
                          No core gaps identified against baseline skills.
                        </span>
                      ) : (
                        selectedRoadmap.skill_gaps.map((gap) => (
                          <span
                            key={gap}
                            className="rounded-full border border-amber-200 bg-white px-2.5 py-1 text-xs font-medium text-amber-900"
                          >
                            {gap}
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
                      Existing Skills ({selectedRoadmap.existing_skills.length})
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {selectedRoadmap.existing_skills.length === 0 ? (
                        <span className="text-xs text-slate-600">None listed yet.</span>
                      ) : (
                        selectedRoadmap.existing_skills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-full border border-emerald-200 bg-white px-2.5 py-1 text-xs font-medium text-emerald-900"
                          >
                            {skill}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </section>

              {/* Stages & Checkable Milestones */}
              <div className="space-y-4">
                {selectedRoadmap.stages.map((stage) => {
                  const style = STAGE_STYLES[stage.stage] || STAGE_STYLES.foundation
                  const stageMilestones = milestonesByStage[stage.stage] || []
                  return (
                    <section
                      key={stage.stage}
                      className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${style.badge}`}
                        >
                          {style.label}
                        </span>
                        <span className="text-xs text-slate-500">
                          {stageMilestones.filter((m) => m.is_completed).length} /{' '}
                          {stageMilestones.length} done
                        </span>
                      </div>

                      <h4 className="mt-3 text-lg font-bold text-slate-900">{stage.title}</h4>
                      <p className="mt-1 text-sm text-slate-600">{stage.overview}</p>

                      {stage.skills.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {stage.skills.map((skill) => (
                            <span
                              key={skill}
                              className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="mt-4 space-y-2.5">
                        {stageMilestones.map((ms) => {
                          const typeBadge =
                            MILESTONE_TYPE_BADGES[ms.milestone_type] || MILESTONE_TYPE_BADGES.skill
                          const busy = updatingMilestoneId === ms.id
                          return (
                            <label
                              key={ms.id}
                              className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition ${
                                ms.is_completed
                                  ? 'border-emerald-200 bg-emerald-50/50'
                                  : 'border-slate-200 bg-slate-50/40 hover:border-slate-300'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={ms.is_completed}
                                disabled={busy}
                                onChange={() => handleToggleMilestone(ms)}
                                className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-600"
                              />
                              <div className="flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`text-sm font-semibold ${
                                      ms.is_completed
                                        ? 'text-slate-500 line-through'
                                        : 'text-slate-900'
                                    }`}
                                  >
                                    {ms.title}
                                  </span>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${typeBadge}`}
                                  >
                                    {ms.milestone_type}
                                  </span>
                                </div>
                                <p className="mt-1 text-xs text-slate-600">{ms.description}</p>
                              </div>
                            </label>
                          )
                        })}
                      </div>
                    </section>
                  )
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

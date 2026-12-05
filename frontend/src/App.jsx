
import { useEffect, useState } from 'react'

import { AuthPage } from './components/AuthPage'
import { Dashboard } from './components/dashboard/Dashboard'
import { PlaceholderPage } from './components/PlaceholderPage'
import { Sidebar } from './components/Sidebar'
import { TopNavbar } from './components/TopNavbar'
import { ProfilePage } from './components/ProfilePage'
import { SubjectWorkspace } from './components/SubjectWorkspace'
import { AIPDFAssistant } from './components/AIPDFAssistant'
import { PYQAnalysis } from './components/PYQAnalysis'
import { AssignmentHelper } from './components/AssignmentHelper'
import { QuizGenerator } from './components/QuizGenerator'
import { CareerRoadmap } from './components/CareerRoadmap'
import { PerformanceAnalytics } from './components/PerformanceAnalytics'
import { SettingsPage } from './components/SettingsPage'
import { AdminPage } from './components/AdminPage'

import {
  AI_INSIGHTS,
  KPI_STATS,
  PAGE_DESCRIPTIONS,
  PRIMARY_NAV_ITEMS,
  QUICK_TOOLS,
  SAMPLE_NOTIFICATIONS,
  SECONDARY_NAV_ITEMS,
  STUDY_PROGRESS_BY_RANGE,
} from './data/dashboardData'

import {
  getCurrentStudent,
  logoutStudent,
  getSubjects,
  getDocuments,
  getAnalyticsDashboard,
  setUnauthorizedHandler,
} from './services/api'


// =====================================
// SUBJECT BADGE COLORS
// =====================================

const SUBJECT_BADGE_COLORS = [
  'bg-blue-100 text-blue-600',
  'bg-purple-100 text-purple-600',
  'bg-emerald-100 text-emerald-600',
  'bg-amber-100 text-amber-600',
  'bg-pink-100 text-pink-600',
  'bg-indigo-100 text-indigo-600',
]


// =====================================
// CREATE STUDENT PROFILE
// =====================================

function createStudentProfile(student) {

  const fullName =
    student.full_name?.trim() || 'Student'

  const nameParts =
    fullName.split(/\s+/)

  const firstName =
    nameParts[0]

  const initials =
    nameParts.length > 1

      ? (
          nameParts[0][0] +
          nameParts[nameParts.length - 1][0]
        ).toUpperCase()

      : firstName.slice(0, 2).toUpperCase()


  const course = student.course || ''

  const semester = student.semester || ''

  const specialization =
    student.specialization || ''

  const institution =
    student.institution || ''


  const trackParts = []

  if (course) {
    trackParts.push(course)
  }

  if (specialization) {
    trackParts.push(specialization)
  }

  if (semester) {

    trackParts.push(

      /^semester\b/i.test(semester)

        ? semester

        : `Semester ${semester}`

    )

  }


  const track =
    trackParts.length > 0

      ? trackParts.join(' · ')

      : 'Academic track not set'


  return {

    id: student.id,

    name: fullName,

    fullName,

    firstName,

    initials,

    email: student.email,

    role: student.role,

    course,

    semester,

    specialization,

    institution,

    track,

  }

}


// =====================================
// PREPARE DASHBOARD SUBJECTS
// =====================================

function createDashboardSubjects(
  subjects,
  pdfCountsBySubject,
  documentsUnavailable
) {

  return subjects.map((subject) => ({

    id: subject.id,

    name: subject.name,

    code: subject.code,

    description: subject.description,

    badgeClass:
      SUBJECT_BADGE_COLORS[
        subject.id % SUBJECT_BADGE_COLORS.length
      ],

    filesCount: documentsUnavailable
      ? null
      : pdfCountsBySubject[subject.id] || 0,

    lastAccessed: 'Not tracked',

  }))

}


// =====================================
// PREPARE DASHBOARD STATISTICS
// =====================================

function createDashboardStats(subjectCount, kpi) {

  const streakDays = kpi?.study_streak_days ?? 0

  return KPI_STATS.map((stat) => {

    if (stat.id === 'stat-subjects') {
      return {
        ...stat,
        value: String(kpi?.subjects_count ?? subjectCount),
      }
    }

    if (stat.id === 'stat-quizzes') {
      return {
        ...stat,
        value: String(kpi?.quizzes_taken_count ?? 0),
      }
    }

    if (stat.id === 'stat-avg') {
      return {
        ...stat,
        value:
          kpi?.average_quiz_score != null
            ? `${kpi.average_quiz_score}%`
            : '—',
      }
    }

    if (stat.id === 'stat-streak') {
      return {
        ...stat,
        value: `${streakDays} ${streakDays === 1 ? 'Day' : 'Days'}`,
      }
    }

    return stat

  })

}


function normalizeProgressByRange(apiRanges) {

  if (!apiRanges || typeof apiRanges !== 'object') {
    return STUDY_PROGRESS_BY_RANGE
  }

  const normalized = {}

  for (const [label, rangeData] of Object.entries(apiRanges)) {
    normalized[label] = {
      overallPercent: rangeData?.overall_percent ?? 0,
      points: Array.isArray(rangeData?.points) ? rangeData.points : [],
    }
  }

  return Object.keys(normalized).length > 0
    ? normalized
    : STUDY_PROGRESS_BY_RANGE

}


// =====================================
// DASHBOARD WITH REAL SUBJECT DATA
// =====================================

function DashboardWithSubjects({
  profile,
  searchQuery,
  onNavigate,
}) {

  const [subjects, setSubjects] =
    useState([])

  const [documents, setDocuments] =
    useState([])

  const [analytics, setAnalytics] =
    useState(null)

  const [loading, setLoading] =
    useState(true)

  const [error, setError] =
    useState('')

  const [documentsError, setDocumentsError] =
    useState('')

  const [reloadKey, setReloadKey] =
    useState(0)


  // Load subjects and document counts from the backend

  useEffect(() => {

    let cancelled = false

    async function loadDashboardSubjects() {

      setLoading(true)

      setError('')

      setDocumentsError('')

      try {

        const [
          subjectsResult,
          documentsResult,
          analyticsResult,
        ] = await Promise.allSettled([
          getSubjects(),
          getDocuments(),
          getAnalyticsDashboard(),
        ])

        if (subjectsResult.status === 'rejected') {
          throw subjectsResult.reason
        }

        if (!Array.isArray(subjectsResult.value)) {
          throw new Error(
            'Invalid subject data received.'
          )
        }

        if (!cancelled) {

          setSubjects(subjectsResult.value)

          if (
            documentsResult.status === 'fulfilled' &&
            Array.isArray(documentsResult.value)
          ) {
            setDocuments(documentsResult.value)
          } else {
            const docErrorMessage =
              documentsResult.status === 'rejected'
                ? documentsResult.reason?.message
                : 'Invalid document data received.'

            setDocuments([])

            setDocumentsError(
              docErrorMessage ||
              'Unable to retrieve document counts.'
            )
          }

          if (
            analyticsResult.status === 'fulfilled' &&
            analyticsResult.value
          ) {
            setAnalytics(analyticsResult.value)
          } else {
            setAnalytics(null)
          }

        }

      } catch (err) {

        if (!cancelled) {

          setError(

            err.message ||

            'Unable to load dashboard subjects.'

          )

        }

      } finally {

        if (!cancelled) {

          setLoading(false)

        }

      }

    }


    loadDashboardSubjects()


    return () => {

      cancelled = true

    }

  }, [reloadKey])


  // Dashboard loading state

  if (loading) {

    return (

      <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">

        <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />

        <p className="text-sm font-medium text-slate-500">
          Loading your dashboard...
        </p>

      </div>

    )

  }


  // Dashboard error state

  if (error) {

    return (

      <div className="rounded-2xl border border-red-200 bg-white p-10 text-center">

        <h2 className="text-lg font-bold text-slate-900">
          Unable to load dashboard
        </h2>

        <p className="mt-2 text-sm text-red-600">
          {error}
        </p>

        <button
          type="button"
          onClick={() =>
            setReloadKey(
              (previous) => previous + 1
            )
          }
          className="mt-5 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
        >
          Try Again
        </button>

      </div>

    )

  }


  const pdfCountsBySubject = documents.reduce(
    (counts, documentItem) => {
      const key = documentItem.subject_id
      counts[key] = (counts[key] || 0) + 1
      return counts
    },
    {}
  )


  // Render existing Dashboard

  return (

    <div className="space-y-4">

      {documentsError && (

        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800"
        >
          Unable to load live PDF counts ({documentsError}). Subject cards remain available.
        </div>

      )}

      <Dashboard

        profile={profile}

        stats={
          createDashboardStats(
            subjects.length,
            analytics?.kpi
          )
        }

        quickTools={QUICK_TOOLS}

        subjects={
          createDashboardSubjects(
            subjects,
            pdfCountsBySubject,
            Boolean(documentsError)
          )
        }

        progressByRange={
          normalizeProgressByRange(
            analytics?.progress_by_range
          )
        }

        insights={
          Array.isArray(analytics?.insights) && analytics.insights.length > 0
            ? analytics.insights
            : AI_INSIGHTS
        }

        searchQuery={searchQuery}

        onNavigate={onNavigate}

      />

    </div>

  )

}


// =====================================
// MAIN EDUAI APPLICATION
// =====================================

export default function App() {

  // Authentication state

  const [student, setStudent] =
    useState(null)

  const [checkingAuth, setCheckingAuth] =
    useState(true)

  const [sessionNotice, setSessionNotice] =
    useState('')


  // Navigation state

  const [activeNav, setActiveNav] =
    useState('dashboard')

  const [searchQuery, setSearchQuery] =
    useState('')

  const [isSidebarOpen, setIsSidebarOpen] =
    useState(false)

  const [statusNotice, setStatusNotice] =
    useState('')

  const [selectedPdfSubjectId, setSelectedPdfSubjectId] =
    useState(null)


  // =====================================
  // CHECK EXISTING AUTHENTICATION
  // =====================================

  useEffect(() => {

    setUnauthorizedHandler((message) => {
      setStudent(null)
      setSelectedPdfSubjectId(null)
      setActiveNav('dashboard')
      setSessionNotice(message || 'Your session expired. Please sign in again.')
    })

    return () => {
      setUnauthorizedHandler(null)
    }

  }, [])


  useEffect(() => {

    async function checkAuthentication() {

      try {

        const currentStudent =
          await getCurrentStudent()

        setStudent(currentStudent)

      } catch {

        logoutStudent()

        setStudent(null)

      } finally {

        setCheckingAuth(false)

      }

    }

    checkAuthentication()

  }, [])


  // =====================================
  // NAVIGATION CONFIGURATION
  // =====================================

  const visibleSecondaryNavItems =
    student?.role === 'admin'
      ? [
          ...SECONDARY_NAV_ITEMS,
          { id: 'administration', label: 'Administration', icon: 'settings' },
        ]
      : SECONDARY_NAV_ITEMS

  const allNavItems = [

    ...PRIMARY_NAV_ITEMS,

    ...visibleSecondaryNavItems,

  ]


  const currentNavItem =

    allNavItems.find(

      (item) => item.id === activeNav

    ) ?? PRIMARY_NAV_ITEMS[0]


  // =====================================
  // HANDLE PAGE NAVIGATION
  // =====================================

  const handleNavigate = (navId) => {

    setSelectedPdfSubjectId(null)

    setActiveNav(navId)

    setIsSidebarOpen(false)

    setStatusNotice('')

  }


  // =====================================
  // HANDLE OPEN SUBJECT WORKSPACE
  // =====================================

  const handleOpenSubjectWorkspace = (subjectId) => {

    setSelectedPdfSubjectId(subjectId)

    setActiveNav('ai-pdf-assistant')

    setIsSidebarOpen(false)

    setStatusNotice('')

  }


  // =====================================
  // HANDLE LOGOUT
  // =====================================

  const handleLogoutClick = () => {

    logoutStudent()

    setStudent(null)

    setSelectedPdfSubjectId(null)

    setActiveNav('dashboard')

    setSearchQuery('')

    setIsSidebarOpen(false)

    setStatusNotice('')

  }


  // =====================================
  // HANDLE PROFILE UPDATE
  // =====================================

  const handleProfileUpdated = (
    updatedStudent
  ) => {

    setStudent((currentStudent) => {

      if (

        !currentStudent ||

        currentStudent.id !==
          updatedStudent.id

      ) {

        return currentStudent

      }


      return {

        ...currentStudent,

        ...updatedStudent,

      }

    })

  }


  // =====================================
  // AUTHENTICATION LOADING SCREEN
  // =====================================

  if (checkingAuth) {

    return (

      <div className="flex min-h-screen items-center justify-center bg-[#F4F6FB]">

        <p className="text-sm font-medium text-gray-500">
          Loading EduAI...
        </p>

      </div>

    )

  }


  // =====================================
  // LOGIN AND REGISTRATION PAGE
  // =====================================

  if (!student) {

    return (

      <div>

        {sessionNotice && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-center text-xs font-medium text-amber-800">
            {sessionNotice}
          </div>
        )}

        <AuthPage
          onAuthenticated={(authUser) => {
            setSessionNotice('')
            setStudent(authUser)
          }}
        />

      </div>

    )

  }


  // Prepare authenticated student profile

  const studentProfile =
    createStudentProfile(student)


  // =====================================
  // MAIN APPLICATION LAYOUT
  // =====================================

  return (

    <div className="flex min-h-screen bg-[#F4F6FB]">

      {/* Sidebar */}

      <Sidebar

        primaryNavItems={
          PRIMARY_NAV_ITEMS
        }

        secondaryNavItems={
          visibleSecondaryNavItems
        }

        activeNav={activeNav}

        onSelectNav={handleNavigate}

        onLogoutClick={
          handleLogoutClick
        }

        isOpen={isSidebarOpen}

        onClose={() =>
          setIsSidebarOpen(false)
        }

      />


      {/* Main Content Area */}

      <div className="flex min-w-0 flex-1 flex-col">


        {/* Top Navigation Bar */}

        <TopNavbar

          searchQuery={searchQuery}

          onSearchChange={
            setSearchQuery
          }

          onOpenSidebar={() =>
            setIsSidebarOpen(true)
          }

          profile={studentProfile}

          notifications={
            SAMPLE_NOTIFICATIONS
          }

          onSelectProfile={() =>
            handleNavigate('profile')
          }

        />


        {/* Page Content */}

        <main className="mx-auto w-full max-w-[1340px] flex-1 px-4 py-5 sm:px-7 sm:py-6">


          {/* Optional Status Notice */}

          {statusNotice && (

            <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-medium text-indigo-800">

              <span>
                {statusNotice}
              </span>

              <button
                type="button"
                onClick={() =>
                  setStatusNotice('')
                }
                className="font-semibold text-indigo-600 hover:underline"
              >
                Dismiss
              </button>

            </div>

          )}


          {/* Dashboard */}

          {activeNav === 'dashboard' ? (

            <DashboardWithSubjects

              key={student.id}

              profile={studentProfile}

              searchQuery={searchQuery}

              onNavigate={handleNavigate}

            />

          ) : activeNav === 'profile' ? (

            /* Student Profile */

            <ProfilePage

              profile={studentProfile}

              onProfileUpdated={
                handleProfileUpdated
              }

              onBackToDashboard={() =>
                handleNavigate('dashboard')
              }

            />

          ) : activeNav === 'subject-workspace' ? (

            /* Subject Workspace */

            <SubjectWorkspace

              key={student.id}

              onOpenWorkspace={handleOpenSubjectWorkspace}

            />

          ) : activeNav === 'ai-pdf-assistant' ? (

            /* AI PDF Assistant */

            <AIPDFAssistant

              key={`${student.id}-${selectedPdfSubjectId ?? 'all'}`}

              onNavigate={handleNavigate}

              initialSubjectId={selectedPdfSubjectId}

            />

          ) : activeNav === 'previous-year-analysis' ? (

            /* Previous Year Question Paper Analysis */

            <PYQAnalysis

              key={student.id}

              onNavigate={handleNavigate}

            />

          ) : activeNav === 'assignment-helper' ? (

            /* AI Assignment Helper */

            <AssignmentHelper

              key={student.id}

            />

          ) : activeNav === 'quiz-generator' ? (

            /* AI Quiz Generator */

            <QuizGenerator

              key={student.id}

            />

          ) : activeNav === 'career-roadmap' ? (

            /* Personalized Career Roadmap */

            <CareerRoadmap

              key={student.id}

            />

          ) : activeNav === 'performance-analytics' ? (

            /* Performance Analytics */

            <PerformanceAnalytics

              key={student.id}

            />

          ) : activeNav === 'settings' ? (

            /* Settings & Account Management */

            <SettingsPage

              key={student.id}

              student={student}

              onProfileUpdated={handleProfileUpdated}

            />

          ) : activeNav === 'administration' && student.role === 'admin' ? (

            /* Administration (Admin Role Only) */

            <AdminPage

              key={student.id}

              currentAdminId={student.id}

            />

          ) : (

            /* Upcoming Features */

            <PlaceholderPage

              item={currentNavItem}

              description={
                PAGE_DESCRIPTIONS[
                  currentNavItem.id
                ]
              }

              onBackToDashboard={() =>
                handleNavigate('dashboard')
              }

            />

          )}

        </main>

      </div>

    </div>

  )

}

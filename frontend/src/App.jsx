
import { useEffect, useState } from 'react'

import { AuthPage } from './components/AuthPage'
import { Dashboard } from './components/dashboard/Dashboard'
import { PlaceholderPage } from './components/PlaceholderPage'
import { Sidebar } from './components/Sidebar'
import { TopNavbar } from './components/TopNavbar'
import { ProfilePage } from './components/ProfilePage'
import { SubjectWorkspace } from './components/SubjectWorkspace'
import { AIPDFAssistant } from './components/AIPDFAssistant'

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

function createDashboardSubjects(subjects) {

  return subjects.map((subject) => ({

    id: subject.id,

    name: subject.name,

    code: subject.code,

    description: subject.description,

    badgeClass:
      SUBJECT_BADGE_COLORS[
        subject.id % SUBJECT_BADGE_COLORS.length
      ],

    filesCount: '—',

    lastAccessed: 'Not tracked',

  }))

}


// =====================================
// PREPARE DASHBOARD STATISTICS
// =====================================

function createDashboardStats(subjectCount) {

  return KPI_STATS.map((stat) =>

    stat.id === 'stat-subjects'

      ? {
          ...stat,
          value: String(subjectCount),
        }

      : stat

  )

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

  const [loading, setLoading] =
    useState(true)

  const [error, setError] =
    useState('')

  const [reloadKey, setReloadKey] =
    useState(0)


  // Load subjects from the backend

  useEffect(() => {

    let cancelled = false

    async function loadDashboardSubjects() {

      setLoading(true)

      setError('')

      try {

        const data =
          await getSubjects()


        if (!Array.isArray(data)) {

          throw new Error(
            'Invalid subject data received.'
          )

        }


        if (!cancelled) {

          setSubjects(data)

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


  // Render existing Dashboard

  return (

    <Dashboard

      profile={profile}

      stats={
        createDashboardStats(
          subjects.length
        )
      }

      quickTools={QUICK_TOOLS}

      subjects={
        createDashboardSubjects(
          subjects
        )
      }

      progressByRange={
        STUDY_PROGRESS_BY_RANGE
      }

      insights={AI_INSIGHTS}

      searchQuery={searchQuery}

      onNavigate={onNavigate}

    />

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

  const allNavItems = [

    ...PRIMARY_NAV_ITEMS,

    ...SECONDARY_NAV_ITEMS,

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

      <AuthPage
        onAuthenticated={setStudent}
      />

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
          SECONDARY_NAV_ITEMS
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

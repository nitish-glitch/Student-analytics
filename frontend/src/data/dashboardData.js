
export const PRIMARY_NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: 'home' },
  { id: 'ai-pdf-assistant', label: 'AI PDF Assistant', icon: 'fileText' },
  { id: 'previous-year-analysis', label: 'Previous Year Analysis', icon: 'pyq' },
  { id: 'subject-workspace', label: 'Subject Workspace', icon: 'folder' },
  { id: 'assignment-helper', label: 'Assignment Helper', icon: 'tag' },
  { id: 'quiz-generator', label: 'Quiz Generator', icon: 'quiz' },
  { id: 'career-roadmap', label: 'Career Roadmap', icon: 'graduation' },
  { id: 'performance-analytics', label: 'Performance Analytics', icon: 'barChart' },
]

export const SECONDARY_NAV_ITEMS = [
  { id: 'settings', label: 'Settings', icon: 'settings' },
  { id: 'profile', label: 'Profile', icon: 'user' },
]

// Generic fallback profile
export const STUDENT_PROFILE = {
  firstName: 'Student',
  fullName: 'Student',
  initials: 'ST',
  track: 'Academic track not set',
}

// Initial dashboard statistics
export const KPI_STATS = [
  {
    id: 'stat-subjects',
    label: 'Subjects',
    value: '0',
    icon: 'bookOpen',
    iconWrapClass: 'bg-indigo-50 text-indigo-600',
  },
  {
    id: 'stat-quizzes',
    label: 'Quizzes Taken',
    value: '0',
    icon: 'trophy',
    iconWrapClass: 'bg-amber-50 text-amber-500',
  },
  {
    id: 'stat-avg',
    label: 'Avg Score',
    value: '—',
    icon: 'checkCircle',
    iconWrapClass: 'bg-emerald-500 text-white',
  },
  {
    id: 'stat-streak',
    label: 'Study Streak',
    value: '0 Days',
    icon: 'flame',
    iconWrapClass: 'bg-orange-50 text-orange-500',
  },
]

// Existing quick learning tools
export const QUICK_TOOLS = [
  {
    id: 'tool-pdf',
    title: 'AI PDF Assistant',
    targetPage: 'ai-pdf-assistant',
    icon: 'pdfDoc',
    cardClass: 'bg-[#FFF1F3] hover:bg-[#FFE4E8]',
    iconClass: 'bg-rose-500 text-white',
  },
  {
    id: 'tool-pyq',
    title: 'PYQ Analysis',
    targetPage: 'previous-year-analysis',
    icon: 'pyqDoc',
    cardClass: 'bg-[#EFF5FF] hover:bg-[#E2EDFF]',
    iconClass: 'bg-blue-600 text-white',
  },
  {
    id: 'tool-assignment',
    title: 'Assignment Helper',
    targetPage: 'assignment-helper',
    icon: 'assignmentDoc',
    cardClass: 'bg-[#ECFDF3] hover:bg-[#DCFCE7]',
    iconClass: 'bg-emerald-500 text-white',
  },
  {
    id: 'tool-quiz',
    title: 'Quiz Generator',
    targetPage: 'quiz-generator',
    icon: 'quizDoc',
    cardClass: 'bg-[#F5F3FF] hover:bg-[#EDE9FE]',
    iconClass: 'bg-violet-600 text-white',
  },
  {
    id: 'tool-career',
    title: 'Career Roadmap',
    targetPage: 'career-roadmap',
    icon: 'graduation',
    cardClass: 'bg-[#FFF7ED] hover:bg-[#FFEDD5]',
    iconClass: 'bg-amber-500 text-white',
  },
  {
    id: 'tool-analytics',
    title: 'Performance Analytics',
    targetPage: 'performance-analytics',
    icon: 'barChart',
    cardClass: 'bg-[#ECFEFF] hover:bg-[#CFFAFE]',
    iconClass: 'bg-cyan-500 text-white',
  },
]

// Initially, students have no subjects
export const SUBJECT_LIST = []

// Generate empty chart values
const createEmptyPoints = (labels) =>
  labels.map((label) => ({
    label,
    value: 0,
  }))

const weekDays = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
]

// Initial study progress
export const STUDY_PROGRESS_BY_RANGE = {
  'This Week': {
    overallPercent: 0,
    points: createEmptyPoints(weekDays),
  },

  'Last Week': {
    overallPercent: 0,
    points: createEmptyPoints(weekDays),
  },

  'This Month': {
    overallPercent: 0,
    points: createEmptyPoints([
      'W1',
      'W2',
      'W3',
      'W4',
    ]),
  },
}

// Getting-started guidance, not AI-generated insights
export const AI_INSIGHTS = [
  {
    id: 'insight-1',
    text: 'Start your learning journey to unlock personalized insights.',
  },
]

// No sample notifications
export const SAMPLE_NOTIFICATIONS = []

// Existing page descriptions
export const PAGE_DESCRIPTIONS = {
  'ai-pdf-assistant':
    'Upload lecture slides or textbooks to generate clear summaries, key concepts, and Q&A explanations.',

  'previous-year-analysis':
    'Analyze past exam question trends, high-weightage topics, and recurring patterns across subjects.',

  'subject-workspace':
    'Organize all your subject PDFs, code notes, and revision materials in one structured workspace.',

  'assignment-helper':
    'Break down assignment prompts, organize outlines, and review step-by-step problem approaches.',

  'quiz-generator':
    'Create topic-based practice quizzes with instant scoring and conceptual feedback.',

  'career-roadmap':
    'Map your semester skills, projects, and technical milestones toward your target role.',

  'performance-analytics':
    'Dive deeper into quiz scores, topic strengths, weak areas, and weekly study consistency.',

  settings:
    'Customize your study reminders, notification preferences, and workspace defaults.',

  profile:
    'View your student profile details, current semester track, and learning achievements.',
}

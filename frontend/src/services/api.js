
const API_BASE_URL = 'http://127.0.0.1:8000'

const TOKEN_KEY = 'eduai_access_token'

let unauthorizedHandler = null

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === 'function' ? handler : null
}


// =====================================
// COMMON API REQUEST FUNCTION
// =====================================

async function apiRequest(endpoint, options = {}) {

  const {
    responseType = 'json',
    ...fetchOptions
  } = options


  // Create request headers

  const headers = new Headers(
    fetchOptions.headers || {}
  )


  // Check whether request contains FormData

  const isFormData =
    fetchOptions.body instanceof FormData


  // Set JSON content type only for JSON requests

  if (
    fetchOptions.body != null &&
    !isFormData &&
    !headers.has('Content-Type')
  ) {

    headers.set(
      'Content-Type',
      'application/json'
    )

  }


  // Allow browser to generate multipart boundary

  if (isFormData) {

    headers.delete('Content-Type')

  }


  // Attach JWT authentication token

  const token = sessionStorage.getItem(
    TOKEN_KEY
  )

  if (token) {

    headers.set(
      'Authorization',
      `Bearer ${token}`
    )

  }


  // Send request to FastAPI

  const response = await fetch(
    `${API_BASE_URL}${endpoint}`,
    {
      ...fetchOptions,
      headers,
    }
  )


  // Handle backend errors

  if (!response.ok) {

    const data = await response
      .json()
      .catch(() => null)

    let errorMessage =
      `Request failed: ${response.status}`


    if (typeof data?.detail === 'string') {

      errorMessage = data.detail

    } else if (Array.isArray(data?.detail)) {

      errorMessage = data.detail
        .map((item) => {

          const field =
            item.loc?.slice(1).join('.')

          return field
            ? `${field}: ${item.msg}`
            : item.msg

        })
        .join('\n')

    }


    const isAuthCredentialEndpoint =
      endpoint === '/auth/login' || endpoint === '/auth/register'

    if (response.status === 401 && !isAuthCredentialEndpoint && Boolean(token)) {
      sessionStorage.removeItem(TOKEN_KEY)
      if (unauthorizedHandler) {
        unauthorizedHandler('Your session expired. Please sign in again.')
      }
    }

    throw new Error(errorMessage)

  }


  // Handle responses without content

  if (response.status === 204) {

    return null

  }


  // Handle binary file downloads

  if (responseType === 'blob') {

    return response.blob()

  }


  // Handle normal JSON responses

  return response.json()

}


// =====================================
// STUDENT AUTHENTICATION
// =====================================


// 1. Register student

export function registerStudent(userData) {

  return apiRequest('/auth/register', {
    method: 'POST',
    body: JSON.stringify(userData),
  })

}


// 2. Login student

export async function loginStudent(credentials) {

  const data = await apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  })

  sessionStorage.setItem(
    TOKEN_KEY,
    data.access_token
  )

  return data

}


// 3. Get logged-in student

export async function getCurrentStudent() {

  if (!sessionStorage.getItem(TOKEN_KEY)) {
    return null
  }

  return apiRequest('/auth/me')

}


// 4. Update student profile

export function updateStudentProfile(profileData) {

  return apiRequest('/auth/me', {
    method: 'PATCH',
    body: JSON.stringify(profileData),
  })

}


// 5. Logout student

export function logoutStudent() {

  sessionStorage.removeItem(TOKEN_KEY)

}


// =====================================
// SUBJECT WORKSPACE
// =====================================


// 6. Create a new subject

export function createSubject(subjectData) {

  return apiRequest('/subjects', {
    method: 'POST',
    body: JSON.stringify(subjectData),
  })

}


// 7. Get all subjects

export function getSubjects() {

  return apiRequest('/subjects')

}


// 8. Get individual subject

export function getSubject(subjectId) {

  return apiRequest(
    `/subjects/${subjectId}`
  )

}


// 9. Update subject

export function updateSubject(
  subjectId,
  subjectData
) {

  return apiRequest(
    `/subjects/${subjectId}`,
    {
      method: 'PATCH',
      body: JSON.stringify(subjectData),
    }
  )

}


// 10. Delete subject

export function deleteSubject(subjectId) {

  return apiRequest(
    `/subjects/${subjectId}`,
    {
      method: 'DELETE',
    }
  )

}


// =====================================
// AI PDF ASSISTANT
// =====================================


// 11. Upload a PDF document

export function uploadDocument(
  subjectId,
  file
) {

  const formData = new FormData()

  formData.append(
    'subject_id',
    String(subjectId)
  )

  formData.append(
    'file',
    file
  )

  return apiRequest(
    '/documents/upload',
    {
      method: 'POST',
      body: formData,
    }
  )

}


// 12. Get uploaded PDF documents

export function getDocuments(
  subjectId = null
) {

  let endpoint = '/documents'

  // Optional subject filter

  if (
    subjectId !== null &&
    subjectId !== undefined &&
    subjectId !== ''
  ) {

    const params = new URLSearchParams({
      subject_id: String(subjectId),
    })

    endpoint += `?${params.toString()}`

  }

  return apiRequest(endpoint)

}


// 13. Get individual document details

export function getDocument(documentId) {

  return apiRequest(
    `/documents/${documentId}`
  )

}


// 14. Extract PDF text

export function extractDocumentText(documentId) {

  return apiRequest(
    `/documents/${documentId}/extract`,
    {
      method: 'POST',
    }
  )

}


// 15. Retrieve extracted PDF text

export function getDocumentText(documentId) {

  return apiRequest(
    `/documents/${documentId}/text`
  )

}


// Shared binary download helper
async function downloadAuthenticatedPdf(endpoint, originalFilename = 'document.pdf') {
  const blob = await apiRequest(endpoint, {
    responseType: 'blob',
  })

  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = originalFilename

  try {
    document.body.appendChild(link)
    link.click()
  } finally {
    link.remove()
    setTimeout(() => {
      URL.revokeObjectURL(objectUrl)
    }, 1000)
  }
}

// 16. Download original PDF

export async function downloadDocument(
  documentId,
  originalFilename = 'document.pdf'
) {

  return downloadAuthenticatedPdf(
    `/documents/${documentId}/download`,
    originalFilename
  )

}


// 17. Delete uploaded PDF

export function deleteDocument(documentId) {

  return apiRequest(
    `/documents/${documentId}`,
    {
      method: 'DELETE',
    }
  )

}


// =====================================
// AI PDF LEARNING TOOLS (TASKS 58-61)
// =====================================


// 18. Get AI service status

export function getDocumentAIStatus() {

  return apiRequest('/documents/ai/status')

}


// 19. Summary: retrieve saved versions & generate

export function getDocumentSummaries(documentId) {

  return apiRequest(`/documents/${documentId}/summary`)

}

export function generateDocumentSummary(documentId, payload) {

  return apiRequest(`/documents/${documentId}/summary`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })

}


// 20. Study Notes: retrieve saved versions & generate

export function getDocumentNotes(documentId) {

  return apiRequest(`/documents/${documentId}/notes`)

}

export function generateDocumentNotes(documentId, payload) {

  return apiRequest(`/documents/${documentId}/notes`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })

}


// 21. Important Questions: retrieve saved versions & generate

export function getDocumentQuestions(documentId) {

  return apiRequest(`/documents/${documentId}/questions`)

}

export function generateDocumentQuestions(documentId, payload) {

  return apiRequest(`/documents/${documentId}/questions`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })

}


// 22. Chat with PDF: sessions & messages

export function getDocumentChatSessions(documentId) {

  return apiRequest(`/documents/${documentId}/chat/sessions`)

}

export function createDocumentChatSession(documentId, title = 'New Conversation') {

  return apiRequest(`/documents/${documentId}/chat/sessions`, {
    method: 'POST',
    body: JSON.stringify({ title }),
  })

}

export function getDocumentChatMessages(documentId, sessionId) {

  return apiRequest(`/documents/${documentId}/chat/sessions/${sessionId}`)

}

export function sendDocumentChatMessage(documentId, payload) {

  return apiRequest(`/documents/${documentId}/chat`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })

}


// =====================================
// PREVIOUS YEAR PAPER ANALYSIS (MODULE 2)
// =====================================


export function uploadPYQPaper(formData) {

  return apiRequest('/pyq/papers/upload', {
    method: 'POST',
    body: formData,
  })

}

export function getPYQPapers({
  subjectId = null,
  examYear = null,
  semesterLabel = null,
} = {}) {

  const params = new URLSearchParams()

  if (subjectId !== null && subjectId !== undefined && subjectId !== '') {
    params.set('subject_id', String(subjectId))
  }
  if (examYear !== null && examYear !== undefined && examYear !== '') {
    params.set('exam_year', String(examYear))
  }
  if (semesterLabel) {
    params.set('semester_label', semesterLabel)
  }

  const query = params.toString()
  return apiRequest(query ? `/pyq/papers?${query}` : '/pyq/papers')

}

export function extractPYQPaperText(paperId) {

  return apiRequest(`/pyq/papers/${paperId}/extract`, {
    method: 'POST',
  })

}

export function getPYQPaperText(paperId) {

  return apiRequest(`/pyq/papers/${paperId}/text`)

}

export function downloadPYQPaper(paperId, originalFilename = 'question_paper.pdf') {

  return downloadAuthenticatedPdf(`/pyq/papers/${paperId}/download`, originalFilename)

}

export function deletePYQPaper(paperId) {

  return apiRequest(`/pyq/papers/${paperId}`, {
    method: 'DELETE',
  })

}

export function analyzePYQPapers(payload) {

  return apiRequest('/pyq/analyze', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

}

export function getPYQAnalyses(subjectId = null) {

  const endpoint =
    subjectId !== null && subjectId !== undefined && subjectId !== ''
      ? `/pyq/analyses?subject_id=${encodeURIComponent(String(subjectId))}`
      : '/pyq/analyses'

  return apiRequest(endpoint)

}

export function deletePYQAnalysis(analysisId) {

  return apiRequest(`/pyq/analyses/${analysisId}`, {
    method: 'DELETE',
  })

}


// =====================================
// AI ASSIGNMENT HELPER (MODULE 3)
// =====================================


export function solveAssignment(payload) {

  return apiRequest('/assignments/solve', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

}

export function reprocessAssignment(assignmentId, consentConfirmed) {

  return apiRequest(`/assignments/${assignmentId}/reprocess`, {
    method: 'POST',
    body: JSON.stringify({ consent_confirmed: consentConfirmed }),
  })

}

export function getAssignments({ subjectId = null, assignmentType = null } = {}) {

  const params = new URLSearchParams()
  if (subjectId !== null && subjectId !== undefined && subjectId !== '') {
    params.set('subject_id', String(subjectId))
  }
  if (assignmentType) {
    params.set('assignment_type', assignmentType)
  }
  const query = params.toString()
  return apiRequest(query ? `/assignments?${query}` : '/assignments')

}

export function deleteAssignment(assignmentId) {

  return apiRequest(`/assignments/${assignmentId}`, {
    method: 'DELETE',
  })

}


// =====================================
// AI QUIZ GENERATOR (MODULE 4)
// =====================================


export function generateQuiz(payload) {

  return apiRequest('/quizzes/generate', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

}

export function createManualQuiz(payload) {

  return apiRequest('/quizzes/manual', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

}

export function getQuizzes() {

  return apiRequest('/quizzes')

}

export function getQuizForTaking(quizId) {

  return apiRequest(`/quizzes/${quizId}`)

}

export function submitQuizAttempt(quizId, payload) {

  return apiRequest(`/quizzes/${quizId}/attempts/submit`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })

}

export function getQuizHistory() {

  return apiRequest('/quizzes/attempts/history')

}

export function getQuizAttemptDetail(attemptId) {

  return apiRequest(`/quizzes/attempts/${attemptId}`)

}

export function deleteQuiz(quizId) {

  return apiRequest(`/quizzes/${quizId}`, {
    method: 'DELETE',
  })

}


export function getCareerRoles() {

  return apiRequest('/career/roles')

}


export function generateCareerRoadmap(payload) {

  return apiRequest('/career/generate', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

}


export function getCareerRoadmaps() {

  return apiRequest('/career/roadmaps')

}


export function getCareerRoadmap(roadmapId) {

  return apiRequest(`/career/roadmaps/${roadmapId}`)

}


export function toggleRoadmapMilestone(milestoneId, isCompleted) {

  return apiRequest(`/career/milestones/${milestoneId}`, {
    method: 'PATCH',
    body: JSON.stringify({ is_completed: Boolean(isCompleted) }),
  })

}


export function deleteCareerRoadmap(roadmapId) {

  return apiRequest(`/career/roadmaps/${roadmapId}`, {
    method: 'DELETE',
  })

}


export function getAnalyticsSummary() {

  return apiRequest('/analytics/summary')

}


export function getAnalyticsDashboard() {

  return apiRequest('/analytics/dashboard')

}


export function changePassword(payload) {

  return apiRequest('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

}


export function getUserSettings() {

  return apiRequest('/settings')

}


export function updateUserSettings(payload) {

  return apiRequest('/settings', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })

}


export function getAdminOverview() {

  return apiRequest('/admin/overview')

}


export function getAdminUsers({ limit = 50, offset = 0, search = '' } = {}) {

  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  })
  if (search && search.trim()) {
    params.set('search', search.trim())
  }
  return apiRequest(`/admin/users?${params.toString()}`)

}


export function updateAdminUserStatus(userId, payload) {

  return apiRequest(`/admin/users/${userId}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })

}


export function getAdminAuditLogs(limit = 50) {

  return apiRequest(`/admin/audit-logs?limit=${encodeURIComponent(limit)}`)

}


export function getAdminStorageAudit() {

  return apiRequest('/admin/storage-audit')

}

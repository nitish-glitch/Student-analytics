
const API_BASE_URL = 'http://127.0.0.1:8000'

const TOKEN_KEY = 'eduai_access_token'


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

export function getCurrentStudent() {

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


// 16. Download original PDF

export async function downloadDocument(
  documentId,
  originalFilename = 'document.pdf'
) {

  // Retrieve PDF with JWT authentication

  const blob = await apiRequest(
    `/documents/${documentId}/download`,
    {
      responseType: 'blob',
    }
  )


  // Create a temporary browser download URL

  const objectUrl = URL.createObjectURL(
    blob
  )


  // Create temporary download link

  const link = document.createElement('a')

  link.href = objectUrl

  link.download = originalFilename


  try {

    document.body.appendChild(link)

    link.click()

  } finally {

    link.remove()

    // Release temporary browser memory

    setTimeout(() => {

      URL.revokeObjectURL(objectUrl)

    }, 1000)

  }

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

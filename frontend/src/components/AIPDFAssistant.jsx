
import { useEffect, useRef, useState } from 'react'

import {
  getSubjects,
  getDocuments,
  uploadDocument,
  extractDocumentText,
  getDocumentText,
  downloadDocument,
  deleteDocument,
  getDocumentAIStatus,
} from '../services/api'
import { AIToolModal } from './pdf-ai/AIToolModal'


// =====================================
// CONFIGURATION
// =====================================

const MAX_FILE_SIZE = 20 * 1024 * 1024

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50'


// =====================================
// PDF STATUS CONFIGURATION
// =====================================

const STATUS_CONFIG = {

  pending: {
    label: 'Pending extraction',
    style: 'bg-amber-50 text-amber-700',
  },

  processing: {
    label: 'Processing',
    style: 'bg-blue-50 text-blue-700',
  },

  completed: {
    label: 'Completed',
    style: 'bg-emerald-50 text-emerald-700',
  },

  no_text: {
    label: 'No readable text',
    style: 'bg-orange-50 text-orange-700',
  },

  failed: {
    label: 'Extraction failed',
    style: 'bg-red-50 text-red-700',
  },

}


// =====================================
// FORMAT FILE SIZE
// =====================================

function formatFileSize(bytes) {

  if (bytes < 1024) {
    return `${bytes} B`
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KiB`
  }

  return (
    `${(bytes / (1024 * 1024)).toFixed(2)} MiB`
  )

}


// =====================================
// FORMAT UPLOAD DATE
// =====================================

function formatDate(value) {

  if (!value) return 'Not available'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return 'Not available'
  }

  return date.toLocaleDateString(
    'en-IN',
    {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }
  )

}


// =====================================
// REUSABLE STATISTICS CARD
// =====================================

function StatCard({
  label,
  value,
  symbol,
  colorClass,
}) {

  return (

    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

      <div
        className={`mb-3 flex h-11 w-11 items-center justify-center rounded-xl text-xl ${colorClass}`}
      >
        {symbol}
      </div>

      <p className="text-2xl font-bold text-slate-900">
        {value}
      </p>

      <p className="mt-1 text-xs font-medium text-slate-500">
        {label}
      </p>

    </div>

  )

}


// =====================================
// MAIN AI PDF ASSISTANT COMPONENT
// =====================================

export function AIPDFAssistant({
  onNavigate,
  initialSubjectId = null,
}) {

  // Backend data

  const [subjects, setSubjects] =
    useState([])

  const [documents, setDocuments] =
    useState([])


  // Loading and messages

  const [loading, setLoading] =
    useState(true)

  const [loadError, setLoadError] =
    useState('')

  const [error, setError] =
    useState('')

  const [success, setSuccess] =
    useState('')

  const [reloadKey, setReloadKey] =
    useState(0)


  // Upload form

  const [selectedSubject, setSelectedSubject] =
    useState(
      initialSubjectId != null
        ? String(initialSubjectId)
        : ''
    )

  const [selectedFile, setSelectedFile] =
    useState(null)

  const [uploading, setUploading] =
    useState(false)

  const [isDragging, setIsDragging] =
    useState(false)

  const fileInputRef = useRef(null)


  // Document filtering

  const [subjectFilter, setSubjectFilter] =
    useState(
      initialSubjectId != null
        ? String(initialSubjectId)
        : 'all'
    )

  const [searchQuery, setSearchQuery] =
    useState('')


  // Document operations

  const [busyDocumentId, setBusyDocumentId] =
    useState(null)

  const [busyAction, setBusyAction] =
    useState('')


  // Extracted text viewer

  const [viewedDocument, setViewedDocument] =
    useState(null)


  // Delete confirmation

  const [documentToDelete, setDocumentToDelete] =
    useState(null)


  // AI Tools modal & service status

  const [aiStatus, setAiStatus] =
    useState(null)

  const [activeAITool, setActiveAITool] =
    useState(null)


  const isBusy =
    uploading || busyDocumentId !== null


  // =====================================
  // LOAD SUBJECTS AND DOCUMENTS
  // =====================================

  useEffect(() => {

    let cancelled = false

    async function loadData() {

      setLoading(true)
      setLoadError('')

      try {

        const [
          subjectData,
          documentData,
          aiStatusResult,
        ] = await Promise.all([

          getSubjects(),

          getDocuments(),

          getDocumentAIStatus().catch(() => null),

        ])


        if (
          !Array.isArray(subjectData) ||
          !Array.isArray(documentData)
        ) {

          throw new Error(
            'Invalid data received from the backend.'
          )

        }


        if (cancelled) return


        setSubjects(subjectData)

        setDocuments(documentData)

        setAiStatus(aiStatusResult)


        // Preserve a valid selected subject

        setSelectedSubject((previous) => {

          const exists = subjectData.some(
            (subject) =>
              String(subject.id) === previous
          )

          if (exists) return previous

          return subjectData.length > 0
            ? String(subjectData[0].id)
            : ''

        })


        // Preserve a valid document filter

        setSubjectFilter((previous) => {

          if (previous === 'all') {
            return previous
          }

          const exists = subjectData.some(
            (subject) =>
              String(subject.id) === previous
          )

          return exists
            ? previous
            : 'all'

        })

      } catch (err) {

        if (!cancelled) {

          setLoadError(
            err.message ||
            'Unable to load your PDF workspace.'
          )

        }

      } finally {

        if (!cancelled) {
          setLoading(false)
        }

      }

    }


    loadData()


    return () => {

      cancelled = true

    }

  }, [reloadKey])


  // =====================================
  // CLEAR MESSAGES
  // =====================================

  function clearMessages() {

    setError('')
    setSuccess('')

  }


  // =====================================
  // VALIDATE SELECTED PDF
  // =====================================

  function validateAndSelectFile(file) {

    if (isBusy || loading) return

    clearMessages()


    // Remove old selected file

    setSelectedFile(null)

    if (fileInputRef.current) {

      fileInputRef.current.value = ''

    }


    if (!file) return


    // Validate extension

    if (
      !file.name.toLowerCase().endsWith('.pdf')
    ) {

      setError(
        'Please select a PDF document.'
      )

      return

    }


    // Validate empty file

    if (file.size === 0) {

      setError(
        'The selected PDF file is empty.'
      )

      return

    }


    // Validate maximum file size

    if (file.size > MAX_FILE_SIZE) {

      setError(
        'PDF file size cannot exceed 20 MiB.'
      )

      return

    }


    setSelectedFile(file)

  }


  // =====================================
  // HANDLE DRAG AND DROP
  // =====================================

  function handleDrop(event) {

    event.preventDefault()

    setIsDragging(false)

    if (isBusy || loading) return


    const files = event.dataTransfer.files

    if (files.length !== 1) {

      setSelectedFile(null)

      if (fileInputRef.current) {

        fileInputRef.current.value = ''

      }

      setError(
        'Please upload one PDF at a time.'
      )

      return

    }

    validateAndSelectFile(files[0])

  }


  // =====================================
  // REMOVE SELECTED FILE
  // =====================================

  function handleRemoveFile() {

    if (uploading) return

    setSelectedFile(null)

    if (fileInputRef.current) {

      fileInputRef.current.value = ''

    }

  }


  // =====================================
  // UPLOAD PDF
  // =====================================

  async function handleUpload(event) {

    event.preventDefault()

    if (isBusy) return

    clearMessages()


    if (!selectedSubject) {

      setError(
        'Please select a subject.'
      )

      return

    }


    if (!selectedFile) {

      setError(
        'Please choose a PDF document.'
      )

      return

    }


    setUploading(true)


    try {

      const newDocument =
        await uploadDocument(
          Number(selectedSubject),
          selectedFile
        )


      // Add uploaded document to React state

      setDocuments((previous) => [

        newDocument,

        ...previous,

      ])


      // Show uploaded document immediately

      setSubjectFilter(
        String(newDocument.subject_id)
      )

      setSearchQuery('')


      // Clear upload form

      setSelectedFile(null)

      if (fileInputRef.current) {

        fileInputRef.current.value = ''

      }


      setSuccess(
        'PDF uploaded successfully! You can now extract its text.'
      )

    } catch (err) {

      setError(
        err.message ||
        'Unable to upload PDF.'
      )

    } finally {

      setUploading(false)

    }

  }


  // =====================================
  // EXTRACT PDF TEXT
  // =====================================

  async function handleExtract(documentItem) {

    if (isBusy) return

    clearMessages()

    setBusyDocumentId(documentItem.id)

    setBusyAction('extract')


    try {

      const updatedDocument =
        await extractDocumentText(
          documentItem.id
        )


      // Update document processing status

      setDocuments((previous) =>

        previous.map((item) =>

          item.id === updatedDocument.id

            ? updatedDocument

            : item

        )

      )


      // Check actual extraction result

      if (
        updatedDocument.extraction_status
        === 'completed'
      ) {

        setSuccess(
          'PDF text extracted successfully!'
        )

      } else {

        setError(

          updatedDocument.extraction_error ||

          'PDF extraction did not complete successfully.'

        )

      }

    } catch (err) {

      setError(
        err.message ||
        'Unable to extract PDF text.'
      )

    } finally {

      setBusyDocumentId(null)

      setBusyAction('')

    }

  }


  // =====================================
  // VIEW EXTRACTED TEXT
  // =====================================

  async function handleViewText(documentItem) {

    if (isBusy) return

    clearMessages()

    setBusyDocumentId(documentItem.id)

    setBusyAction('view')


    try {

      const result =
        await getDocumentText(
          documentItem.id
        )


      if (
        result.extraction_status !== 'completed' ||
        !result.extracted_text
      ) {

        throw new Error(

          result.extraction_error ||

          'No extracted text is available.'

        )

      }


      setViewedDocument(result)

    } catch (err) {

      setError(
        err.message ||
        'Unable to retrieve extracted text.'
      )

    } finally {

      setBusyDocumentId(null)

      setBusyAction('')

    }

  }


  // =====================================
  // DOWNLOAD ORIGINAL PDF
  // =====================================

  async function handleDownload(documentItem) {

    if (isBusy) return

    clearMessages()

    setBusyDocumentId(documentItem.id)

    setBusyAction('download')


    try {

      await downloadDocument(

        documentItem.id,

        documentItem.original_filename

      )

      setSuccess(
        'PDF download started.'
      )

    } catch (err) {

      setError(
        err.message ||
        'Unable to download PDF.'
      )

    } finally {

      setBusyDocumentId(null)

      setBusyAction('')

    }

  }


  // =====================================
  // DELETE PDF DOCUMENT
  // =====================================

  async function handleConfirmDelete() {

    if (!documentToDelete || isBusy) {
      return
    }

    clearMessages()

    setBusyDocumentId(
      documentToDelete.id
    )

    setBusyAction('delete')


    try {

      await deleteDocument(
        documentToDelete.id
      )


      setDocuments((previous) =>

        previous.filter(

          (item) =>
            item.id !== documentToDelete.id

        )

      )


      if (
        viewedDocument?.id ===
        documentToDelete.id
      ) {

        setViewedDocument(null)

      }


      setDocumentToDelete(null)

      setSuccess(
        'PDF document deleted successfully!'
      )

    } catch (err) {

      setError(
        err.message ||
        'Unable to delete PDF.'
      )

    } finally {

      setBusyDocumentId(null)

      setBusyAction('')

    }

  }


  // =====================================
  // SEARCH AND FILTER DOCUMENTS
  // =====================================

  const normalizedSearch =
    searchQuery.trim().toLowerCase()


  const filteredDocuments = documents.filter(
    (item) => {

      const matchesSubject =

        subjectFilter === 'all' ||

        String(item.subject_id) ===
          subjectFilter


      const matchesSearch =

        item.original_filename
          .toLowerCase()
          .includes(normalizedSearch)


      return matchesSubject && matchesSearch

    }
  )


  // =====================================
  // CALCULATE DOCUMENT STATISTICS
  // =====================================

  const completedCount = documents.filter(

    (item) =>
      item.extraction_status === 'completed'

  ).length


  const pendingCount = documents.filter(

    (item) =>

      item.extraction_status === 'pending' ||

      item.extraction_status === 'processing'

  ).length


  // =====================================
  // GET SUBJECT NAME
  // =====================================

  function getSubjectName(subjectId) {

    const subject = subjects.find(

      (item) => item.id === subjectId

    )

    return subject?.name ||
      'Unknown subject'

  }


  // =====================================
  // LOADING SCREEN
  // =====================================

  if (loading) {

    return (

      <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">

        <div className="mx-auto mb-4 h-9 w-9 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />

        <p className="text-sm font-medium text-slate-500">
          Loading your PDF workspace...
        </p>

      </div>

    )

  }


  // =====================================
  // LOADING ERROR
  // =====================================

  if (loadError) {

    return (

      <div className="rounded-2xl border border-red-200 bg-white p-10 text-center">

        <h2 className="text-lg font-bold text-slate-900">
          Unable to load PDF workspace
        </h2>

        <p className="mt-3 text-sm text-red-600">
          {loadError}
        </p>

        <button
          type="button"
          onClick={() =>
            setReloadKey((previous) => previous + 1)
          }
          className="mt-5 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Try Again
        </button>

      </div>

    )

  }


  // =====================================
  // MAIN INTERFACE
  // =====================================

  return (

    <div className="space-y-5">

      {/* Page Header */}

      <section className="rounded-2xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-purple-700 p-6 text-white shadow-sm sm:p-8">

        <div className="flex flex-wrap items-center justify-between gap-5">

          <div>

            <h1 className="text-2xl font-bold sm:text-3xl">
              AI PDF Assistant
            </h1>

            <p className="mt-2 max-w-xl text-sm leading-relaxed text-indigo-100">
              Upload, organize and transform your
              study materials into intelligent
              learning resources.
            </p>

          </div>

          <div
            aria-hidden="true"
            className="rounded-2xl bg-white/15 p-5 text-5xl"
          >
            📚
          </div>

        </div>

      </section>


      {/* Statistics */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">

        <StatCard
          label="Total PDFs"
          value={documents.length}
          symbol="📄"
          colorClass="bg-indigo-50"
        />

        <StatCard
          label="Processed PDFs"
          value={completedCount}
          symbol="✅"
          colorClass="bg-emerald-50"
        />

        <StatCard
          label="Pending Processing"
          value={pendingCount}
          symbol="⏳"
          colorClass="bg-amber-50"
        />

      </div>


      {/* Success Message */}

      {success && (

        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
        >

          <span>{success}</span>

          <button
            type="button"
            onClick={() => setSuccess('')}
            className="text-xs font-semibold hover:underline"
          >
            Dismiss
          </button>

        </div>

      )}


      {/* Error Message */}

      {error && !documentToDelete && (

        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >

          <span className="whitespace-pre-line">
            {error}
          </span>

          <button
            type="button"
            onClick={() => setError('')}
            className="text-xs font-semibold hover:underline"
          >
            Dismiss
          </button>

        </div>

      )}


      {/* Upload Section */}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

        <h2 className="text-lg font-bold text-slate-900">
          Upload Study Material
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          Select a subject and upload your PDF notes,
          textbooks or lecture materials.
        </p>


        {subjects.length === 0 ? (

          <div className="mt-5 rounded-xl border border-dashed border-indigo-200 bg-indigo-50 p-8 text-center">

            <p className="text-3xl">
              📂
            </p>

            <h3 className="mt-3 font-semibold text-slate-900">
              Create a subject first
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              You need at least one subject before
              uploading study materials.
            </p>

            {onNavigate && (

              <button
                type="button"
                onClick={() =>
                  onNavigate('subject-workspace')
                }
                className="mt-5 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Go to Subject Workspace
              </button>

            )}

          </div>

        ) : (

          <form
            onSubmit={handleUpload}
            className="mt-5 space-y-4"
          >

            {/* Subject Selector */}

            <div>

              <label
                htmlFor="pdf-subject"
                className="mb-2 block text-xs font-semibold text-slate-600"
              >
                Select Subject *
              </label>

              <select
                id="pdf-subject"
                value={selectedSubject}
                onChange={(event) =>
                  setSelectedSubject(event.target.value)
                }
                disabled={isBusy}
                required
                className={INPUT_CLASS}
              >

                <option value="">
                  Choose a subject
                </option>

                {subjects.map((subject) => (

                  <option
                    key={subject.id}
                    value={subject.id}
                  >
                    {subject.name} ({subject.code})
                  </option>

                ))}

              </select>

            </div>


            {/* Drag and Drop Area */}

            <div

              onDragOver={(event) => {

                event.preventDefault()

                if (!isBusy) {
                  setIsDragging(true)
                }

              }}

              onDragLeave={() =>
                setIsDragging(false)
              }

              onDrop={handleDrop}

              className={`rounded-2xl border-2 border-dashed p-8 text-center transition ${
                isDragging

                  ? 'border-indigo-600 bg-indigo-100'

                  : 'border-indigo-200 bg-indigo-50/40'
              }`}

            >

              <div
                aria-hidden="true"
                className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-100 text-3xl"
              >
                📤
              </div>

              <h3 className="mt-4 font-semibold text-slate-900">
                Drag and drop your PDF here
              </h3>

              <p className="mt-2 text-xs text-slate-500">
                PDF files only. Maximum size: 20 MiB.
              </p>


              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                onChange={(event) =>
                  validateAndSelectFile(
                    event.target.files?.[0]
                  )
                }
                disabled={isBusy}
                className="hidden"
              />


              <button
                type="button"
                onClick={() =>
                  fileInputRef.current?.click()
                }
                disabled={isBusy}
                className="mt-5 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >
                Choose PDF
              </button>

            </div>


            {/* Selected PDF */}

            {selectedFile && (

              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">

                <div className="flex min-w-0 items-center gap-3">

                  <span className="text-2xl">
                    📄
                  </span>

                  <div className="min-w-0">

                    <p className="break-all text-sm font-semibold text-slate-800">
                      {selectedFile.name}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      {formatFileSize(
                        selectedFile.size
                      )}
                    </p>

                  </div>

                </div>

                <button
                  type="button"
                  onClick={handleRemoveFile}
                  disabled={uploading}
                  className="shrink-0 text-xs font-semibold text-red-600 hover:underline disabled:opacity-50"
                >
                  Remove
                </button>

              </div>

            )}


            {/* Upload Button */}

            <div className="flex justify-end">

              <button
                type="submit"
                disabled={
                  !selectedFile ||
                  !selectedSubject ||
                  isBusy
                }
                className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {uploading
                  ? 'Uploading PDF...'
                  : 'Upload PDF'}
              </button>

            </div>


            {uploading && (

              <div
                role="status"
                className="flex items-center gap-3 rounded-xl bg-indigo-50 p-4"
              >

                <div className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" />

                <p className="text-sm text-indigo-700">
                  Uploading your PDF to the server...
                </p>

              </div>

            )}

          </form>

        )}

      </section>


      {/* Document Filters */}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-3">

          <div>

            <h2 className="text-lg font-bold text-slate-900">
              Your Documents
            </h2>

            <p className="mt-1 text-xs text-slate-500">
              Manage your uploaded study materials.
            </p>

          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={() =>
              setReloadKey((previous) => previous + 1)
            }
            className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            Refresh
          </button>

        </div>


        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">

          <input
            type="search"
            value={searchQuery}
            onChange={(event) =>
              setSearchQuery(event.target.value)
            }
            placeholder="Search PDF documents..."
            aria-label="Search PDF documents"
            className={INPUT_CLASS}
          />


          <select
            value={subjectFilter}
            onChange={(event) =>
              setSubjectFilter(event.target.value)
            }
            aria-label="Filter documents by subject"
            className={INPUT_CLASS}
          >

            <option value="all">
              All Subjects
            </option>

            {subjects.map((subject) => (

              <option
                key={subject.id}
                value={subject.id}
              >
                {subject.name}
              </option>

            ))}

          </select>

        </div>

      </section>


      {/* Empty Document State */}

      {documents.length === 0 && (

        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">

          <div className="text-4xl">
            📁
          </div>

          <h3 className="mt-4 font-bold text-slate-900">
            No PDFs uploaded yet
          </h3>

          <p className="mt-2 text-sm text-slate-500">
            Upload your first PDF to begin your
            intelligent learning journey.
          </p>

        </div>

      )}


      {/* No Search Results */}

      {documents.length > 0 &&
        filteredDocuments.length === 0 && (

          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">

            <h3 className="font-semibold text-slate-800">
              No matching documents
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              Try another search or subject filter.
            </p>

            <button
              type="button"
              onClick={() => {

                setSearchQuery('')
                setSubjectFilter('all')

              }}
              className="mt-4 text-sm font-semibold text-indigo-600 hover:underline"
            >
              Clear Filters
            </button>

          </div>

        )}


      {/* Document Cards */}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">

        {filteredDocuments.map((item) => {

          const statusInfo =

            STATUS_CONFIG[item.extraction_status] ||

            {
              label: 'Unknown status',
              style: 'bg-slate-100 text-slate-600',
            }


          const isCompleted =
            item.extraction_status === 'completed'


          const isProcessing =
            item.extraction_status === 'processing'


          const isCurrentDocumentBusy =
            busyDocumentId === item.id


          return (

            <article
              key={item.id}
              className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md"
            >

              {/* PDF Information */}

              <div className="flex items-start gap-3">

                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-red-50 text-2xl">
                  📄
                </div>

                <div className="min-w-0 flex-1">

                  <h3 className="break-all text-sm font-bold text-slate-900">
                    {item.original_filename}
                  </h3>

                  <p className="mt-1 text-xs text-indigo-600">
                    {getSubjectName(item.subject_id)}
                  </p>

                  <p className="mt-2 text-xs text-slate-500">

                    {formatFileSize(item.file_size)}

                    {' · '}

                    {item.page_count != null
                      ? `${item.page_count} pages`
                      : 'Page count pending'}

                  </p>

                  <p className="mt-1 text-xs text-slate-400">
                    Uploaded: {formatDate(item.created_at)}
                  </p>

                </div>

              </div>


              {/* Extraction Status */}

              <div className="mt-4">

                <span
                  className={`inline-flex rounded-full px-3 py-1.5 text-xs font-semibold ${statusInfo.style}`}
                >

                  {isCurrentDocumentBusy &&
                    busyAction === 'extract'

                    ? 'Extracting text...'

                    : statusInfo.label}

                </span>

              </div>


              {/* Processing Error */}

              {item.extraction_error && (

                <p className="mt-3 break-words rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-700">
                  {item.extraction_error}
                </p>

              )}


              {/* Document Actions */}

              <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">

                {isCompleted ? (

                  <button
                    type="button"
                    onClick={() =>
                      handleViewText(item)
                    }
                    disabled={isBusy}
                    className="rounded-lg bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                  >
                    {isCurrentDocumentBusy &&
                      busyAction === 'view'

                      ? 'Loading text...'

                      : 'View Text'}
                  </button>

                ) : (

                  <button
                    type="button"
                    onClick={() =>
                      handleExtract(item)
                    }
                    disabled={
                      isBusy || isProcessing
                    }
                    className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {isCurrentDocumentBusy &&
                      busyAction === 'extract'

                      ? 'Extracting...'

                      : isProcessing

                        ? 'Processing...'

                        : item.extraction_status === 'failed'

                          ? 'Retry Extraction'

                          : 'Extract Text'}
                  </button>

                )}


                <button
                  type="button"
                  onClick={() =>
                    handleDownload(item)
                  }
                  disabled={isBusy}
                  className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
                >
                  {isCurrentDocumentBusy &&
                    busyAction === 'download'

                    ? 'Downloading...'

                    : 'Download'}
                </button>


                <button
                  type="button"
                  onClick={() => {

                    clearMessages()

                    setDocumentToDelete(item)

                  }}
                  disabled={
                    isBusy || isProcessing
                  }
                  className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-100 disabled:opacity-50"
                >
                  Delete
                </button>

              </div>


              {/* AI Learning Tools */}

              <div className="mt-4 border-t border-slate-100 pt-4">

                <p className="mb-3 text-xs font-semibold text-slate-500">
                  {isCompleted
                    ? 'AI Learning Tools'
                    : 'AI Learning Tools (Extract text first)'}
                </p>

                <div className="grid grid-cols-2 gap-2">

                  {[
                    { id: 'summary', label: '✨ AI Summary' },
                    { id: 'notes', label: '📝 Generate Notes' },
                    { id: 'questions', label: '📋 Important Questions' },
                    { id: 'chat', label: '💬 Chat with PDF' },
                  ].map((tool) => (

                    <button
                      key={tool.id}
                      type="button"
                      disabled={!isCompleted || isBusy}
                      onClick={() =>
                        setActiveAITool({
                          documentItem: item,
                          tab: tool.id,
                        })
                      }
                      title={
                        isCompleted
                          ? `Open ${tool.label}`
                          : 'Extract PDF text first to enable this tool'
                      }
                      className={`rounded-xl border p-3 text-xs font-semibold transition ${
                        isCompleted
                          ? 'border-indigo-100 bg-indigo-50/70 text-indigo-700 hover:bg-indigo-100 disabled:opacity-50'
                          : 'cursor-not-allowed border-slate-100 bg-slate-50 font-medium text-slate-400'
                      }`}
                    >
                      {tool.label}
                    </button>

                  ))}

                </div>

              </div>

            </article>

          )

        })}

      </div>


      {/* ================================= */}
      {/* EXTRACTED TEXT VIEWER             */}
      {/* ================================= */}

      {viewedDocument && (

        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pdf-viewer-title"
            className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-xl"
          >

            <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5">

              <div className="min-w-0">

                <h2
                  id="pdf-viewer-title"
                  className="break-all text-lg font-bold text-slate-900"
                >
                  {viewedDocument.original_filename}
                </h2>

                <p className="mt-1 text-xs text-slate-500">

                  {viewedDocument.page_count} pages

                  {' · '}

                  {(viewedDocument.extracted_text || '')
                    .length
                    .toLocaleString('en-IN')} characters

                </p>

              </div>


              <button
                type="button"
                onClick={() =>
                  setViewedDocument(null)
                }
                className="shrink-0 rounded-lg bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-200"
              >
                Close
              </button>

            </div>


            <div className="min-h-0 flex-1 overflow-y-auto p-5">

              <div className="mb-4 rounded-xl bg-indigo-50 p-4 text-xs leading-relaxed text-indigo-700">
                This is the readable text extracted from
                your PDF. Original page references are
                preserved where text was available.
              </div>

              <pre className="whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-5 font-sans text-sm leading-7 text-slate-700">
                {viewedDocument.extracted_text}
              </pre>

            </div>

          </div>

        </div>

      )}


      {/* ================================= */}
      {/* DELETE CONFIRMATION               */}
      {/* ================================= */}

      {documentToDelete && (

        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">

          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-pdf-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >

            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-2xl">
              🗑️
            </div>

            <h2
              id="delete-pdf-title"
              className="text-lg font-bold text-slate-900"
            >
              Delete PDF Document?
            </h2>

            <p className="mt-3 break-words text-sm leading-relaxed text-slate-600">

              Are you sure you want to delete{' '}

              <strong>
                {documentToDelete.original_filename}
              </strong>

              ? The document and its extracted text
              will no longer be available in EduAI.

            </p>


            {error && (

              <p
                role="alert"
                className="mt-3 whitespace-pre-line rounded-lg bg-red-50 p-3 text-sm text-red-700"
              >
                {error}
              </p>

            )}


            <div className="mt-6 flex justify-end gap-3">

              <button
                type="button"
                onClick={() => {

                  setDocumentToDelete(null)

                  setError('')

                }}
                disabled={isBusy}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>


              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isBusy}
                className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {busyAction === 'delete'

                  ? 'Deleting...'

                  : 'Delete PDF'}
              </button>

            </div>

          </div>

        </div>

      )}


      {/* ================================= */}
      {/* AI LEARNING TOOLS MODAL           */}
      {/* ================================= */}

      {activeAITool && (

        <AIToolModal
          documentItem={activeAITool.documentItem}
          initialTab={activeAITool.tab}
          aiStatus={aiStatus}
          onClose={() => setActiveAITool(null)}
        />

      )}

    </div>

  )

}

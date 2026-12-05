
import { useEffect, useState } from 'react'

import {
  createSubject,
  getSubjects,
  updateSubject,
  deleteSubject,
  getDocuments,
} from '../services/api'


// Empty subject form
const EMPTY_FORM = {
  name: '',
  code: '',
  description: '',
}


// Common input styling
const INPUT_CLASS =
  'w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50'


// Subject card colors
const CARD_COLORS = [
  'bg-blue-50 text-blue-600',
  'bg-purple-50 text-purple-600',
  'bg-emerald-50 text-emerald-600',
  'bg-amber-50 text-amber-600',
  'bg-pink-50 text-pink-600',
  'bg-indigo-50 text-indigo-600',
]


// =====================================
// REUSABLE STATISTICS CARD
// =====================================

function StatCard({ label, value, symbol }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-xl">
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
// MAIN SUBJECT WORKSPACE
// =====================================

export function SubjectWorkspace({ onOpenWorkspace }) {

  // Store subjects and document metadata retrieved from MySQL
  const [subjects, setSubjects] = useState([])
  const [documents, setDocuments] = useState([])

  // Loading and saving states
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Search state
  const [searchQuery, setSearchQuery] = useState('')

  // Form states
  const [formMode, setFormMode] = useState(null)

  const [formData, setFormData] =
    useState({ ...EMPTY_FORM })

  const [editingSubject, setEditingSubject] =
    useState(null)

  // Delete confirmation state
  const [subjectToDelete, setSubjectToDelete] =
    useState(null)

  const [deleting, setDeleting] = useState(false)

  // Messages
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [loadError, setLoadError] = useState('')
  const [documentsError, setDocumentsError] = useState('')

  const [reloadKey, setReloadKey] = useState(0)


  // =====================================
  // LOAD SUBJECTS AND PDF COUNTS FROM BACKEND
  // =====================================

  useEffect(() => {

    let cancelled = false

    async function loadSubjects() {

      setLoading(true)
      setLoadError('')
      setDocumentsError('')

      try {

        const [
          subjectsResult,
          documentsResult,
        ] = await Promise.allSettled([
          getSubjects(),
          getDocuments(),
        ])

        if (subjectsResult.status === 'rejected') {
          throw subjectsResult.reason
        }

        if (!Array.isArray(subjectsResult.value)) {
          throw new Error('Invalid subject data received.')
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
              'Unable to load study material counts.'
            )
          }
        }

      } catch (err) {

        if (!cancelled) {
          setLoadError(
            err.message || 'Unable to load subjects.'
          )
        }

      } finally {

        if (!cancelled) {
          setLoading(false)
        }

      }

    }

    loadSubjects()

    return () => {
      cancelled = true
    }

  }, [reloadKey])


  // =====================================
  // OPEN ADD SUBJECT FORM
  // =====================================

  function handleAddSubject() {

    setFormData({ ...EMPTY_FORM })
    setEditingSubject(null)
    setFormMode('add')
    setError('')
    setSuccess('')

  }


  // =====================================
  // OPEN EDIT SUBJECT FORM
  // =====================================

  function handleEditSubject(subject) {

    setEditingSubject(subject)

    setFormData({
      name: subject.name,
      code: subject.code,
      description: subject.description || '',
    })

    setFormMode('edit')

    setError('')
    setSuccess('')

  }


  // =====================================
  // HANDLE INPUT CHANGES
  // =====================================

  function handleChange(event) {

    const { name, value } = event.target

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }))

  }


  // =====================================
  // CLOSE SUBJECT FORM
  // =====================================

  function handleCloseForm() {

    if (saving) return

    setFormMode(null)
    setEditingSubject(null)
    setFormData({ ...EMPTY_FORM })
    setError('')

  }


  // =====================================
  // CREATE OR UPDATE SUBJECT
  // =====================================

  async function handleSaveSubject(event) {

    event.preventDefault()

    if (saving) return

    setError('')
    setSuccess('')

    const name = formData.name.trim()

    const code =
      formData.code.trim().toUpperCase()

    const description =
      formData.description.trim()


    // Frontend validation
    if (name.length < 2 || name.length > 150) {

      setError(
        'Subject name must contain 2 to 150 characters.'
      )

      return

    }

    if (code.length < 1 || code.length > 20) {

      setError(
        'Subject code must contain 1 to 20 characters.'
      )

      return

    }

    if (description.length > 500) {

      setError(
        'Description cannot exceed 500 characters.'
      )

      return

    }


    const subjectData = {
      name,
      code,
      description: description || null,
    }

    setSaving(true)

    try {

      if (formMode === 'add') {

        const newSubject =
          await createSubject(subjectData)

        setSubjects((previous) => [
          newSubject,
          ...previous,
        ])

        setSuccess(
          'Subject created successfully!'
        )

      } else if (
        formMode === 'edit' &&
        editingSubject
      ) {

        const updatedSubject =
          await updateSubject(
            editingSubject.id,
            subjectData
          )

        setSubjects((previous) =>
          previous.map((subject) =>
            subject.id === updatedSubject.id
              ? updatedSubject
              : subject
          )
        )

        setSuccess(
          'Subject updated successfully!'
        )

      }

      setFormMode(null)
      setEditingSubject(null)
      setFormData({ ...EMPTY_FORM })

    } catch (err) {

      setError(
        err.message || 'Unable to save subject.'
      )

    } finally {

      setSaving(false)

    }

  }


  // =====================================
  // OPEN DELETE CONFIRMATION
  // =====================================

  function handleDeleteClick(subject) {

    setSubjectToDelete(subject)

    setError('')
    setSuccess('')

  }


  // =====================================
  // PERMANENTLY DELETE SUBJECT
  // =====================================

  async function handleConfirmDelete() {

    if (!subjectToDelete || deleting) return

    setDeleting(true)

    setError('')
    setSuccess('')

    try {

      await deleteSubject(subjectToDelete.id)

      setSubjects((previous) =>
        previous.filter(
          (subject) =>
            subject.id !== subjectToDelete.id
        )
      )

      setSubjectToDelete(null)

      setSuccess(
        'Subject deleted successfully!'
      )

    } catch (err) {

      setError(
        err.message || 'Unable to delete subject.'
      )

    } finally {

      setDeleting(false)

    }

  }


  // =====================================
  // SEARCH FILTER
  // =====================================

  const normalizedSearch =
    searchQuery.trim().toLowerCase()

  const filteredSubjects = subjects.filter(
    (subject) =>
      subject.name
        .toLowerCase()
        .includes(normalizedSearch) ||

      subject.code
        .toLowerCase()
        .includes(normalizedSearch) ||

      (subject.description || '')
        .toLowerCase()
        .includes(normalizedSearch)
  )

  const pdfCountsBySubject = documents.reduce(
    (counts, documentItem) => {
      const key = documentItem.subject_id
      counts[key] = (counts[key] || 0) + 1
      return counts
    },
    {}
  )


  // =====================================
  // SUBJECT WORKSPACE UI
  // =====================================

  return (

    <div className="space-y-5">

      {/* Page Heading */}

      <div className="flex flex-wrap items-center justify-between gap-4">

        <div>

          <h1 className="text-2xl font-bold text-slate-900">
            Subject Workspace
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Organize your subjects and learning resources.
          </p>

        </div>

        <button
          type="button"
          onClick={handleAddSubject}
          disabled={
            loading ||
            saving ||
            deleting ||
            Boolean(loadError)
          }
          className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
        >
          + Add Subject
        </button>

      </div>


      {/* Statistics Cards */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">

        <StatCard
          label="Total Subjects"
          value={
            loading || loadError
              ? '—'
              : subjects.length
          }
          symbol="📚"
        />

        <StatCard
          label={
            documentsError
              ? 'Study Materials — Unavailable'
              : 'Total Study Materials'
          }
          value={
            loading || loadError || documentsError
              ? '—'
              : documents.length
          }
          symbol="📄"
        />

        <StatCard
          label="Quizzes — Coming soon"
          value="—"
          symbol="📝"
        />

      </div>


      {/* Success Message */}

      {success && (

        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700"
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


      {/* General Error Message */}

      {error && !formMode && !subjectToDelete && (

        <div
          role="alert"
          className="whitespace-pre-line rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>

      )}


      {/* Document Metadata Warning */}

      {!loading && !loadError && documentsError && (

        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
        >
          Study material counts could not be retrieved ({documentsError}). Subject management remains available.
        </div>

      )}


      {/* Search Bar */}

      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">

        <span aria-hidden="true">🔍</span>

        <input
          type="search"
          value={searchQuery}
          onChange={(event) =>
            setSearchQuery(event.target.value)
          }
          aria-label="Search subjects"
          placeholder="Search by subject name or code..."
          className="w-full bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
        />

      </div>


      {/* Loading State */}

      {loading && (

        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">

          <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />

          <p className="text-sm font-medium text-slate-500">
            Loading your subjects...
          </p>

        </div>

      )}


      {/* Loading Error */}

      {!loading && loadError && (

        <div className="rounded-2xl border border-red-200 bg-white p-8 text-center">

          <h2 className="font-semibold text-slate-900">
            Unable to load subjects
          </h2>

          <p className="mt-2 text-sm text-red-600">
            {loadError}
          </p>

          <button
            type="button"
            onClick={() =>
              setReloadKey((previous) => previous + 1)
            }
            className="mt-5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Try Again
          </button>

        </div>

      )}


      {/* Empty Workspace */}

      {!loading &&
        !loadError &&
        subjects.length === 0 && (

          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">

            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-3xl">
              📚
            </div>

            <h2 className="text-lg font-bold text-slate-900">
              Create your first subject
            </h2>

            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-slate-500">
              Add your subjects to organize your
              future study materials, notes and quizzes.
            </p>

            <button
              type="button"
              onClick={handleAddSubject}
              className="mt-5 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              + Add Your First Subject
            </button>

          </div>

        )}


      {/* No Search Results */}

      {!loading &&
        !loadError &&
        subjects.length > 0 &&
        filteredSubjects.length === 0 && (

          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">

            <p className="font-semibold text-slate-800">
              No matching subjects found
            </p>

            <p className="mt-2 text-sm text-slate-500">
              Try searching with another name or code.
            </p>

            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-4 text-sm font-semibold text-indigo-600 hover:underline"
            >
              Clear Search
            </button>

          </div>

        )}


      {/* Subject Cards */}

      {!loading &&
        !loadError &&
        filteredSubjects.length > 0 && (

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">

            {filteredSubjects.map((subject) => {
              const pdfCount =
                pdfCountsBySubject[subject.id] || 0

              return (
              <article
                key={subject.id}
                className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md"
              >

                <div className="flex flex-wrap items-start justify-between gap-3">

                  <div
                    className={`max-w-full break-all rounded-xl px-4 py-3 text-sm font-bold ${
                      CARD_COLORS[
                        subject.id % CARD_COLORS.length
                      ]
                    }`}
                  >
                    {subject.code}
                  </div>

                  <div className="flex gap-2">

                    <button
                      type="button"
                      onClick={() =>
                        handleEditSubject(subject)
                      }
                      className="rounded-lg bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-600"
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleDeleteClick(subject)
                      }
                      className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-100"
                    >
                      Delete
                    </button>

                  </div>

                </div>


                <h2 className="mt-5 break-words text-lg font-bold text-slate-900">
                  {subject.name}
                </h2>

                <p className="mt-2 min-h-[44px] flex-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-500">
                  {subject.description ||
                    'No description provided.'}
                </p>


                <div className="mt-5 flex flex-wrap gap-3 border-t border-slate-100 pt-4">

                  {documentsError ? (

                    <span className="text-xs font-medium text-amber-700">
                      📄 Study material count unavailable
                    </span>

                  ) : (

                    <span className="text-xs font-medium text-slate-600">
                      {pdfCount === 0
                        ? '📄 No PDFs uploaded yet'
                        : pdfCount === 1
                          ? '📄 1 PDF material'
                          : `📄 ${pdfCount} PDF materials`}
                    </span>

                  )}

                </div>

                <button
                  type="button"
                  onClick={() =>
                    onOpenWorkspace?.(subject.id)
                  }
                  disabled={!onOpenWorkspace}
                  className="mt-4 w-full rounded-xl bg-indigo-50 px-4 py-3 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Open Workspace →
                </button>

              </article>

              )
            })}

          </div>

        )}


      {/* ================================= */}
      {/* ADD / EDIT SUBJECT MODAL           */}
      {/* ================================= */}

      {formMode && (

        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="subject-form-title"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
          >

            <div className="mb-5">

              <h2
                id="subject-form-title"
                className="text-xl font-bold text-slate-900"
              >
                {formMode === 'add'
                  ? 'Add New Subject'
                  : 'Edit Subject'}
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Enter your subject information below.
              </p>

            </div>


            {error && (

              <div
                role="alert"
                className="mb-4 whitespace-pre-line rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              >
                {error}
              </div>

            )}


            <form
              onSubmit={handleSaveSubject}
              className="space-y-4"
            >

              <div>

                <label
                  htmlFor="subject-name"
                  className="mb-2 block text-xs font-semibold text-slate-600"
                >
                  Subject Name *
                </label>

                <input
                  id="subject-name"
                  name="name"
                  type="text"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="e.g. Operating Systems"
                  minLength={2}
                  maxLength={150}
                  required
                  disabled={saving}
                  autoFocus
                  className={INPUT_CLASS}
                />

              </div>


              <div>

                <label
                  htmlFor="subject-code"
                  className="mb-2 block text-xs font-semibold text-slate-600"
                >
                  Subject Code *
                </label>

                <input
                  id="subject-code"
                  name="code"
                  type="text"
                  value={formData.code}
                  onChange={handleChange}
                  placeholder="e.g. OS"
                  maxLength={20}
                  required
                  disabled={saving}
                  className={INPUT_CLASS}
                />

                <p className="mt-1 text-xs text-slate-400">
                  Subject codes are automatically converted
                  to uppercase.
                </p>

              </div>


              <div>

                <label
                  htmlFor="subject-description"
                  className="mb-2 block text-xs font-semibold text-slate-600"
                >
                  Description (Optional)
                </label>

                <textarea
                  id="subject-description"
                  name="description"
                  value={formData.description}
                  onChange={handleChange}
                  placeholder="Write a short description..."
                  rows={4}
                  maxLength={500}
                  disabled={saving}
                  className={INPUT_CLASS}
                />

                <p className="mt-1 text-right text-xs text-slate-400">
                  {formData.description.length}/500
                </p>

              </div>


              <div className="flex justify-end gap-3 border-t border-slate-100 pt-5">

                <button
                  type="button"
                  onClick={handleCloseForm}
                  disabled={saving}
                  className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving
                    ? 'Saving...'
                    : formMode === 'add'
                      ? 'Create Subject'
                      : 'Save Changes'}
                </button>

              </div>

            </form>

          </div>

        </div>

      )}


      {/* ================================= */}
      {/* DELETE CONFIRMATION MODAL         */}
      {/* ================================= */}

      {subjectToDelete && (

        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">

          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-subject-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >

            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-2xl">
              🗑️
            </div>

            <h2
              id="delete-subject-title"
              className="text-lg font-bold text-slate-900"
            >
              Delete Subject?
            </h2>

            <p className="mt-3 break-words text-sm leading-relaxed text-slate-600">

              Are you sure you want to delete{' '}

              <strong>
                {subjectToDelete.name}
              </strong>

              ? This action cannot be undone.

            </p>


            {error && (

              <p
                role="alert"
                className="mt-3 whitespace-pre-line rounded-xl bg-red-50 p-3 text-sm text-red-700"
              >
                {error}
              </p>

            )}


            <div className="mt-6 flex justify-end gap-3">

              <button
                type="button"
                onClick={() => {
                  setSubjectToDelete(null)
                  setError('')
                }}
                disabled={deleting}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deleting
                  ? 'Deleting...'
                  : 'Delete Subject'}
              </button>

            </div>

          </div>

        </div>

      )}

    </div>

  )

}

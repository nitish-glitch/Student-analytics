import { useEffect, useRef, useState } from 'react'
import {
  analyzePYQPapers,
  deletePYQAnalysis,
  deletePYQPaper,
  downloadPYQPaper,
  extractPYQPaperText,
  getDocumentAIStatus,
  getPYQAnalyses,
  getPYQPapers,
  getPYQPaperText,
  getSubjects,
  uploadPYQPaper,
} from '../services/api'
import { BreakdownBarList, TopicFrequencyChart } from './pyq/PYQCharts'

const MAX_FILE_SIZE = 20 * 1024 * 1024

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-700 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50'

const STATUS_BADGES = {
  pending: 'bg-amber-50 text-amber-700',
  processing: 'bg-blue-50 text-blue-700',
  completed: 'bg-emerald-50 text-emerald-700',
  no_text: 'bg-orange-50 text-orange-700',
  failed: 'bg-red-50 text-red-700',
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`
}

export function PYQAnalysis({ onNavigate }) {
  const [subjects, setSubjects] = useState([])
  const [papers, setPapers] = useState([])
  const [analyses, setAnalyses] = useState([])
  const [aiStatus, setAiStatus] = useState(null)

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  // Upload form state
  const [uploadSubjectId, setUploadSubjectId] = useState('')
  const [examTitle, setExamTitle] = useState('')
  const [examYear, setExamYear] = useState(() => String(new Date().getFullYear()))
  const [semesterLabel, setSemesterLabel] = useState('Sem 4')
  const [totalMarks, setTotalMarks] = useState('')
  const [selectedFile, setSelectedFile] = useState(null)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef(null)

  // Filters & multi-paper selection
  const [filterSubjectId, setFilterSubjectId] = useState('all')
  const [filterYear, setFilterYear] = useState('all')
  const [filterSemester, setFilterSemester] = useState('all')
  const [selectedPaperIds, setSelectedPaperIds] = useState([])
  const [analysisTitle, setAnalysisTitle] = useState('')
  const [includeAI, setIncludeAI] = useState(false)
  const [consentConfirmed, setConsentConfirmed] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)

  // Operations & modals
  const [busyPaperId, setBusyPaperId] = useState(null)
  const [viewedPaper, setViewedPaper] = useState(null)
  const [paperToDelete, setPaperToDelete] = useState(null)
  const [activeAnalysisId, setActiveAnalysisId] = useState(null)
  const [questionSearch, setQuestionSearch] = useState('')

  useEffect(() => {
    let cancelled = false

    async function loadWorkspace() {
      setLoading(true)
      setLoadError('')

      try {
        const [subjectData, paperData, analysisData, statusData] = await Promise.all([
          getSubjects(),
          getPYQPapers(),
          getPYQAnalyses(),
          getDocumentAIStatus().catch(() => null),
        ])

        if (cancelled) return

        const validSubjects = Array.isArray(subjectData) ? subjectData : []
        const validPapers = Array.isArray(paperData) ? paperData : []
        const validAnalyses = Array.isArray(analysisData) ? analysisData : []

        setSubjects(validSubjects)
        setPapers(validPapers)
        setAnalyses(validAnalyses)
        setAiStatus(statusData)

        setUploadSubjectId((prev) =>
          validSubjects.some((s) => String(s.id) === prev)
            ? prev
            : validSubjects[0]
              ? String(validSubjects[0].id)
              : '',
        )
        setActiveAnalysisId((prev) =>
          validAnalyses.some((a) => a.id === prev)
            ? prev
            : validAnalyses[0]?.id ?? null,
        )
      } catch (err) {
        if (!cancelled) {
          setLoadError(err.message || 'Unable to load Previous Year Analysis workspace.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadWorkspace()
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  function getSubjectName(subjectId) {
    return subjects.find((s) => s.id === subjectId)?.name || 'Unknown subject'
  }

  function validateFile(file) {
    setError('')
    setSuccess('')
    if (!file) {
      setSelectedFile(null)
      return
    }
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('Please choose a valid PDF question paper.')
      return
    }
    if (file.size === 0 || file.size > MAX_FILE_SIZE) {
      setError('Question paper PDF must be between 1 byte and 20 MiB.')
      return
    }
    setSelectedFile(file)
  }

  async function handleUpload(event) {
    event.preventDefault()
    if (uploading) return
    setError('')
    setSuccess('')

    if (!uploadSubjectId || !examTitle.trim() || !semesterLabel.trim() || !selectedFile) {
      setError('Please complete all required upload fields and select a PDF.')
      return
    }

    const formData = new FormData()
    formData.append('subject_id', String(uploadSubjectId))
    formData.append('exam_title', examTitle.trim())
    formData.append('exam_year', String(examYear))
    formData.append('semester_label', semesterLabel.trim())
    if (totalMarks.trim()) {
      formData.append('total_marks', String(Number(totalMarks)))
    }
    formData.append('file', selectedFile)

    setUploading(true)
    try {
      const created = await uploadPYQPaper(formData)
      setPapers((prev) => [created, ...prev])
      setExamTitle('')
      setTotalMarks('')
      setSelectedFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      setSuccess('Question paper uploaded! Click Extract Text before running analysis.')
    } catch (err) {
      setError(err.message || 'Unable to upload question paper.')
    } finally {
      setUploading(false)
    }
  }

  async function handleExtract(paper) {
    setBusyPaperId(paper.id)
    setError('')
    setSuccess('')
    try {
      const updated = await extractPYQPaperText(paper.id)
      setPapers((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
      if (updated.extraction_status === 'completed') {
        setSuccess(`Extracted text from "${updated.exam_title}". Ready for analysis!`)
      } else {
        setError(updated.extraction_error || 'Extraction did not produce readable text.')
      }
    } catch (err) {
      setError(err.message || 'Unable to extract question paper text.')
    } finally {
      setBusyPaperId(null)
    }
  }

  async function handleViewText(paper) {
    setBusyPaperId(paper.id)
    setError('')
    try {
      const result = await getPYQPaperText(paper.id)
      setViewedPaper(result)
    } catch (err) {
      setError(err.message || 'Unable to load extracted paper text.')
    } finally {
      setBusyPaperId(null)
    }
  }

  async function handleDownload(paper) {
    setBusyPaperId(paper.id)
    setError('')
    try {
      await downloadPYQPaper(paper.id, paper.original_filename)
    } catch (err) {
      setError(err.message || 'Unable to download question paper.')
    } finally {
      setBusyPaperId(null)
    }
  }

  async function handleConfirmDeletePaper() {
    if (!paperToDelete) return
    setBusyPaperId(paperToDelete.id)
    setError('')
    try {
      await deletePYQPaper(paperToDelete.id)
      setPapers((prev) => prev.filter((p) => p.id !== paperToDelete.id))
      setSelectedPaperIds((prev) => prev.filter((id) => id !== paperToDelete.id))
      setPaperToDelete(null)
      setSuccess('Question paper deleted.')
    } catch (err) {
      setError(err.message || 'Unable to delete question paper.')
    } finally {
      setBusyPaperId(null)
    }
  }

  function togglePaperSelection(paper) {
    setError('')
    setSelectedPaperIds((prev) => {
      if (prev.includes(paper.id)) {
        return prev.filter((id) => id !== paper.id)
      }
      // Keep multi-paper selection scoped to one subject at a time
      const existingFirst = papers.find((p) => p.id === prev[0])
      if (existingFirst && existingFirst.subject_id !== paper.subject_id) {
        return [paper.id]
      }
      return [...prev, paper.id]
    })
  }

  async function handleRunAnalysis() {
    setError('')
    setSuccess('')

    const chosenPapers = papers.filter((p) => selectedPaperIds.includes(p.id))
    if (chosenPapers.length === 0) {
      setError('Select at least one extracted question paper to analyze.')
      return
    }

    const unready = chosenPapers.filter((p) => p.extraction_status !== 'completed')
    if (unready.length > 0) {
      setError('Extract text first for all selected question papers.')
      return
    }

    const subjectId = chosenPapers[0].subject_id
    setAnalyzing(true)
    try {
      const created = await analyzePYQPapers({
        subject_id: subjectId,
        paper_ids: chosenPapers.map((p) => p.id),
        analysis_title: analysisTitle.trim() || null,
        include_ai_recommendations: includeAI,
        consent_confirmed: consentConfirmed,
      })
      setAnalyses((prev) => [created, ...prev])
      setActiveAnalysisId(created.id)
      setAnalysisTitle('')
      setSuccess(`Analysis "${created.analysis_title}" completed and saved!`)
    } catch (err) {
      setError(err.message || 'Unable to analyze selected question papers.')
    } finally {
      setAnalyzing(false)
    }
  }

  async function handleDeleteAnalysis(analysisId) {
    setError('')
    try {
      await deletePYQAnalysis(analysisId)
      const remaining = analyses.filter((a) => a.id !== analysisId)
      setAnalyses(remaining)
      if (activeAnalysisId === analysisId) {
        setActiveAnalysisId(remaining[0]?.id ?? null)
      }
    } catch (err) {
      setError(err.message || 'Unable to delete saved analysis.')
    }
  }

  const availableYears = Array.from(new Set(papers.map((p) => p.exam_year))).sort((a, b) => b - a)
  const availableSemesters = Array.from(new Set(papers.map((p) => p.semester_label)))

  const filteredPapers = papers.filter((p) => {
    const matchSubject = filterSubjectId === 'all' || String(p.subject_id) === filterSubjectId
    const matchYear = filterYear === 'all' || String(p.exam_year) === filterYear
    const matchSem = filterSemester === 'all' || p.semester_label === filterSemester
    return matchSubject && matchYear && matchSem
  })

  const activeAnalysis = analyses.find((a) => a.id === activeAnalysisId) ?? null
  const normalizedQSearch = questionSearch.trim().toLowerCase()
  const visibleQuestions = (activeAnalysis?.extracted_questions || []).filter((q) => {
    if (!normalizedQSearch) return true
    return (
      q.question_text.toLowerCase().includes(normalizedQSearch) ||
      (q.unit || '').toLowerCase().includes(normalizedQSearch) ||
      String(q.exam_year).includes(normalizedQSearch)
    )
  })

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
        <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
        <p className="text-sm font-medium text-slate-500">Loading Previous Year Analysis...</p>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="rounded-2xl border border-red-200 bg-white p-10 text-center">
        <h2 className="text-lg font-bold text-slate-900">Unable to load PYQ workspace</h2>
        <p className="mt-2 text-sm text-red-600">{loadError}</p>
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="mt-5 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Try Again
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-[#4345E6] via-[#4D3CE0] to-[#6B21A8] p-6 text-white shadow-sm sm:p-7">
        <h1 className="text-2xl font-bold sm:text-3xl">Previous Year Question Paper Analysis</h1>
        <p className="mt-2 max-w-2xl text-sm text-indigo-100">
          Upload past exam papers, extract questions, detect repeated and similar questions,
          and inspect topic, unit, and marks patterns across years.
        </p>
      </section>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Uploaded Question Papers</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{papers.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Extracted Papers Ready</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">
            {papers.filter((p) => p.extraction_status === 'completed').length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Saved Analyses</p>
          <p className="mt-1 text-2xl font-bold text-indigo-600">{analyses.length}</p>
        </div>
      </div>

      {success && (
        <div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <span>{success}</span>
          <button type="button" onClick={() => setSuccess('')} className="text-xs font-semibold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="text-xs font-semibold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Upload Section */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-lg font-bold text-slate-900">Upload Previous Year Paper</h2>
        <p className="mt-1 text-xs text-slate-500">
          Organize question papers by subject, examination year, and semester (PDF up to 20 MiB).
        </p>

        {subjects.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-indigo-200 bg-indigo-50 p-6 text-center">
            <p className="text-sm font-semibold text-slate-800">Create a subject first</p>
            <p className="mt-1 text-xs text-slate-500">
              Add a subject in Subject Workspace before uploading question papers.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('subject-workspace')}
              className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Go to Subject Workspace
            </button>
          </div>
        ) : (
          <form onSubmit={handleUpload} className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-4">
              <label htmlFor="pyq-subject" className="mb-1.5 block text-xs font-semibold text-slate-600">
                Subject *
              </label>
              <select
                id="pyq-subject"
                value={uploadSubjectId}
                onChange={(e) => setUploadSubjectId(e.target.value)}
                required
                className={INPUT_CLASS}
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4">
              <label htmlFor="pyq-title" className="mb-1.5 block text-xs font-semibold text-slate-600">
                Examination Title *
              </label>
              <input
                id="pyq-title"
                type="text"
                value={examTitle}
                onChange={(e) => setExamTitle(e.target.value)}
                placeholder="e.g. End-Sem Examination"
                minLength={2}
                maxLength={150}
                required
                className={INPUT_CLASS}
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="pyq-year" className="mb-1.5 block text-xs font-semibold text-slate-600">
                Year *
              </label>
              <input
                id="pyq-year"
                type="number"
                min={1990}
                max={2100}
                value={examYear}
                onChange={(e) => setExamYear(e.target.value)}
                required
                className={INPUT_CLASS}
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="pyq-sem" className="mb-1.5 block text-xs font-semibold text-slate-600">
                Semester *
              </label>
              <input
                id="pyq-sem"
                type="text"
                value={semesterLabel}
                onChange={(e) => setSemesterLabel(e.target.value)}
                placeholder="e.g. Sem 4"
                maxLength={50}
                required
                className={INPUT_CLASS}
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="pyq-marks" className="mb-1.5 block text-xs font-semibold text-slate-600">
                Total Marks (Optional)
              </label>
              <input
                id="pyq-marks"
                type="number"
                min={1}
                max={500}
                value={totalMarks}
                onChange={(e) => setTotalMarks(e.target.value)}
                placeholder="e.g. 100"
                className={INPUT_CLASS}
              />
            </div>

            <div className="md:col-span-6">
              <label htmlFor="pyq-file" className="mb-1.5 block text-xs font-semibold text-slate-600">
                Question Paper PDF *
              </label>
              <input
                id="pyq-file"
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => validateFile(e.target.files?.[0])}
                className={INPUT_CLASS}
              />
            </div>

            <div className="flex items-end md:col-span-3">
              <button
                type="submit"
                disabled={uploading}
                className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >
                {uploading ? 'Uploading...' : 'Upload Paper'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Papers List + Multi-Paper Analysis Runner */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Your Question Papers</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Select 1 or multiple extracted papers from the same subject to run multi-paper analysis.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              value={filterSubjectId}
              onChange={(e) => setFilterSubjectId(e.target.value)}
              aria-label="Filter papers by subject"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="all">All Subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              value={filterYear}
              onChange={(e) => setFilterYear(e.target.value)}
              aria-label="Filter papers by year"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="all">All Years</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>

            <select
              value={filterSemester}
              onChange={(e) => setFilterSemester(e.target.value)}
              aria-label="Filter papers by semester"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="all">All Semesters</option>
              {availableSemesters.map((sem) => (
                <option key={sem} value={sem}>
                  {sem}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredPapers.length === 0 ? (
          <p className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 py-10 text-center text-sm text-slate-500">
            No question papers match the selected filters yet.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {filteredPapers.map((paper) => {
              const isSelected = selectedPaperIds.includes(paper.id)
              const isBusy = busyPaperId === paper.id
              return (
                <div
                  key={paper.id}
                  className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 transition ${
                    isSelected
                      ? 'border-indigo-400 bg-indigo-50/40'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => togglePaperSelection(paper)}
                      disabled={paper.extraction_status !== 'completed'}
                      title={
                        paper.extraction_status === 'completed'
                          ? 'Select paper for analysis'
                          : 'Extract text first to select for analysis'
                      }
                      className="mt-1 h-4 w-4 accent-indigo-600"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900">{paper.exam_title}</h3>
                        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                          {paper.exam_year}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                          {paper.semester_label}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            STATUS_BADGES[paper.extraction_status] || 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {paper.extraction_status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {getSubjectName(paper.subject_id)} · {paper.original_filename} ·{' '}
                        {formatSize(paper.file_size)}
                        {paper.page_count != null ? ` · ${paper.page_count} pages` : ''}
                        {paper.total_marks != null ? ` · ${paper.total_marks} marks` : ''}
                      </p>
                      {paper.extraction_error && (
                        <p className="mt-1 text-xs text-amber-700">{paper.extraction_error}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {paper.extraction_status === 'completed' ? (
                      <button
                        type="button"
                        onClick={() => handleViewText(paper)}
                        disabled={isBusy}
                        className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                      >
                        View Text
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleExtract(paper)}
                        disabled={isBusy}
                        className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                      >
                        {isBusy ? 'Extracting...' : 'Extract Text'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDownload(paper)}
                      disabled={isBusy}
                      className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                    >
                      Download
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaperToDelete(paper)}
                      disabled={isBusy}
                      className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-100"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Run Multi-Paper Analysis Controls */}
        <div className="mt-5 rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-[220px]">
              <input
                type="text"
                value={analysisTitle}
                onChange={(e) => setAnalysisTitle(e.target.value)}
                placeholder="Optional analysis title (e.g. OS 2022-2024 Trend)"
                maxLength={200}
                className={INPUT_CLASS}
              />
            </div>

            <button
              type="button"
              onClick={handleRunAnalysis}
              disabled={analyzing || selectedPaperIds.length === 0}
              className="rounded-xl bg-gradient-to-r from-[#3B5BDB] to-[#5B4DF0] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {analyzing
                ? 'Analyzing Papers...'
                : `Analyze Selected (${selectedPaperIds.length})`}
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={includeAI}
                onChange={(e) => setIncludeAI(e.target.checked)}
                disabled={!aiStatus?.enabled}
                className="h-4 w-4 accent-indigo-600"
              />
              <span>
                Include optional AI preparation recommendations{' '}
                {!aiStatus?.enabled && '(Currently disabled: AI_ENABLED=false)'}
              </span>
            </label>

            {includeAI && aiStatus?.enabled && (
              <label className="flex items-center gap-2 text-indigo-800">
                <input
                  type="checkbox"
                  checked={consentConfirmed}
                  onChange={(e) => setConsentConfirmed(e.target.checked)}
                  className="h-4 w-4 accent-indigo-600"
                />
                <span>Confirm sending summary question patterns to external AI</span>
              </label>
            )}
          </div>
        </div>
      </section>

      {/* Saved Analysis History & Detailed Results */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Saved PYQ Analyses</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Review multi-paper historical frequency, repeated questions, and marks distributions.
            </p>
          </div>

          {analyses.length > 0 && (
            <div className="flex items-center gap-2">
              <select
                value={activeAnalysisId ?? ''}
                onChange={(e) => setActiveAnalysisId(Number(e.target.value))}
                aria-label="Select saved analysis"
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
              >
                {analyses.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.analysis_title} ({a.source_papers.length} paper{a.source_papers.length > 1 ? 's' : ''})
                  </option>
                ))}
              </select>

              {activeAnalysis && (
                <button
                  type="button"
                  onClick={() => handleDeleteAnalysis(activeAnalysis.id)}
                  className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-100"
                >
                  Delete
                </button>
              )}
            </div>
          )}
        </div>

        {!activeAnalysis ? (
          <p className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 py-10 text-center text-sm text-slate-500">
            Select extracted question papers above and click Analyze Selected to save your first report.
          </p>
        ) : (
          <div className="mt-5 space-y-6">
            {/* Source papers chips */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">Source Papers:</span>
              {activeAnalysis.source_papers.map((sp) => (
                <span
                  key={sp.id}
                  className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700"
                >
                  {sp.exam_title} ({sp.exam_year} · {sp.semester_label})
                </span>
              ))}
            </div>

            {/* Historical Patterns vs AI Recommendations */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                <span className="inline-block rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-bold text-blue-800">
                  Observed Historical Patterns
                </span>
                <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-700">
                  {activeAnalysis.historical_patterns.map((pat, idx) => (
                    <li key={idx}>{pat}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-5">
                <span className="inline-block rounded-full bg-purple-100 px-2.5 py-0.5 text-[11px] font-bold text-purple-800">
                  {activeAnalysis.ai_used
                    ? 'AI Preparation Recommendations'
                    : 'AI Recommendations (Not Active)'}
                </span>
                <p className="mt-2 text-xs text-slate-600">{activeAnalysis.ai_status_note}</p>
                {activeAnalysis.ai_recommendations?.length > 0 && (
                  <>
                    <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-700">
                      {activeAnalysis.ai_recommendations.map((rec, idx) => (
                        <li key={idx}>{rec}</li>
                      ))}
                    </ul>
                    {activeAnalysis.ai_disclaimer && (
                      <p className="mt-3 rounded-lg bg-amber-50 p-2.5 text-[11px] text-amber-800">
                        {activeAnalysis.ai_disclaimer}
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Charts & Distributions */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-6">
                <h3 className="text-sm font-bold text-slate-900">Topic Frequency Analysis</h3>
                <p className="mt-0.5 mb-3 text-xs text-slate-500">
                  Counted directly from extracted questions across selected papers.
                </p>
                <TopicFrequencyChart topics={activeAnalysis.topic_frequency} />
              </div>

              <div className="space-y-4 lg:col-span-6">
                <BreakdownBarList
                  title="Unit-Wise Distribution"
                  subtitle="Question share by detected unit/module"
                  items={activeAnalysis.unit_distribution}
                  labelKey="unit"
                  accent="indigo"
                />
                <BreakdownBarList
                  title="Marks Distribution"
                  subtitle="Breakdown of explicit marks found on questions"
                  items={activeAnalysis.marks_distribution}
                  labelKey="marks_label"
                  accent="emerald"
                />
              </div>
            </div>

            {/* Repeated & Similar Questions */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="text-sm font-bold text-slate-900">
                  Repeated Questions ({activeAnalysis.repeated_questions.length})
                </h3>
                {activeAnalysis.repeated_questions.length === 0 ? (
                  <p className="mt-3 rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
                    No exact or near-identical repeated questions detected across selected papers.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2.5">
                    {activeAnalysis.repeated_questions.map((rep, idx) => (
                      <li key={idx} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 font-bold text-rose-700">
                            Repeated {rep.occurrence_count}x
                          </span>
                          <span className="font-medium text-slate-500">
                            Years: {rep.years.join(', ')}
                          </span>
                        </div>
                        <p className="mt-2 font-semibold text-slate-800">{rep.question_text}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="text-sm font-bold text-slate-900">
                  Similar Questions ({activeAnalysis.similar_questions.length})
                </h3>
                {activeAnalysis.similar_questions.length === 0 ? (
                  <p className="mt-3 rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
                    No related/similar question pairs found across selected papers.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2.5">
                    {activeAnalysis.similar_questions.map((sim, idx) => (
                      <li key={idx} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full bg-indigo-100 px-2 py-0.5 font-bold text-indigo-700">
                            {sim.similarity_percent}% keyword match
                          </span>
                          <span className="text-slate-500">
                            {sim.shared_keywords.join(', ')}
                          </span>
                        </div>
                        <p className="mt-2 text-slate-800">
                          <strong>{sim.paper_a}:</strong> {sim.question_a}
                        </p>
                        <p className="mt-1 text-slate-700">
                          <strong>{sim.paper_b}:</strong> {sim.question_b}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* Extracted Questions Table */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Extracted Questions ({visibleQuestions.length})
                </h3>
                <input
                  type="search"
                  value={questionSearch}
                  onChange={(e) => setQuestionSearch(e.target.value)}
                  placeholder="Filter extracted questions..."
                  className="w-full max-w-xs rounded-xl border border-slate-200 px-3 py-1.5 text-xs outline-none focus:border-indigo-500"
                />
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-semibold">Question</th>
                      <th className="py-2 px-3 font-semibold">Unit</th>
                      <th className="py-2 px-3 font-semibold">Marks</th>
                      <th className="py-2 px-3 font-semibold">Paper / Year</th>
                      <th className="py-2 pl-3 font-semibold">Page</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleQuestions.map((q, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 pr-3 font-medium text-slate-800">{q.question_text}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">{q.unit}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                          {q.marks != null ? `${q.marks}m` : '—'}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                          {q.exam_title} ({q.exam_year})
                        </td>
                        <td className="py-2.5 pl-3 whitespace-nowrap text-slate-500">p.{q.page_number}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Extracted Paper Text Modal */}
      {viewedPaper && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">{viewedPaper.exam_title}</h3>
                <p className="text-xs text-slate-500">
                  {viewedPaper.exam_year} · {viewedPaper.semester_label} · {viewedPaper.original_filename}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewedPaper(null)}
                className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
              >
                Close
              </button>
            </div>
            <div className="overflow-y-auto p-5">
              <pre className="whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-4 font-sans text-xs leading-6 text-slate-700">
                {viewedPaper.extracted_text || 'No extracted text available.'}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Delete Paper Modal */}
      {paperToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div role="alertdialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Delete Question Paper?</h3>
            <p className="mt-2 text-sm text-slate-600">
              Are you sure you want to delete <strong>{paperToDelete.exam_title}</strong> ({paperToDelete.exam_year})?
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setPaperToDelete(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeletePaper}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                Delete Paper
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

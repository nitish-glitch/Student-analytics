
import { useState } from 'react'
import { Icon } from './Icons'
import { updateStudentProfile } from '../services/api'


// Convert profile information into editable form data
function createFormData(profile) {
  return {
    full_name: profile.fullName || '',
    course: profile.course || '',
    semester: profile.semester || '',
    specialization: profile.specialization || '',
    institution: profile.institution || '',
  }
}


// Reusable read-only information field
function InformationField({ label, value }) {
  return (
    <div>
      <p className="mb-2 text-xs font-medium text-slate-500">
        {label}
      </p>

      <div className="break-words rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-800">
        {value || 'Not set'}
      </div>
    </div>
  )
}


// Reusable editable input field
function EditableField({
  label,
  name,
  value,
  onChange,
  maxLength,
  minLength,
  required = false,
  disabled = false,
  placeholder,
}) {
  return (
    <div>
      <label
        htmlFor={name}
        className="mb-2 block text-xs font-medium text-slate-500"
      >
        {label}

        {required && (
          <span className="ml-1 text-red-500">*</span>
        )}
      </label>

      <input
        id={name}
        name={name}
        type="text"
        value={value}
        onChange={onChange}
        maxLength={maxLength}
        minLength={minLength}
        required={required}
        disabled={disabled}
        placeholder={placeholder}
        className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50"
      />
    </div>
  )
}


export function ProfilePage({
  profile,
  onBackToDashboard,
  onProfileUpdated,
}) {
  const [isEditing, setIsEditing] = useState(false)

  const [formData, setFormData] = useState(
    () => createFormData(profile)
  )

  const [saving, setSaving] = useState(false)

  const [error, setError] = useState('')

  const [success, setSuccess] = useState('')

  const role = profile.role || 'student'

  const accountRole =
    role.charAt(0).toUpperCase() + role.slice(1)


  // Open the edit form
  function handleEdit() {
    setFormData(createFormData(profile))
    setError('')
    setSuccess('')
    setIsEditing(true)
  }


  // Handle input changes
  function handleChange(event) {
    const { name, value } = event.target

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }))
  }


  // Cancel profile editing
  function handleCancel() {
    setFormData(createFormData(profile))
    setIsEditing(false)
    setError('')
    setSuccess('')
  }


  // Save the profile to FastAPI and MySQL
  async function handleSave(event) {
    event.preventDefault()

    if (saving) return

    setError('')
    setSuccess('')

    if (formData.full_name.trim().length < 2) {
      setError('Full name must contain at least 2 characters.')
      return
    }

    setSaving(true)

    try {
      const updatedStudent = await updateStudentProfile({
        full_name: formData.full_name.trim(),
        course: formData.course.trim() || null,
        semester: formData.semester.trim() || null,
        specialization:
          formData.specialization.trim() || null,
        institution: formData.institution.trim() || null,
      })

      // Send updated information to App.jsx
      onProfileUpdated(updatedStudent)

      setIsEditing(false)

      setSuccess('Profile updated successfully!')

    } catch (err) {
      setError(
        err.message || 'Unable to update your profile.'
      )

    } finally {
      setSaving(false)
    }
  }


  return (
    <div className="space-y-5">

      {/* Page Heading */}

      <div className="flex flex-wrap items-center justify-between gap-4">

        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            My Profile
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Manage your personal and academic information.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">

          <button
            type="button"
            onClick={onBackToDashboard}
            disabled={saving}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            Back to Dashboard
          </button>

          {!isEditing && (
            <button
              type="button"
              onClick={handleEdit}
              className="rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
            >
              Edit Profile
            </button>
          )}

        </div>
      </div>


      {/* Success Message */}

      {success && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700"
        >
          <Icon name="checkCircle" size={20} />

          {success}
        </div>
      )}


      {/* Error Message */}

      {error && (
        <div
          role="alert"
          className="whitespace-pre-line rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}


      {/* Profile Header */}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">

        <div className="relative h-28 overflow-hidden bg-gradient-to-r from-indigo-600 via-indigo-700 to-purple-700">

          <div className="absolute -top-16 right-10 h-48 w-48 rounded-full bg-white/10" />

          <div className="absolute -bottom-20 right-48 h-48 w-48 rounded-full bg-white/10" />

        </div>

        <div className="px-6 pb-6">

          <div className="relative -mt-10 flex flex-wrap items-end gap-4">

            <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-4 border-white bg-indigo-100 text-3xl font-bold text-indigo-600 shadow-sm">
              {profile.initials}
            </div>

            <div className="min-w-0 pb-1">

              <h2 className="break-words text-xl font-bold text-slate-900">
                {profile.fullName}
              </h2>

              <p className="mt-1 break-all text-sm text-slate-500">
                {profile.email}
              </p>

            </div>

          </div>

          <div className="mt-4">

            <span className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-600">
              <Icon name="user" size={14} />
              {accountRole} Account
            </span>

          </div>

        </div>

      </section>


      {/* Profile Form */}

      <form onSubmit={handleSave} className="space-y-5">

        {/* Personal Information */}

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">

          <div className="flex items-center gap-3">

            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Icon name="user" size={20} />
            </div>

            <div>

              <h2 className="text-lg font-bold text-slate-900">
                Personal Information
              </h2>

              <p className="text-xs text-slate-500">
                Your registered account details
              </p>

            </div>

          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 border-t border-slate-100 pt-5 sm:grid-cols-2">

            {isEditing ? (

              <EditableField
                label="Full Name"
                name="full_name"
                value={formData.full_name}
                onChange={handleChange}
                minLength={2}
                maxLength={100}
                required
                disabled={saving}
                placeholder="Enter your full name"
              />

            ) : (

              <InformationField
                label="Full Name"
                value={profile.fullName}
              />

            )}

            <InformationField
              label="Email Address (Read-only)"
              value={profile.email}
            />

            <InformationField
              label="Student ID"
              value={
                profile.id != null
                  ? `#${profile.id}`
                  : 'Not available'
              }
            />

            <InformationField
              label="Account Role"
              value={accountRole}
            />

          </div>

        </section>


        {/* Academic Information */}

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">

          <div className="flex items-center gap-3">

            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-50 text-purple-600">
              <Icon name="graduation" size={21} />
            </div>

            <div>

              <h2 className="text-lg font-bold text-slate-900">
                Academic Information
              </h2>

              <p className="text-xs text-slate-500">
                Your educational background
              </p>

            </div>

          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 border-t border-slate-100 pt-5 sm:grid-cols-2">

            {isEditing ? (

              <>

                <EditableField
                  label="Course"
                  name="course"
                  value={formData.course}
                  onChange={handleChange}
                  maxLength={100}
                  disabled={saving}
                  placeholder="e.g. B.Tech"
                />

                <EditableField
                  label="Semester"
                  name="semester"
                  value={formData.semester}
                  onChange={handleChange}
                  maxLength={20}
                  disabled={saving}
                  placeholder="e.g. 4"
                />

                <EditableField
                  label="Specialization"
                  name="specialization"
                  value={formData.specialization}
                  onChange={handleChange}
                  maxLength={150}
                  disabled={saving}
                  placeholder="e.g. CSE-AIML"
                />

                <EditableField
                  label="Institution"
                  name="institution"
                  value={formData.institution}
                  onChange={handleChange}
                  maxLength={200}
                  disabled={saving}
                  placeholder="Enter your institution"
                />

              </>

            ) : (

              <>

                <InformationField
                  label="Course"
                  value={profile.course}
                />

                <InformationField
                  label="Semester"
                  value={profile.semester}
                />

                <InformationField
                  label="Specialization"
                  value={profile.specialization}
                />

                <InformationField
                  label="Institution"
                  value={profile.institution}
                />

              </>

            )}

          </div>

          {isEditing && (

            <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-5">

              <button
                type="button"
                onClick={handleCancel}
                disabled={saving}
                className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-60"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving || !onProfileUpdated}
                className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>

            </div>

          )}

        </section>

      </form>


      {/* Account Security */}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">

        <div className="flex items-center gap-3">

          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <Icon name="checkCircle" size={22} />
          </div>

          <div>

            <h2 className="text-lg font-bold text-slate-900">
              Account Security
            </h2>

            <p className="text-xs text-slate-500">
              Authentication and password protection
            </p>

          </div>

        </div>

        <div className="mt-5 space-y-3 border-t border-slate-100 pt-5">

          <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3">

            <span className="text-emerald-600">
              <Icon name="checkCircle" size={20} />
            </span>

            <div>

              <p className="text-sm font-semibold text-slate-800">
                Password Hashing
              </p>

              <p className="mt-1 text-xs text-slate-500">
                Your password is stored as a hash instead
                of plain text.
              </p>

            </div>

          </div>

          <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3">

            <span className="text-emerald-600">
              <Icon name="checkCircle" size={20} />
            </span>

            <div>

              <p className="text-sm font-semibold text-slate-800">
                JWT Authentication
              </p>

              <p className="mt-1 text-xs text-slate-500">
                Your login session uses token-based
                authentication.
              </p>

            </div>

          </div>

        </div>

      </section>

    </div>
  )
}

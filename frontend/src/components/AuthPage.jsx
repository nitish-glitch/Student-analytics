
import { useState } from 'react'
import {
  loginStudent,
  registerStudent,
} from '../services/api'

export function AuthPage({ onAuthenticated }) {
  const [isLogin, setIsLogin] = useState(true)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setLoading(true)

    try {
      if (isLogin) {
        const data = await loginStudent({
          email,
          password,
        })

        onAuthenticated(data.user)
      } else {
        await registerStudent({
          full_name: fullName,
          email,
          password,
        })

        const data = await loginStudent({
          email,
          password,
        })

        onAuthenticated(data.user)
      }
    } catch (err) {
      setError(err.message || 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4F6FB] px-4 py-8">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl bg-white shadow-xl md:grid-cols-2">

        {/* Left section */}
        <div className="hidden flex-col justify-between bg-indigo-600 p-10 text-white md:flex">
          <div>
            <h1 className="text-3xl font-bold">
              EduAI
            </h1>

            <p className="mt-2 text-sm text-indigo-100">
              Your personal AI-powered learning companion.
            </p>
          </div>

          <div>
            <div className="mb-5 text-5xl">🎓</div>

            <h2 className="text-3xl font-bold leading-tight">
              Learn smarter.
              <br />
              Grow faster.
            </h2>

            <p className="mt-4 text-sm leading-6 text-indigo-100">
              Organize your subjects, understand difficult
              concepts, practise questions and track your
              learning progress in one place.
            </p>
          </div>

          <p className="text-xs text-indigo-200">
            EduAI Student Learning Platform
          </p>
        </div>

        {/* Right section */}
        <div className="p-7 sm:p-10">

          <div className="mb-8">
            <h2 className="text-2xl font-bold text-gray-900">
              {isLogin ? 'Welcome back!' : 'Create your account'}
            </h2>

            <p className="mt-2 text-sm text-gray-500">
              {isLogin
                ? 'Login to continue your learning journey.'
                : 'Register to start learning with EduAI.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">

            {!isLogin && (
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Full Name
                </label>

                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  minLength={2}
                  maxLength={100}
                  required
                  className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>
            )}

            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">
                Email Address
              </label>

              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">
                Password
              </label>

              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                minLength={isLogin ? undefined : 8}
                maxLength={128}
                required
                className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />

              {!isLogin && (
                <p className="mt-1 text-xs text-gray-400">
                  Password must contain at least 8 characters.
                </p>
              )}
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-indigo-600 py-3 font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading
                ? 'Please wait...'
                : isLogin
                  ? 'Login'
                  : 'Create Account'}
            </button>
          </form>

          <div className="mt-7 text-center text-sm text-gray-500">
            {isLogin
              ? "Don't have an account?"
              : 'Already have an account?'}

            <button
              type="button"
              onClick={() => {
                setIsLogin(!isLogin)
                setError('')
                setPassword('')
              }}
              className="ml-2 font-semibold text-indigo-600 hover:text-indigo-800"
            >
              {isLogin ? 'Register' : 'Login'}
            </button>
          </div>

        </div>
      </div>
    </div>
  )
}

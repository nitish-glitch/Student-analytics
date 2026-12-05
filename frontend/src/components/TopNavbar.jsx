
import { useState } from 'react'
import { Icon } from './Icons'

export function TopNavbar({
  searchQuery,
  onSearchChange,
  onOpenSidebar,
  profile,
  notifications,
  onSelectProfile,
}) {
  const [showNotifications, setShowNotifications] =
    useState(false)

  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-slate-200/70 bg-[#F4F6FB]/90 px-4 py-3.5 backdrop-blur-md sm:px-7">

      <div className="flex flex-1 items-center gap-3">

        <button
          type="button"
          onClick={onOpenSidebar}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-xs transition hover:bg-slate-50 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Icon name="menu" size={20} />
        </button>

        <div className="relative w-full max-w-md">
          <Icon
            name="search"
            size={16}
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400"
          />

          <input
            type="search"
            value={searchQuery}
            onChange={(event) =>
              onSearchChange(event.target.value)
            }
            placeholder="Search anything..."
            aria-label="Search dashboard"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-800 shadow-xs transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-3 focus:ring-indigo-500/15 focus:outline-none"
          />
        </div>
      </div>

      <div className="flex items-center gap-3">

        {/* Notifications */}
        <div className="relative">

          <button
            type="button"
            onClick={() =>
              setShowNotifications((prev) => !prev)
            }
            aria-label="Notifications"
            aria-expanded={showNotifications}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <Icon name="bell" size={18} />

            {/* Show notification dot only when needed */}
            {notifications.length > 0 && (
              <span className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-indigo-600 ring-2 ring-white" />
            )}

          </button>

          {showNotifications && (
            <div
              role="region"
              aria-label="Recent notifications"
              className="absolute right-0 mt-2.5 w-72 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl"
            >

              <div className="flex items-center justify-between border-b border-slate-100 pb-2">

                <span className="text-sm font-semibold text-slate-900">
                  Notifications
                </span>

                <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-600">
                  {notifications.length}
                </span>

              </div>

              {notifications.length === 0 ? (

                <div className="flex flex-col items-center justify-center px-3 py-7 text-center">

                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                    <Icon name="bell" size={23} />
                  </div>

                  <p className="text-sm font-semibold text-slate-700">
                    No notifications yet
                  </p>

                  <p className="mt-1 text-xs leading-5 text-slate-400">
                    Your learning updates will appear here.
                  </p>

                </div>

              ) : (

                <ul className="mt-2.5 space-y-2">

                  {notifications.map((item) => (

                    <li
                      key={item.id}
                      className="rounded-xl bg-slate-50 p-2.5"
                    >

                      <p className="text-xs font-medium text-slate-800">
                        {item.title}
                      </p>

                      <span className="mt-0.5 block text-[11px] text-slate-400">
                        {item.time}
                      </span>

                    </li>

                  ))}

                </ul>

              )}

            </div>
          )}

        </div>

        {/* Student Profile */}
        <button
          type="button"
          onClick={onSelectProfile}
          title={`${profile.fullName} · ${profile.track}`}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white shadow-xs transition hover:bg-slate-800"
          aria-label="Open student profile"
        >
          {profile.initials}
        </button>

      </div>
    </header>
  )
}

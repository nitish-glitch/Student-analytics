import { Icon } from './Icons'

export function Sidebar({
  primaryNavItems,
  secondaryNavItems,
  activeNav,
  onSelectNav,
  onLogoutClick,
  isOpen,
  onClose,
}) {
  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col bg-[#16192C] px-3.5 py-5 text-slate-300 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Primary navigation"
      >
        <div className="mb-6 flex items-center justify-between px-2">
          <button
            type="button"
            onClick={() => {
              onSelectNav('dashboard')
              onClose()
            }}
            className="flex items-center gap-3 text-left focus:outline-none"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white shadow-md shadow-indigo-950/40">
              <Icon name="graduation" size={22} />
            </div>
            <div>
              <p className="text-lg font-bold leading-tight text-white">EduAI</p>
              <p className="text-[11px] text-slate-400">Learn Smarter, Achieve More</p>
            </div>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close navigation menu"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto pr-0.5">
          {primaryNavItems.map((item) => {
            const isActive = item.id === activeNav
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectNav(item.id)
                  onClose()
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[13.5px] font-medium transition ${
                  isActive
                    ? 'bg-gradient-to-r from-[#3B5BDB] to-[#5B4DF0] text-white shadow-md shadow-indigo-950/40'
                    : 'text-slate-300 hover:bg-white/6 hover:text-white'
                }`}
              >
                <Icon
                  name={item.icon}
                  size={17}
                  className={isActive ? 'text-white' : 'text-slate-400'}
                />
                <span className="truncate">{item.label}</span>
              </button>
            )
          })}

          <div className="my-4 border-t border-white/10" />

          {secondaryNavItems.map((item) => {
            const isActive = item.id === activeNav
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectNav(item.id)
                  onClose()
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[13.5px] font-medium transition ${
                  isActive
                    ? 'bg-gradient-to-r from-[#3B5BDB] to-[#5B4DF0] text-white'
                    : 'text-slate-300 hover:bg-white/6 hover:text-white'
                }`}
              >
                <Icon
                  name={item.icon}
                  size={17}
                  className={isActive ? 'text-white' : 'text-slate-400'}
                />
                <span>{item.label}</span>
              </button>
            )
          })}

          <button
            type="button"
            onClick={onLogoutClick}
            className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[13.5px] font-medium text-slate-300 transition hover:bg-white/6 hover:text-white"
          >
            <Icon name="logout" size={17} className="text-slate-400" />
            <span>Logout</span>
          </button>
        </nav>

        <div className="mt-4 rounded-2xl border border-indigo-400/20 bg-gradient-to-br from-[#232952] via-[#1E2346] to-[#2B2250] p-4 shadow-inner">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 text-amber-400">
              <Icon name="sparkles" size={18} />
            </span>
            <div>
              <p className="text-xs font-semibold leading-snug text-amber-300">
                Your Learning Journey Awaits!
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                Keep going towards your goals 🚀
              </p>
            </div>
          </div>
        </div>
      </aside>
    </>
  )
}

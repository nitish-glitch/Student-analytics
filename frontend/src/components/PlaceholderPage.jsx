import { Icon } from './Icons'

export function PlaceholderPage({ item, description, onBackToDashboard }) {
  return (
    <section className="flex min-h-[65vh] items-center justify-center">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200/80 bg-white px-7 py-10 text-center shadow-xs">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
          <Icon name={item.icon} size={26} />
        </div>

        <span className="mt-4 inline-block rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-600">
          Coming Next
        </span>

        <h1 className="mt-3 text-2xl font-bold text-slate-900">{item.label}</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">{description}</p>

        <button
          type="button"
          onClick={onBackToDashboard}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#3B5BDB] to-[#5B4DF0] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:opacity-95"
        >
          <span>Back to Dashboard</span>
          <Icon name="arrowRight" size={16} />
        </button>
      </div>
    </section>
  )
}

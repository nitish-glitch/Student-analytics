export function TopicFrequencyChart({ topics }) {
  if (!topics || topics.length === 0) {
    return (
      <p className="rounded-xl bg-slate-50 py-8 text-center text-xs text-slate-400">
        No topic keywords extracted yet.
      </p>
    )
  }

  const maxCount = Math.max(...topics.map((item) => item.question_count), 1)
  const rowHeight = 30
  const svgHeight = topics.length * rowHeight + 12

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 520 ${svgHeight}`}
        className="w-full min-w-[340px]"
        role="img"
        aria-label="Topic frequency bar chart"
      >
        <defs>
          <linearGradient id="pyqTopicBar" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#4F46E5" />
            <stop offset="100%" stopColor="#7C3AED" />
          </linearGradient>
        </defs>

        {topics.map((item, idx) => {
          const y = idx * rowHeight + 8
          const barMaxWidth = 260
          const barWidth = Math.max(8, Math.round((item.question_count / maxCount) * barMaxWidth))
          return (
            <g key={item.topic} transform={`translate(0, ${y})`}>
              <text
                x="0"
                y="15"
                fontSize="11.5"
                fontWeight="600"
                fill="#334155"
              >
                {item.topic.slice(0, 18)}
              </text>
              <rect
                x="130"
                y="4"
                width={barMaxWidth}
                height="14"
                rx="7"
                fill="#EEF2FF"
              />
              <rect
                x="130"
                y="4"
                width={barWidth}
                height="14"
                rx="7"
                fill="url(#pyqTopicBar)"
              />
              <text
                x="402"
                y="15"
                fontSize="11"
                fontWeight="600"
                fill="#4338CA"
              >
                {item.question_count}q
                {item.total_marks ? ` (${item.total_marks}m)` : ''}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export function BreakdownBarList({ title, subtitle, items, labelKey, accent = 'indigo' }) {
  const barColor = accent === 'emerald' ? 'bg-emerald-500' : 'bg-indigo-600'
  const pillColor =
    accent === 'emerald'
      ? 'bg-emerald-50 text-emerald-700'
      : 'bg-indigo-50 text-indigo-700'

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <h3 className="text-sm font-bold text-slate-900">{title}</h3>
      <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>

      {!items || items.length === 0 ? (
        <p className="mt-4 rounded-xl bg-slate-50 py-6 text-center text-xs text-slate-400">
          No data available.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {items.map((item) => (
            <li key={item[labelKey]}>
              <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800">{item[labelKey]}</span>
                <span className={`rounded-full px-2 py-0.5 font-semibold ${pillColor}`}>
                  {item.question_count}q ({item.percentage}%)
                  {item.total_marks ? ` · ${item.total_marks}m` : ''}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${barColor}`}
                  style={{ width: `${Math.min(100, Math.max(4, item.percentage))}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

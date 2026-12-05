export function ProgressDonutChart({ percent }) {
  const radius = 44
  const strokeWidth = 10
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(100, percent))
  const dashOffset = circumference - (clamped / 100) * circumference

  return (
    <div className="flex flex-col items-center justify-center">
      <div className="relative h-28 w-28">
        <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
          <circle
            cx="56"
            cy="56"
            r={radius}
            fill="none"
            stroke="#E5E7EB"
            strokeWidth={strokeWidth}
          />
          <circle
            cx="56"
            cy="56"
            r={radius}
            fill="none"
            stroke="url(#progressRingGradient)"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
          <defs>
            <linearGradient id="progressRingGradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#22C55E" />
            </linearGradient>
          </defs>
        </svg>

        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-2xl font-bold tracking-tight text-slate-900">
            {clamped}%
          </span>
        </div>
      </div>

      <span className="mt-1.5 text-xs font-medium text-slate-500">Overall Progress</span>
    </div>
  )
}

export function WeeklyTrendChart({ points }) {
  const width = 320
  const height = 148
  const padLeft = 18
  const padRight = 22
  const padTop = 30
  const padBottom = 26

  const chartW = width - padLeft - padRight
  const chartH = height - padTop - padBottom

  const coords = points.map((point, index) => {
    const x =
      points.length > 1
        ? padLeft + (index / (points.length - 1)) * chartW
        : padLeft + chartW / 2
    const y = padTop + ((100 - point.value) / 100) * chartH
    return { ...point, x, y }
  })

  const linePath = coords
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ')

  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + chartH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + chartH).toFixed(1)} Z`
      : ''

  const lastPoint = coords[coords.length - 1]
  const gridLevels = [25, 50, 75]

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-36 w-full overflow-visible"
        role="img"
        aria-label="Study progress trend chart"
      >
        <defs>
          <linearGradient id="trendFillGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4F46E5" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#4F46E5" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {gridLevels.map((lvl) => {
          const y = padTop + ((100 - lvl) / 100) * chartH
          return (
            <line
              key={lvl}
              x1={padLeft}
              y1={y}
              x2={width - padRight}
              y2={y}
              stroke="#EEF2F6"
              strokeWidth="1"
            />
          )
        })}

        <line
          x1={padLeft}
          y1={padTop + chartH}
          x2={width - padRight}
          y2={padTop + chartH}
          stroke="#E5E7EB"
          strokeWidth="1"
        />

        {areaPath && <path d={areaPath} fill="url(#trendFillGradient)" />}

        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="#4F46E5"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {coords.map((pt, idx) => {
          const isLast = idx === coords.length - 1
          return (
            <g key={pt.label}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isLast ? 5 : 4}
                fill="#4F46E5"
                stroke="#FFFFFF"
                strokeWidth="2"
              />
              <text
                x={pt.x}
                y={height - 6}
                textAnchor="middle"
                fontSize="10"
                fill="#64748B"
                fontWeight="500"
              >
                {pt.label}
              </text>
            </g>
          )
        })}

        {lastPoint && (
          <g transform={`translate(${lastPoint.x - 18}, ${Math.max(4, lastPoint.y - 26)})`}>
            <rect width="36" height="19" rx="6" fill="#EEF2FF" stroke="#C7D2FE" />
            <text
              x="18"
              y="13"
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="#4338CA"
            >
              {lastPoint.value}%
            </text>
          </g>
        )}
      </svg>
    </div>
  )
}

import { useState } from 'react'
import { money, moneyCompact } from '../lib/format'

export interface TrendPoint { label: string; value: number; /** Optional longer label for the tooltip. */ tooltipLabel?: string }

const W = 600
const H = 190
const PAD_TOP = 12
const PAD_BOTTOM = 6

/**
 * Lightweight area chart in plain SVG (no chart library).
 * The SVG only draws the line, area and gridlines; labels, markers and the tooltip are HTML
 * positioned in percentages, so text never stretches when the chart resizes.
 */
export function SalesTrendChart({ points, format = money, axisFormat = moneyCompact, caption = "Value by period" }: {
  points: TrendPoint[]
  /** Tooltip value format (defaults to full INR). */
  format?: (v: number) => string
  /** Axis label format (defaults to compact INR). */
  axisFormat?: (v: number) => string
  caption?: string
}) {
  const labelStep = Math.max(1, Math.ceil(points.length / 7))
  const [active, setActive] = useState<number | null>(null)
  const max = Math.max(1, ...points.map((p) => p.value))
  const niceMax = niceCeil(max)
  const x = (i: number) => (points.length === 1 ? 0.5 : i / (points.length - 1))
  const y = (v: number) => (PAD_TOP + (1 - v / niceMax) * (H - PAD_TOP - PAD_BOTTOM)) / H

  const coords = points.map((p, i) => [x(i) * W, y(p.value) * H] as const)
  const line = coords.map(([cx, cy], i) => `${i ? 'L' : 'M'}${cx.toFixed(1)} ${cy.toFixed(1)}`).join(' ')
  const area = `${line} L${W} ${H} L0 ${H} Z`

  return (
    <div className="trend-chart">
      <div style={{ position: 'relative' }} onMouseLeave={() => setActive(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
          <defs>
            <linearGradient id="trend-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" style={{ stopColor: 'var(--accent)', stopOpacity: 0.16 }} />
              <stop offset="100%" style={{ stopColor: 'var(--accent)', stopOpacity: 0 }} />
            </linearGradient>
          </defs>
          {[0, 0.5, 1].map((t) => (
            <line key={t} className="trend-grid" x1="0" x2={W} y1={y(niceMax * t) * H} y2={y(niceMax * t) * H}
              vectorEffect="non-scaling-stroke" strokeDasharray={t === 0 ? undefined : '3 4'} />
          ))}
          <path d={area} fill="url(#trend-fill)" />
          <path d={line} fill="none" style={{ stroke: 'var(--accent)' }} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round"
            vectorEffect="non-scaling-stroke" />
        </svg>

        {/* Y labels for top and middle gridlines */}
        {[1, 0.5].map((t) => (
          <span key={t} className="trend-axis-label" style={{ position: 'absolute', right: 0, top: `calc(${y(niceMax * t) * 100}% - 16px)`, fontSize: 11, color: 'var(--text-4)' }}>
            {axisFormat(niceMax * t)}
          </span>
        ))}

        {/* Hover columns + point markers (HTML so they stay circular) */}
        {points.map((_, i) => (
          <div key={i}
            onMouseEnter={() => setActive(i)}
            style={{ position: 'absolute', top: 0, bottom: 0, left: `${(x(i) - 0.5 / points.length) * 100}%`, width: `${100 / points.length}%` }} />
        ))}
        {active !== null && (
          <>
            <span style={{
              position: 'absolute', left: `${x(active) * 100}%`, top: `${y(points[active].value) * 100}%`,
              width: 10, height: 10, marginLeft: -5, marginTop: -5, borderRadius: '50%',
              background: 'var(--surface)', border: '2px solid var(--accent)', pointerEvents: 'none',
            }} />
            <div className="trend-tip" style={{ left: `${x(active) * 100}%`, top: `${y(points[active].value) * 100}%` }}>
              <strong>{format(points[active].value)}</strong>
              {points[active].tooltipLabel ?? points[active].label}
            </div>
          </>
        )}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, fontSize: 11.5, color: 'var(--text-4)' }} aria-hidden>
        {points.map((p, i) => (
          <span key={i} style={{ width: 0, display: 'flex', justifyContent: i === 0 ? 'flex-start' : i === points.length - 1 ? 'flex-end' : 'center', whiteSpace: 'nowrap' }}>
            {i % labelStep === 0 || i === points.length - 1 ? p.label : ''}
          </span>
        ))}
      </div>
      {/* Screen-reader equivalent of the chart */}
      <table className="sr-only">
        <caption>{caption}</caption>
        <tbody>{points.map((p) => <tr key={p.label}><th scope="row">{p.tooltipLabel ?? p.label}</th><td>{format(p.value)}</td></tr>)}</tbody>
      </table>
    </div>
  )
}

/** Rounds up to a "nice" axis maximum (1, 2, 2.5 or 5 × 10^n). */
function niceCeil(v: number) {
  const exp = Math.pow(10, Math.floor(Math.log10(v)))
  const f = v / exp
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10
  return nice * exp
}

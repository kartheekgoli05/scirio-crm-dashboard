import React from 'react'
import { SEVERITY_STYLES, formatKpiValue, formatKpiGap } from '../lib/kpiDefinitions'

function Sparkline({ data, color, uid }) {
  if (!data || data.length < 2) return null
  const W = 72, H = 32, PAD = 2
  const max   = Math.max(...data)
  const min   = Math.min(...data)
  const range = max - min || 1

  const pts = data.map((v, i) => [
    PAD + (i / (data.length - 1)) * (W - PAD * 2),
    PAD + (1 - (v - min) / range) * (H - PAD * 2),
  ])

  const polyline = pts.map(p => p.join(',')).join(' ')
  const area     = `M${pts[0][0]},${H} ${pts.map(p => `L${p[0]},${p[1]}`).join(' ')} L${pts[pts.length - 1][0]},${H} Z`
  const gradId   = `sg-${uid}`
  const last     = pts[pts.length - 1]

  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ overflow: 'visible', display: 'block', flexShrink: 0 }}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%"   stopColor={color} stopOpacity={0.32} />
          <stop offset="100%" stopColor={color} stopOpacity={0.01} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradId})`} />
      <polyline points={polyline} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="3" fill={color} style={{ filter: `drop-shadow(0 0 5px ${color})` }} />
    </svg>
  )
}

export default function KpiCard({ kpi }) {
  const {
    key, label, icon, sourceType,
    unit, actual, target, pct, gap,
    severity, wowDelta, sparkline,
    formattedActual, formattedTarget, formattedGap,
  } = kpi

  const s      = SEVERITY_STYLES[severity] || SEVERITY_STYLES['no-target']
  const barPct = pct !== null ? Math.min(pct, 100) : 0
  const uid    = key

  const wowPos     = wowDelta !== null && wowDelta > 0
  const wowNeg     = wowDelta !== null && wowDelta < 0
  const wowNeutral = wowDelta === 0

  const notLogged = false // all values now come from sheet

  return (
    <div className={`relative overflow-hidden rounded-2xl glass lift ${s.accent} group`}>
      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
        style={{ background: `radial-gradient(ellipse 80% 55% at 50% 0%, ${s.color}14 0%, transparent 75%)` }} />

      <div className="relative p-4 flex flex-col gap-2.5">

        {/* Header */}
        <div className="flex items-start justify-between gap-1.5">
          <div className="flex items-start gap-1.5 min-w-0">
            <span className="text-base flex-shrink-0">{icon || '📊'}</span>
            <p className="text-[10px] font-bold tracking-widest uppercase leading-snug line-clamp-2" style={{ color: '#94a3b8' }}>
              {label}
            </p>
          </div>
          <span className={`flex-shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded-full border ${s.badge}`}>
            {s.icon} {s.label}
          </span>
        </div>

        {/* Main value */}
        <div className="slide-up">
          {notLogged ? (
            <div>
              <p className="text-xl font-bold text-slate-500">—</p>
              <p className="text-[10px] text-slate-600 mt-0.5">Not logged yet · log via Pulse</p>
            </div>
          ) : (
            <div>
              <p className="text-[28px] font-bold leading-none tracking-tight"
                style={{ color: s.color, textShadow: `0 0 20px ${s.color}44` }}>
                {formattedActual}
              </p>
              <div className="flex items-center gap-1.5 mt-1">
                <span className="text-[11px] text-slate-500">Target:</span>
                <span className="text-[11px] font-semibold text-slate-400">
                  {target !== null ? formattedTarget : <span className="text-slate-600 italic">Not set</span>}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Progress bar */}
        {!notLogged && (
          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Progress</span>
              <span className="text-[12px] font-bold tabular-nums" style={{ color: s.color }}>
                {pct !== null ? `${Math.round(pct)}%` : '—'}
              </span>
            </div>
            <div className="h-2.5 rounded-full overflow-hidden" style={{ background: 'rgba(15,23,42,0.8)' }}>
              {pct !== null && (
                <div className={`h-full rounded-full transition-all duration-700 ${s.barClass}`}
                  style={{ width: `${barPct}%` }} />
              )}
            </div>
          </div>
        )}

        {/* Gap pill */}
        {!notLogged && gap !== null && (
          <div className="rounded-lg px-2.5 py-1.5 flex items-center justify-between"
            style={{ background: s.gapBg, border: `1px solid ${s.gapBorder}` }}>
            {gap >= 0 ? (
              <>
                <span className="text-[10px] text-slate-500">Over target by</span>
                <span className="text-[11px] font-bold text-emerald-400">+{formatKpiValue(unit, gap)}</span>
              </>
            ) : (
              <>
                <span className="text-[10px] text-slate-500">Still needed</span>
                <span className="text-[11px] font-bold" style={{ color: s.color }}>{formatKpiValue(unit, Math.abs(gap))}</span>
              </>
            )}
          </div>
        )}

        {/* Sparkline + WoW */}
        {sparkline && sparkline.length >= 2 && (
          <div className="flex items-end justify-between pt-1"
            style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
            <div>
              <Sparkline data={sparkline} color={s.color} uid={uid} />
              <p className="text-[9px] text-slate-600 mt-0.5">8-week trend</p>
            </div>

            {wowDelta !== null && (
              <div className="text-right flex-shrink-0 ml-2">
                <p className="text-sm font-bold leading-none"
                  style={{
                    color: wowNeutral ? '#64748b' : wowPos ? '#10b981' : '#f87171',
                    textShadow: wowPos ? '0 0 10px rgba(16,185,129,0.5)' : 'none',
                  }}>
                  {wowNeutral ? '→' : wowPos ? '▲' : '▼'}{' '}
                  {formatKpiGap(unit, wowDelta)}
                </p>
                <p className="text-[9px] text-slate-600 mt-0.5">vs last week</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

import React, { useState, useMemo } from 'react'
import {
  AreaChart, Area, BarChart, Bar, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts'
import { exportToCsv } from '../utils/exportCsv'

// ── Aggregation config ──────────────────────────────────────────────────────
const KPI_AGG = {
  'New Leads added':        'sum',
  'Qualified Leads':        'sum',
  'Emails Sent':            'sum',
  'LinkedIn invites sent':  'sum',
  'Email Reply Received':   'sum',
  'LinkedIn acceptance':    'sum',
  'Discovery calls':        'sum',
  'Qualified opportunities':'sum',
  'Proposals sent':         'sum',
  'Revenue':                'latest',
  'Closed Deal':            'sum',
}

const KPI_FORMAT = (name, value) => {
  if (name === 'Revenue') return `₹${(value / 100000).toFixed(1)}L`
  if (name.includes('Rate'))       return `${value}%`
  return value?.toLocaleString('en-IN') ?? '—'
}

// ── Period helpers ──────────────────────────────────────────────────────────
const getPeriodKey = (dateStr, period) => {
  const d     = new Date(dateStr)
  const y     = d.getFullYear()
  const m     = d.getMonth() + 1
  const q     = Math.ceil(m / 3)
  const half  = m <= 6 ? 'H1' : 'H2'
  switch (period) {
    case 'monthly':     return `${y}-${String(m).padStart(2, '0')}`
    case 'quarterly':   return `${y}-Q${q}`
    case 'half-yearly': return `${y}-${half}`
    case 'yearly':      return `${y}`
    default:            return dateStr
  }
}

const periodLabel = (key, period) => {
  const [year, rest] = key.split('-')
  if (!rest) return year
  if (rest.startsWith('Q')) return `${rest} ${year}`
  if (rest.startsWith('H')) return `${rest === 'H1' ? 'Jan–Jun' : 'Jul–Dec'} ${year}`
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
  return `${months[parseInt(rest, 10) - 1]} ${year}`
}

// ── Core aggregation ─────────────────────────────────────────────────────────
const aggregateHistory = (history, currentKpis, period) => {
  // Merge current week
  const today = new Date()
  const dayOfWeek = today.getDay()
  const diff = dayOfWeek === 0 ? -6 : 1 - dayOfWeek
  const mon = new Date(today)
  mon.setDate(today.getDate() + diff)
  const currentWeek = mon.toISOString().slice(0, 10)

  const existingKeys = new Set(history.map(h => `${h.weekStart}||${h.name}`))
  const extra = currentKpis
    .map(k => ({ weekStart: currentWeek, name: k.name, target: k.target, actual: k.actual }))
    .filter(r => !existingKeys.has(`${r.weekStart}||${r.name}`))

  const all = [...history, ...extra].sort((a, b) => a.weekStart.localeCompare(b.weekStart))

  // Group by period key
  const groups = {}
  all.forEach(row => {
    const pk = getPeriodKey(row.weekStart, period)
    if (!groups[pk]) groups[pk] = {}
    if (!groups[pk][row.name]) groups[pk][row.name] = { values: [], targets: [], weekDates: [] }
    groups[pk][row.name].values.push(row.actual)
    groups[pk][row.name].targets.push(row.target)
    groups[pk][row.name].weekDates.push(row.weekStart)
  })

  // Compute aggregates per period
  return Object.entries(groups)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([pk, kpiData]) => {
      const kpis = {}
      Object.entries(kpiData).forEach(([name, { values, targets }]) => {
        const aggType = KPI_AGG[name] || 'sum'
        const weeks   = values.length

        let actual
        if (aggType === 'sum')    actual = values.reduce((s, v) => s + v, 0)
        if (aggType === 'avg')    actual = Math.round(values.reduce((s, v) => s + v, 0) / weeks)
        if (aggType === 'latest') actual = values[values.length - 1]

        let target
        if (aggType === 'sum')    target = targets[0] * weeks
        if (aggType === 'avg')    target = targets[0]
        if (aggType === 'latest') target = targets[0]

        const pct = target > 0 ? Math.round((actual / target) * 100) : 0
        kpis[name] = { actual, target, pct, weeks }
      })

      const weekCount = Object.values(kpiData)[0]?.values.length ?? 0
      return { periodKey: pk, label: periodLabel(pk, period), kpis, weekCount }
    })
}

// ── Shared tooltip ────────────────────────────────────────────────────────
const ChartTip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div style={{
      background: 'rgba(6,11,20,0.97)', border: '1px solid rgba(14,165,233,0.25)',
      borderRadius: 12, padding: '10px 14px', fontSize: 12,
      boxShadow: '0 8px 32px rgba(0,0,0,0.6)', backdropFilter: 'blur(12px)',
    }}>
      <p style={{ color: '#94a3b8', marginBottom: 6, fontWeight: 600 }}>{label}</p>
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color, marginBottom: 2 }}>
          {p.name}: <span style={{ color: '#fff', fontWeight: 700 }}>{p.value?.toLocaleString('en-IN')}</span>
        </p>
      ))}
    </div>
  )
}

// ── Period summary card ───────────────────────────────────────────────────
const PeriodCard = ({ period, prevPeriod }) => {
  const revenue   = period.kpis['Revenue']
  const leads     = period.kpis['New Leads added']
  const deals     = period.kpis['Closed Deal']
  const calls     = period.kpis['Discovery calls']
  const proposals = period.kpis['Proposals sent']

  const revDelta = (prevPeriod && revenue != null)
    ? (revenue.actual ?? 0) - (prevPeriod.kpis['Revenue']?.actual ?? 0)
    : null

  const withTarget = Object.values(period.kpis).filter(k => k.target > 0)
  const overallPct = withTarget.length
    ? Math.round(withTarget.reduce((s, k) => s + k.pct, 0) / withTarget.length)
    : 0

  return (
    <div
      className="relative overflow-hidden rounded-2xl p-5 flex flex-col gap-3"
      style={{
        background: 'linear-gradient(135deg, rgba(15,23,42,0.9) 0%, rgba(30,41,59,0.7) 100%)',
        border: '1px solid rgba(255,255,255,0.08)',
        boxShadow: '0 4px 24px rgba(0,0,0,0.35)',
      }}
    >
      {/* Top accent */}
      <div className="absolute top-0 left-0 right-0 h-px" style={{
        background: 'linear-gradient(90deg, transparent, rgba(14,165,233,0.6) 40%, rgba(16,185,129,0.5) 60%, transparent)',
      }} />

      <div className="flex items-center justify-between">
        <h3 className="font-bold text-white text-base">{period.label}</h3>
        <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{
          background: overallPct >= 100 ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)',
          color: overallPct >= 100 ? '#34d399' : '#fbbf24',
          border: `1px solid ${overallPct >= 100 ? 'rgba(16,185,129,0.25)' : 'rgba(245,158,11,0.25)'}`,
        }}>
          {overallPct}% avg
        </span>
      </div>

      <div className="text-xs text-slate-500">{period.weekCount} weeks of data</div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        {[
          { label: 'Pipeline',  value: KPI_FORMAT('Revenue', revenue?.actual ?? 0), color: '#0ea5e9' },
          { label: 'Leads',     value: leads?.actual  ?? '—', color: '#10b981' },
          { label: 'Calls',     value: calls?.actual  ?? '—', color: '#8b5cf6' },
          { label: 'Deals',     value: deals?.actual  ?? '—', color: '#f59e0b' },
        ].map(item => (
          <div key={item.label} className="rounded-lg px-2.5 py-2" style={{ background: 'rgba(255,255,255,0.04)' }}>
            <p className="text-slate-500 mb-0.5">{item.label}</p>
            <p className="font-bold" style={{ color: item.color }}>{item.value}</p>
          </div>
        ))}
      </div>

      {revDelta !== null && (
        <p className="text-xs" style={{ color: revDelta >= 0 ? '#34d399' : '#f87171' }}>
          {revDelta >= 0 ? '▲' : '▼'} Pipeline {revDelta >= 0 ? '+' : '-'}₹{(Math.abs(revDelta)/100000).toFixed(1)}L vs previous period
        </p>
      )}
    </div>
  )
}

// ── KPI Achievement table ─────────────────────────────────────────────────
const AchievementTable = ({ periods, onExport }) => {
  const kpiNames = Object.keys(KPI_AGG)

  return (
    <div className="overflow-hidden rounded-2xl" style={{
      background: 'linear-gradient(135deg, rgba(15,23,42,0.85) 0%, rgba(30,41,59,0.65) 100%)',
      border: '1px solid rgba(255,255,255,0.07)',
      boxShadow: '0 4px 24px rgba(0,0,0,0.35)',
    }}>
      <div className="flex items-center justify-between px-5 py-3.5" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        <h3 className="text-sm font-semibold text-slate-200">KPI Achievement by Period</h3>
        <button onClick={onExport} className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg"
          style={{ background: 'rgba(14,165,233,0.12)', border: '1px solid rgba(14,165,233,0.25)', color: '#38bdf8' }}>
          ↓ Export CSV
        </button>
      </div>
      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full text-xs whitespace-nowrap">
          <thead>
            <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', background: 'rgba(15,23,42,0.5)' }}>
              <th className="px-4 py-3 text-left font-bold uppercase tracking-widest text-slate-500 sticky left-0" style={{ background: 'rgba(6,11,20,0.95)', minWidth: 180 }}>
                KPI
              </th>
              {periods.map(p => (
                <th key={p.periodKey} className="px-4 py-3 text-right font-bold uppercase tracking-widest text-slate-500" style={{ minWidth: 120 }}>
                  {p.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {kpiNames.map((name, ri) => (
              <tr key={name} style={{
                borderBottom: '1px solid rgba(255,255,255,0.04)',
                background: ri % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)',
              }}>
                <td className="px-4 py-3 font-medium text-slate-300 sticky left-0" style={{ background: ri % 2 === 0 ? 'rgba(6,11,20,0.9)' : 'rgba(10,16,28,0.9)' }}>
                  {name}
                </td>
                {periods.map(p => {
                  const kpi = p.kpis[name]
                  if (!kpi) return <td key={p.periodKey} className="px-4 py-3 text-right text-slate-600">—</td>
                  const onTrack = kpi.pct >= 100
                  return (
                    <td key={p.periodKey} className="px-4 py-3 text-right">
                      <div className="flex flex-col items-end gap-1">
                        <span className="font-bold" style={{ color: onTrack ? '#34d399' : '#f1f5f9' }}>
                          {KPI_FORMAT(name, kpi.actual)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <div className="w-12 h-1 rounded-full overflow-hidden" style={{ background: 'rgba(15,23,42,0.7)' }}>
                            <div className="h-full rounded-full" style={{
                              width: `${Math.min(kpi.pct, 100)}%`,
                              background: onTrack ? 'linear-gradient(90deg,#059669,#34d399)' : 'linear-gradient(90deg,#d97706,#fbbf24)',
                              boxShadow: onTrack ? '0 0 6px rgba(52,211,153,0.5)' : '0 0 6px rgba(251,191,36,0.5)',
                            }} />
                          </div>
                          <span className="text-[10px] font-bold" style={{ color: onTrack ? '#34d399' : '#fbbf24' }}>
                            {kpi.pct}%
                          </span>
                        </div>
                      </div>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ── Period selector ────────────────────────────────────────────────────────
const PERIODS = [
  { key: 'weekly',     label: 'Weekly'     },
  { key: 'monthly',    label: 'Monthly'    },
  { key: 'quarterly',  label: 'Quarterly'  },
  { key: 'half-yearly',label: 'Half-Yearly'},
  { key: 'yearly',     label: 'Yearly'     },
]

// ── Main Reports component ────────────────────────────────────────────────
export default function Reports({ kpis, leads, kpiHistory }) {
  const [period, setPeriod] = useState('quarterly')

  const periods = useMemo(
    () => aggregateHistory(kpiHistory, kpis, period),
    [kpiHistory, kpis, period]
  )

  // Revenue pipeline trend data for area chart
  const revenueTrend = useMemo(() =>
    periods.map(p => ({
      name: p.label,
      pipeline: p.kpis['Revenue']?.actual ?? 0,
      target:   p.kpis['Revenue']?.target ?? 0,
    })),
    [periods]
  )

  // Leads + deals trend
  const activityTrend = useMemo(() =>
    periods.map(p => ({
      name:  p.label,
      leads: p.kpis['New Leads added']?.actual ?? 0,
      calls: p.kpis['Discovery calls']?.actual ?? 0,
      deals: p.kpis['Closed Deal']?.actual ?? 0,
    })),
    [periods]
  )

  // Top 3 periods (for summary cards)
  const displayPeriods = periods.slice(-4)

  const handleExport = () => {
    const kpiNames = Object.keys(KPI_AGG)
    const headers  = ['KPI', ...periods.map(p => `${p.label} Actual`), ...periods.map(p => `${p.label} Target`), ...periods.map(p => `${p.label} %`)]
    const rows     = kpiNames.map(name => [
      name,
      ...periods.map(p => p.kpis[name]?.actual ?? ''),
      ...periods.map(p => p.kpis[name]?.target ?? ''),
      ...periods.map(p => p.kpis[name] ? `${p.kpis[name].pct}%` : ''),
    ])
    exportToCsv([headers, ...rows], `scirio-${period}-report.csv`)
  }

  const sectionCard = (title, icon, children) => (
    <div className="relative overflow-hidden rounded-2xl" style={{
      background: 'linear-gradient(135deg, rgba(15,23,42,0.85) 0%, rgba(30,41,59,0.65) 100%)',
      backdropFilter: 'blur(20px)', border: '1px solid rgba(255,255,255,0.07)',
      boxShadow: '0 4px 24px rgba(0,0,0,0.35)',
    }}>
      <div className="absolute top-0 left-0 right-0 h-px" style={{
        background: 'linear-gradient(90deg, transparent, rgba(14,165,233,0.5) 40%, rgba(16,185,129,0.4) 60%, transparent)',
      }} />
      <div className="px-5 py-3.5 flex items-center gap-2" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        <span>{icon}</span>
        <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
      </div>
      <div className="p-5">{children}</div>
    </div>
  )

  if (!periods.length) return (
    <div className="text-center py-20 text-slate-500">No historical data available yet.</div>
  )

  return (
    <div className="space-y-8">
      {/* Header + period selector */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">Performance Reports</h2>
          <p className="text-xs text-slate-500 mt-0.5">Aggregated from weekly KPI history · {kpiHistory.length + kpis.length} data points</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {/* Period pills */}
          <div className="flex rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(15,23,42,0.7)' }}>
            {PERIODS.map(p => (
              <button
                key={p.key}
                onClick={() => setPeriod(p.key)}
                className="px-3 py-2 text-xs font-semibold transition-all"
                style={{
                  background: period === p.key
                    ? 'linear-gradient(135deg, rgba(14,165,233,0.25), rgba(16,185,129,0.15))'
                    : 'transparent',
                  color: period === p.key ? '#38bdf8' : '#64748b',
                  borderRight: '1px solid rgba(255,255,255,0.06)',
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
          <button onClick={handleExport} className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl"
            style={{ background: 'rgba(14,165,233,0.12)', border: '1px solid rgba(14,165,233,0.25)', color: '#38bdf8' }}>
            ↓ Export Report
          </button>
        </div>
      </div>

      {/* Period summary cards */}
      <div>
        <div className="flex items-center gap-3 mb-4">
          <span className="text-xs font-bold uppercase tracking-widest text-slate-500">Period Snapshots</span>
          <div className="flex-1 h-px" style={{ background: 'linear-gradient(90deg, rgba(14,165,233,0.3), transparent)' }} />
        </div>
        <div className={`grid gap-4 ${displayPeriods.length >= 4 ? 'grid-cols-2 lg:grid-cols-4' : `grid-cols-1 sm:grid-cols-${displayPeriods.length}`}`}>
          {displayPeriods.map((p, i) => (
            <PeriodCard
              key={p.periodKey}
              period={p}
              prevPeriod={i > 0 ? displayPeriods[i - 1] : null}
            />
          ))}
        </div>
      </div>

      {/* Revenue pipeline trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {sectionCard('Revenue Pipeline Growth', '💰', (
          <>
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={revenueTrend} margin={{ top: 8, right: 8, left: 10, bottom: 4 }}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%"   stopColor="#0ea5e9" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#0ea5e9" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="revTargetGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%"   stopColor="#475569" stopOpacity={0.2} />
                    <stop offset="100%" stopColor="#475569" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={v => `₹${(v/100000).toFixed(0)}L`} tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null
                  return (
                    <div style={{ background:'rgba(6,11,20,0.97)',border:'1px solid rgba(14,165,233,0.25)',borderRadius:12,padding:'10px 14px',fontSize:12,backdropFilter:'blur(12px)' }}>
                      <p style={{ color:'#94a3b8',marginBottom:4 }}>{label}</p>
                      {payload.map((p,i) => <p key={i} style={{ color:p.color }}>
                        {p.name}: <span style={{ color:'#fff',fontWeight:700 }}>₹{(p.value/100000).toFixed(1)}L</span>
                      </p>)}
                    </div>
                  )
                }} />
                <Area type="monotone" dataKey="target"   stroke="#475569" strokeWidth={1} fill="url(#revTargetGrad)" strokeDasharray="4 3" name="Target"   dot={false} />
                <Area type="monotone" dataKey="pipeline" stroke="#0ea5e9" strokeWidth={2} fill="url(#revGrad)"       name="Pipeline" dot={{ fill:'#0ea5e9', r:3, strokeWidth:0 }}
                  activeDot={{ r:5, fill:'#0ea5e9', filter:'drop-shadow(0 0 6px #0ea5e9)' }} />
              </AreaChart>
            </ResponsiveContainer>
            <div className="flex gap-4 mt-2 justify-center">
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <span className="w-5 h-0.5 rounded inline-block" style={{ background:'#0ea5e9' }} /> Actual Pipeline
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <span className="w-5 border-t border-dashed border-slate-500 inline-block" /> Target
              </div>
            </div>
          </>
        ))}

        {sectionCard('Leads · Calls · Deals by Period', '📈', (
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={activityTrend} margin={{ top: 8, right: 8, left: -20, bottom: 4 }} barGap={2} barCategoryGap="30%">
              <defs>
                <linearGradient id="leadsG" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity={1}   />
                  <stop offset="100%" stopColor="#0284c7" stopOpacity={0.8} />
                </linearGradient>
                <linearGradient id="callsG" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#a78bfa" stopOpacity={1}   />
                  <stop offset="100%" stopColor="#7c3aed" stopOpacity={0.8} />
                </linearGradient>
                <linearGradient id="dealsG" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#34d399" stopOpacity={1}   />
                  <stop offset="100%" stopColor="#059669" stopOpacity={0.8} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
              <Tooltip content={<ChartTip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
              <Legend formatter={v => <span style={{ color:'#94a3b8', fontSize:11 }}>{v}</span>} iconType="circle" iconSize={8} />
              <Bar dataKey="leads" fill="url(#leadsG)" name="New Leads"      radius={[3,3,0,0]} maxBarSize={20} />
              <Bar dataKey="calls" fill="url(#callsG)" name="Discovery Calls" radius={[3,3,0,0]} maxBarSize={20} />
              <Bar dataKey="deals" fill="url(#dealsG)" name="Closed Deals"   radius={[3,3,0,0]} maxBarSize={20} />
            </BarChart>
          </ResponsiveContainer>
        ))}
      </div>

      {/* Full KPI achievement table */}
      <AchievementTable periods={periods} onExport={handleExport} />

      {/* Data note */}
      <div className="flex items-start gap-3 rounded-xl px-4 py-3 text-xs"
        style={{ background: 'rgba(14,165,233,0.06)', border: '1px solid rgba(14,165,233,0.12)', color: '#64748b' }}>
        <span className="text-sky-500 flex-shrink-0">ℹ</span>
        <p>
          <strong className="text-slate-400">Aggregation rules:</strong>{' '}
          Count KPIs (leads, emails, calls, deals) are <strong className="text-slate-400">summed</strong> for the period.
          Rate KPIs (reply rate, acceptance rate) are <strong className="text-slate-400">averaged</strong>.
          Revenue Pipeline shows the <strong className="text-slate-400">end-of-period value</strong>.
          Targets scale proportionally with number of weeks.
          More periods appear automatically as you add rows to the <code className="text-sky-400">KPIHistory</code> sheet tab.
        </p>
      </div>
    </div>
  )
}

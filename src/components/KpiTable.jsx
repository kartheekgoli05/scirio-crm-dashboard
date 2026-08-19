import React, { useState, useMemo, useRef, useEffect } from 'react'
import { SEVERITY_STYLES, formatKpiValue, formatKpiGap } from '../lib/kpiDefinitions'
import { DEFAULT_KPI_LIST } from '../lib/kpiDefaults'

function makeId() { return 'k' + Date.now().toString(36) }

function exportCSV(rows, filename) {
  const csv  = rows.map(r => r.map(v => `"${v ?? ''}"`).join(',')).join('\n')
  const blob = new Blob([csv], { type: 'text/csv' })
  const a    = document.createElement('a')
  a.href     = URL.createObjectURL(blob)
  a.download = filename
  a.click()
}

// ── Inline editable cell ──────────────────────────────────────────────────────
function EditCell({ value, type = 'text', onSave, placeholder = '', align = 'left' }) {
  const [editing, setEditing]   = useState(false)
  const [draft,   setDraft]     = useState(String(value ?? ''))
  const inputRef                = useRef()

  useEffect(() => { if (editing) inputRef.current?.focus() }, [editing])
  useEffect(() => { if (!editing) setDraft(String(value ?? '')) }, [value, editing])

  const commit = () => {
    setEditing(false)
    const parsed = type === 'number' ? (parseFloat(draft) || 0) : draft.trim()
    if (parsed !== value) onSave(parsed)
  }

  if (editing) {
    return (
      <input
        ref={inputRef}
        type={type === 'number' ? 'number' : 'text'}
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false) }}
        style={{
          background: 'rgba(14,165,233,0.1)', border: '1px solid rgba(14,165,233,0.4)',
          color: '#e2e8f0', borderRadius: 8, outline: 'none',
          fontSize: 13, padding: '4px 8px', width: '100%',
          textAlign: align, minWidth: type === 'number' ? 80 : 140,
        }}
      />
    )
  }

  return (
    <span
      onClick={() => setEditing(true)}
      title="Click to edit"
      className="cursor-pointer rounded-md px-1.5 py-0.5 transition-all hover:bg-white/5 group/cell"
      style={{ display: 'block', textAlign: align }}>
      {value !== null && value !== '' && value !== undefined ? String(value) : (
        <span className="text-slate-600 italic text-xs">{placeholder || 'click to set'}</span>
      )}
      <span className="text-slate-600 opacity-0 group-hover/cell:opacity-100 ml-1.5 text-[10px] transition-opacity">✎</span>
    </span>
  )
}

const fmtWeek = (d) => {
  const dt = new Date(d)
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
}
const fmtMonth = (d) => {
  const dt = new Date(d)
  return dt.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
}
const monthKey = (d) => d.slice(0, 7) // YYYY-MM

// ── Weekly + Monthly Analysis ─────────────────────────────────────────────────
function KpiAnalysis({ kpiHistory = [], rows = [] }) {
  const [view, setView] = useState('weekly')

  const kpiNames = useMemo(() => [...new Set(rows.map(r => r.name))], [rows])
  const targetMap = useMemo(() => Object.fromEntries(rows.map(r => [r.name, r.target ?? 0])), [rows])

  // ── Weekly data ──
  const weeklyData = useMemo(() => {
    const weeks = [...new Set(kpiHistory.map(r => r.weekStart))].sort().reverse()
    return weeks.map(w => {
      const entries = kpiHistory.filter(r => r.weekStart === w)
      const vals = {}
      entries.forEach(e => { vals[e.name] = e.actual })
      return { week: w, vals }
    })
  }, [kpiHistory])

  // ── Monthly data ──
  const monthlyData = useMemo(() => {
    const months = [...new Set(kpiHistory.map(r => monthKey(r.weekStart)))].sort().reverse()
    return months.map(m => {
      const entries = kpiHistory.filter(r => monthKey(r.weekStart) === m)
      const vals = {}
      const weekCounts = {}
      kpiNames.forEach(name => {
        const nameEntries = entries.filter(e => e.name === name)
        vals[name] = nameEntries.reduce((s, e) => s + (e.actual || 0), 0)
        // Each KPI can be logged for a different number of weeks in the same month
        // (e.g. one KPI skipped for a week) — the target multiplier must use that
        // KPI's own logged-week count, not the count of the busiest KPI that month.
        weekCounts[name] = [...new Set(nameEntries.map(e => e.weekStart))].length
      })
      const weekCount = [...new Set(entries.map(e => e.weekStart))].length
      return { month: m, vals, weekCount, weekCounts }
    })
  }, [kpiHistory, kpiNames])

  const glassCard = {
    background: 'linear-gradient(135deg,rgba(15,23,42,0.85) 0%,rgba(30,41,59,0.65) 100%)',
    backdropFilter: 'blur(20px)', border: '1px solid rgba(255,255,255,0.07)',
    boxShadow: '0 4px 24px rgba(0,0,0,0.35)',
  }

  const data     = view === 'weekly' ? weeklyData : monthlyData
  const labelKey = view === 'weekly' ? 'week' : 'month'
  const fmtLabel = view === 'weekly' ? fmtWeek : fmtMonth

  const visibleKpis = kpiNames.filter(name =>
    kpiHistory.some(r => r.name === name)
  )

  if (kpiHistory.length === 0) return (
    <div className="rounded-2xl p-8 text-center text-slate-500 text-sm" style={glassCard}>
      No history yet — log your first weekly pulse to see analysis here.
    </div>
  )

  return (
    <div className="rounded-2xl overflow-hidden" style={glassCard}>
      {/* Header */}
      <div className="px-5 py-4 flex items-center justify-between"
        style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
        <div>
          <p className="text-sm font-bold text-white">KPI Analysis</p>
          <p className="text-xs text-slate-500 mt-0.5">
            {view === 'weekly' ? 'Week-by-week breakdown' : 'Month-by-month totals'}
          </p>
        </div>
        <div className="flex items-center gap-1 p-0.5 rounded-xl" style={{ background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(255,255,255,0.07)' }}>
          {['weekly', 'monthly'].map(v => (
            <button key={v} onClick={() => setView(v)}
              className="text-xs font-semibold px-4 py-1.5 rounded-lg capitalize transition-all"
              style={view === v
                ? { background: 'rgba(14,165,233,0.2)', color: '#38bdf8', border: '1px solid rgba(14,165,233,0.35)' }
                : { color: '#64748b', border: '1px solid transparent' }}>
              {v}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-widest text-slate-500 whitespace-nowrap sticky left-0"
                style={{ background: 'rgba(15,23,42,0.9)', borderBottom: '1px solid rgba(255,255,255,0.06)', minWidth: 110 }}>
                {view === 'weekly' ? 'Week of' : 'Month'}
              </th>
              {visibleKpis.map(name => (
                <th key={name} className="px-4 py-3 text-right text-[10px] font-bold uppercase tracking-widest text-slate-500 whitespace-nowrap"
                  style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', minWidth: 110 }}>
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row, i) => (
              <tr key={row[labelKey]}
                style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.015)' }}>
                <td className="px-4 py-3 text-xs font-semibold text-slate-300 whitespace-nowrap sticky left-0"
                  style={{ background: i % 2 === 0 ? 'rgba(15,23,42,0.85)' : 'rgba(20,28,50,0.85)' }}>
                  {fmtLabel(row[labelKey])}
                  {view === 'monthly' && row.weekCount > 0 && (
                    <span className="ml-1.5 text-[9px] text-slate-600">{row.weekCount}w</span>
                  )}
                </td>
                {visibleKpis.map(name => {
                  const val    = row.vals[name]
                  const target = view === 'weekly'
                    ? targetMap[name]
                    : (targetMap[name] || 0) * (row.weekCounts?.[name] || 0)
                  const pct    = (target > 0 && val != null) ? Math.round((val / target) * 100) : null
                  const color  = pct === null ? '#64748b' : pct >= 100 ? '#10b981' : pct >= 75 ? '#f59e0b' : pct >= 50 ? '#f97316' : '#ef4444'
                  return (
                    <td key={name} className="px-4 py-3 text-right tabular-nums">
                      {val != null ? (
                        <div className="flex flex-col items-end gap-0.5">
                          <span className="text-xs font-bold" style={{ color }}>{val.toLocaleString('en-IN')}</span>
                          {pct !== null && (
                            <span className="text-[9px] text-slate-600">{pct}% of target</span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-700 text-xs">—</span>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
            {data.length === 0 && (
              <tr>
                <td colSpan={visibleKpis.length + 1} className="px-4 py-8 text-center text-slate-600 text-xs">
                  No {view} data yet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Footer note */}
      <div className="px-4 py-2.5 text-[10px] text-slate-600"
        style={{ borderTop: '1px solid rgba(255,255,255,0.05)', background: 'rgba(15,23,42,0.3)' }}>
        {view === 'weekly'
          ? 'Values vs weekly targets set in the tracker above. Log data via "Log Weekly Data".'
          : 'Monthly totals = sum of all weeks in that month. Target = weekly target × number of weeks logged.'}
      </div>
    </div>
  )
}

// ── Main KpiTable ─────────────────────────────────────────────────────────────
export default function KpiTable({ resolvedKpis = [], rows = DEFAULT_KPI_LIST, setRows, kpiHistory = [] }) {
  const [sortKey, setSortKey] = useState('index')
  const [sortDir, setSortDir] = useState('asc')

  const updateRow = (id, field, value) =>
    setRows([...rows.map(r => r.id === id ? { ...r, [field]: value } : r)])

  const addRow = () =>
    setRows([...rows, { id: makeId(), name: 'New KPI', target: 0, actual: 0 }])

  const deleteRow = (id) => {
    if (window.confirm('Delete this KPI row?')) setRows(rows.filter(r => r.id !== id))
  }

  // Moves a KPI up/down in the stored order. Snaps sort back to "#" so the new order is visible immediately.
  const moveRow = (id, direction) => {
    const idx = rows.findIndex(r => r.id === id)
    if (idx < 0) return
    const newIdx = idx + direction
    if (newIdx < 0 || newIdx >= rows.length) return
    const next = [...rows]
    const [item] = next.splice(idx, 1)
    next.splice(newIdx, 0, item)
    setRows(next)
    setSortKey('index')
    setSortDir('asc')
  }

  const resetToDefaults = () => {
    if (window.confirm('Reset to the 11 default KPIs? This will clear any custom KPIs you added.'))
      setRows(DEFAULT_KPI_LIST)
  }

  // Merge rows with resolvedKpis for computed values (severity, gap, WoW, sparkline)
  const enriched = useMemo(() => {
    return rows.map((row, index) => {
      const rv = resolvedKpis.find(k => k.id === row.id || k.label === row.name)
      // Actual: prefer manually entered value; fall back to auto-computed from leads
      const actual   = row.actual != null ? row.actual : (rv?.actual ?? 0)
      const target   = row.target ?? 0
      const unit     = rv ? rv.unit    : (row.name === 'Revenue' ? 'currency' : row.name.includes('Rate') ? 'percent' : 'count')
      const pct      = target > 0 ? (actual / target) * 100 : null
      const gap      = target != null ? actual - target : null
      const severity = rv ? rv.severity : (pct === null ? 'no-target' : pct >= 100 ? 'on-track' : pct >= 75 ? 'close' : pct >= 50 ? 'behind' : 'critical')
      const wowDelta = rv ? rv.wowDelta : null
      return { ...row, index, actual, target, unit, pct, gap, severity, wowDelta,
        formula: rv?.formula || '',
        formattedActual: formatKpiValue(unit, actual),
        formattedTarget: formatKpiValue(unit, target),
        formattedGap:    formatKpiGap(unit, gap),
      }
    })
  }, [rows, resolvedKpis])

  const sorted = useMemo(() => {
    if (sortKey === 'index') return [...enriched].sort((a, b) => sortDir === 'asc' ? a.index - b.index : b.index - a.index)
    return [...enriched].sort((a, b) => {
      let av = a[sortKey], bv = b[sortKey]
      if (av === null) return 1; if (bv === null) return -1
      if (typeof av === 'string') return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av)
      return sortDir === 'asc' ? av - bv : bv - av
    })
  }, [enriched, sortKey, sortDir])

  const handleSort = (key) => {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortKey(key); setSortDir('asc') }
  }

  // Summary counts
  const counts = useMemo(() => ({
    onTrack:  enriched.filter(k => k.severity === 'on-track').length,
    close:    enriched.filter(k => k.severity === 'close').length,
    behind:   enriched.filter(k => k.severity === 'behind').length,
    critical: enriched.filter(k => k.severity === 'critical').length,
  }), [enriched])

  const avgPct = useMemo(() => {
    const withPct = enriched.filter(k => k.pct !== null)
    return withPct.length ? Math.round(withPct.reduce((s, k) => s + k.pct, 0) / withPct.length) : null
  }, [enriched])

  const handleExport = () => {
    const rows2 = [
      ['KPI Name', 'Weekly Target', 'Actual', 'Gap', 'Progress %', 'WoW', 'Status'],
      ...sorted.map(k => [
        k.name,
        k.formattedTarget, k.formattedActual,
        k.formattedGap || '—',
        k.pct !== null ? `${Math.round(k.pct)}%` : '—',
        k.wowDelta !== null ? formatKpiGap(k.unit, k.wowDelta) : '—',
        SEVERITY_STYLES[k.severity]?.label || '—',
      ]),
    ]
    exportCSV(rows2, 'scirio-kpi-tracker.csv')
  }

  const TH = ({ children, k, className = '' }) => {
    const active = sortKey === k
    return (
      <th onClick={k ? () => handleSort(k) : undefined}
        className={`px-4 py-3.5 text-left text-[10px] font-bold uppercase tracking-widest whitespace-nowrap select-none ${k ? 'cursor-pointer' : ''} ${className}`}
        style={{ color: active ? '#38bdf8' : '#64748b', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        <span className="flex items-center gap-1">
          {children}{k && (active ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ' ↕')}
        </span>
      </th>
    )
  }

  return (
    <div className="space-y-4">

      {/* ── Summary pills + actions ── */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { label: 'On Track',  count: counts.onTrack,  color: '#10b981', bg: 'rgba(16,185,129,0.12)', border: 'rgba(16,185,129,0.25)' },
          { label: 'Close',     count: counts.close,    color: '#f59e0b', bg: 'rgba(245,158,11,0.12)', border: 'rgba(245,158,11,0.25)' },
          { label: 'Behind',    count: counts.behind,   color: '#f97316', bg: 'rgba(249,115,22,0.12)', border: 'rgba(249,115,22,0.25)' },
          { label: 'Critical',  count: counts.critical, color: '#ef4444', bg: 'rgba(239,68,68,0.12)',  border: 'rgba(239,68,68,0.25)'  },
        ].filter(s => s.count > 0).map(s => (
          <div key={s.label} className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold"
            style={{ background: s.bg, border: `1px solid ${s.border}`, color: s.color }}>
            <span className="font-bold">{s.count}</span> {s.label}
          </div>
        ))}

        <div className="ml-auto flex items-center gap-2 flex-wrap">
          {avgPct !== null && (
            <>
              <span className="text-xs text-slate-500">Avg:</span>
              <span className="text-sm font-bold tabular-nums"
                style={{ color: avgPct >= 100 ? '#10b981' : avgPct >= 75 ? '#f59e0b' : avgPct >= 50 ? '#f97316' : '#ef4444' }}>
                {Math.round(avgPct)}%
              </span>
            </>
          )}
          <button onClick={resetToDefaults}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg"
            style={{ background: 'rgba(100,116,139,0.1)', border: '1px solid rgba(100,116,139,0.2)', color: '#94a3b8' }}>
            ↺ Reset
          </button>
          <button onClick={handleExport}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg"
            style={{ background: 'rgba(14,165,233,0.12)', border: '1px solid rgba(14,165,233,0.25)', color: '#38bdf8' }}>
            ↓ Export CSV
          </button>
        </div>
      </div>

      {/* ── Instruction banner ── */}
      <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs"
        style={{ background: 'rgba(14,165,233,0.05)', border: '1px solid rgba(14,165,233,0.12)', color: '#64748b' }}>
        <span className="text-sky-400">✎</span>
        <span>
          Click any cell in <strong className="text-slate-400">KPI Name</strong>, <strong className="text-slate-400">Weekly Target</strong>, or <strong className="text-slate-400">Actual</strong> to edit · Use <strong className="text-slate-400">▲▼</strong> to rearrange rows for easier analysis · All changes sync instantly to Supabase
        </span>
      </div>

      {/* ── Main table ── */}
      <div className="overflow-hidden rounded-2xl"
        style={{
          background: 'linear-gradient(135deg,rgba(15,23,42,0.85) 0%,rgba(30,41,59,0.65) 100%)',
          backdropFilter: 'blur(20px)', border: '1px solid rgba(255,255,255,0.07)',
          boxShadow: '0 4px 24px rgba(0,0,0,0.35)',
        }}>
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <TH k="index">#</TH>
                <TH k="name">KPI Name</TH>
                <TH k="target" className="text-right">Weekly Target ✎</TH>
                <TH k="actual" className="text-right">Actual ✎</TH>
                <TH k="gap"    className="text-right">Gap</TH>
                <TH k="pct">Progress</TH>
                <TH k="wowDelta" className="text-right">WoW</TH>
                <TH>Status</TH>
                <th className="px-4 py-3.5" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', width: 40 }} />
              </tr>
            </thead>
            <tbody>
              {sorted.map((kpi, i) => {
                const s      = SEVERITY_STYLES[kpi.severity] || SEVERITY_STYLES['no-target']
                const barPct = kpi.pct !== null ? Math.min(kpi.pct, 100) : 0
                const wowPos = kpi.wowDelta !== null && kpi.wowDelta > 0
                const rowBg  = kpi.severity === 'on-track'  ? 'rgba(16,185,129,0.025)' :
                               kpi.severity === 'close'     ? 'rgba(245,158,11,0.025)' :
                               kpi.severity === 'behind'    ? 'rgba(249,115,22,0.04)'  :
                               kpi.severity === 'critical'  ? 'rgba(239,68,68,0.05)'   : 'transparent'

                return (
                  <tr key={kpi.id}
                    style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', background: rowBg }}>

                    {/* Row number + reorder */}
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-600 text-xs tabular-nums w-4">{i + 1}</span>
                        <div className="flex flex-col">
                          <button
                            onClick={() => moveRow(kpi.id, -1)}
                            disabled={rows.findIndex(r => r.id === kpi.id) === 0}
                            className="text-slate-600 hover:text-sky-400 disabled:opacity-20 disabled:hover:text-slate-600 disabled:cursor-not-allowed leading-none transition-colors"
                            style={{ fontSize: 9 }}
                            title="Move up">▲</button>
                          <button
                            onClick={() => moveRow(kpi.id, 1)}
                            disabled={rows.findIndex(r => r.id === kpi.id) === rows.length - 1}
                            className="text-slate-600 hover:text-sky-400 disabled:opacity-20 disabled:hover:text-slate-600 disabled:cursor-not-allowed leading-none transition-colors"
                            style={{ fontSize: 9 }}
                            title="Move down">▼</button>
                        </div>
                      </div>
                    </td>

                    {/* KPI Name — editable */}
                    <td className="px-3 py-2.5" style={{ minWidth: 200 }}>
                      <div className="flex items-center gap-2.5">
                        <span className="text-base flex-shrink-0">{kpi.icon || '📊'}</span>
                        <EditCell
                          value={kpi.name}
                          type="text"
                          placeholder="KPI name"
                          onSave={v => updateRow(kpi.id, 'name', v)}
                        />
                      </div>
                    </td>

                    {/* Weekly Target — editable */}
                    <td className="px-3 py-2.5 text-right" style={{ minWidth: 120 }}>
                      <EditCell
                        value={kpi.target}
                        type="number"
                        placeholder="set target"
                        align="right"
                        onSave={v => updateRow(kpi.id, 'target', Number(v))}
                      />
                    </td>

                    {/* Actual — manually editable */}
                    <td className="px-3 py-2.5 text-right" style={{ minWidth: 120 }}>
                      <EditCell
                        value={kpi.actual}
                        type="number"
                        placeholder="enter actual"
                        align="right"
                        onSave={v => updateRow(kpi.id, 'actual', Number(v))}
                      />
                    </td>

                    {/* Gap — computed */}
                    <td className="px-4 py-3 text-right tabular-nums">
                      {kpi.gap !== null ? (
                        <span className="font-bold text-xs px-2 py-0.5 rounded-lg"
                          style={{
                            background: kpi.gap >= 0 ? 'rgba(16,185,129,0.12)' : `${s.color}18`,
                            color: kpi.gap >= 0 ? '#10b981' : s.color,
                          }}>
                          {kpi.gap >= 0 ? '+' : ''}{kpi.formattedGap}
                        </span>
                      ) : <span className="text-slate-700 text-xs">—</span>}
                    </td>

                    {/* Progress bar — computed */}
                    <td className="px-4 py-3" style={{ minWidth: 180 }}>
                      {kpi.pct !== null ? (
                        <div className="flex items-center gap-3">
                          <div className="flex-1 h-2.5 rounded-full overflow-hidden" style={{ background: 'rgba(15,23,42,0.8)' }}>
                            <div className={`h-full rounded-full transition-all duration-700 ${s.barClass}`}
                              style={{ width: `${barPct}%` }} />
                          </div>
                          <span className="font-bold text-xs tabular-nums w-9 text-right" style={{ color: s.color }}>
                            {Math.round(kpi.pct)}%
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-600 text-xs italic">Set target to track</span>
                      )}
                    </td>

                    {/* WoW — computed */}
                    <td className="px-4 py-3 text-right tabular-nums">
                      {kpi.wowDelta !== null ? (
                        <span className="text-xs font-bold"
                          style={{ color: kpi.wowDelta === 0 ? '#64748b' : wowPos ? '#10b981' : '#f87171' }}>
                          {kpi.wowDelta === 0 ? '→' : wowPos ? '▲' : '▼'}{' '}
                          {formatKpiGap(kpi.unit, kpi.wowDelta)}
                        </span>
                      ) : <span className="text-slate-700 text-xs">—</span>}
                    </td>

                    {/* Status badge — computed */}
                    <td className="px-4 py-3">
                      <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${s.badge}`}>
                        {s.icon} {s.label}
                      </span>
                    </td>

                    {/* Delete */}
                    <td className="px-2 py-3">
                      <button onClick={() => deleteRow(kpi.id)}
                        className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-600 hover:text-red-400 hover:bg-red-400/10 transition-all"
                        title="Delete row">
                        ✕
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Add KPI row */}
        <div className="px-4 py-3" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
          <button onClick={addRow}
            className="flex items-center gap-2 text-sm font-semibold px-4 py-2 rounded-xl transition-all w-full justify-center"
            style={{ background: 'rgba(14,165,233,0.07)', border: '1px dashed rgba(14,165,233,0.25)', color: '#38bdf8' }}>
            + Add KPI Row
          </button>
        </div>

        {/* Footer legend */}
        <div className="flex flex-wrap items-center gap-4 px-4 py-2.5 text-[10px]"
          style={{ borderTop: '1px solid rgba(255,255,255,0.05)', background: 'rgba(15,23,42,0.3)' }}>
          <span className="text-slate-600 font-semibold">Severity:</span>
          {[['on-track','≥100%'],['close','75–99%'],['behind','50–74%'],['critical','<50%']].map(([k, r]) => (
            <span key={k} className="flex items-center gap-1 text-slate-500">
              <span className="w-2 h-2 rounded-full" style={{ background: SEVERITY_STYLES[k].color }} />
              {SEVERITY_STYLES[k].label} ({r})
            </span>
          ))}
          <span className="ml-auto text-slate-600">All edits sync instantly to Supabase</span>
        </div>
      </div>

      <KpiAnalysis kpiHistory={kpiHistory} rows={rows} />
    </div>
  )
}

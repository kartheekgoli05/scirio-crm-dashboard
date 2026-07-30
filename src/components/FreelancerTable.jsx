import React, { useState, useMemo, useEffect, useRef } from 'react'
import { exportToCsv } from '../utils/exportCsv'
import { useCrmContext } from '../context/CrmContext'
import FreelancerRecordings from './FreelancerRecordings'

const METRICS = [
  { key: 'newLeads',       label: 'New Lead Generated'    },
  { key: 'emailSent',      label: 'Email Sent'            },
  { key: 'linkedinInvite', label: 'LinkedIn Invite Sent'  },
  { key: 'eventLeads',     label: 'Event Leads Contacted' },
  { key: 'followupsDone',  label: 'Followups Done'        },
  { key: 'meetingSetup',   label: 'Meeting Setup'         },
]

const getColor = (actual, target) => {
  if (target === 0) return { bg: 'rgba(100,116,139,0.12)', text: '#64748b' }
  const pct = (actual / target) * 100
  if (pct >= 100) return { bg: 'rgba(16,185,129,0.15)', text: '#34d399' }
  if (pct >= 70)  return { bg: 'rgba(245,158,11,0.15)', text: '#fbbf24' }
  return { bg: 'rgba(239,68,68,0.15)', text: '#f87171' }
}

const overallPct = (f) => {
  const ta = METRICS.reduce((s, m) => s + (f[m.key]?.actual || 0), 0)
  const tt = METRICS.reduce((s, m) => s + (f[m.key]?.target || 0), 0)
  return tt > 0 ? Math.round((ta / tt) * 100) : 0
}

const getWeekRange = () => {
  const today = new Date()
  const day   = today.getDay()
  const diff  = day === 0 ? -6 : 1 - day
  const mon   = new Date(today); mon.setDate(today.getDate() + diff)
  const sun   = new Date(mon);   sun.setDate(mon.getDate() + 6)
  const _WM = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
  const fmt   = d => `${d.getDate()} ${_WM[d.getMonth()]} ${d.getFullYear()}`
  return `${fmt(mon)} – ${fmt(sun)}`
}

// Editable number cell — always shows an input for manual rows (renders as <td>)
function NumCell({ value, onSave, editable }) {
  const [draft, setDraft] = useState(String(value))
  const focused = useRef(false)

  // Sync external value changes only when not actively typing
  useEffect(() => {
    if (!focused.current) setDraft(String(value))
  }, [value])

  if (!editable) return <td className="px-5 py-2.5 text-slate-300 text-sm font-medium">{value}</td>

  const commit = () => {
    focused.current = false
    const v = parseFloat(draft) || 0
    if (v !== value) onSave(v)
  }

  return (
    <td className="px-4 py-2">
      <input
        type="number" min="0"
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onFocus={() => { focused.current = true }}
        onBlur={commit}
        onKeyDown={e => e.key === 'Enter' && commit()}
        className="num-cell-input"
        style={{
          background: 'rgba(14,165,233,0.07)',
          border: '1px solid rgba(14,165,233,0.3)',
          color: '#e2e8f0',
          borderRadius: 6,
          outline: 'none',
          fontSize: 13,
          padding: '4px 8px',
          width: 64,
          textAlign: 'center',
        }}
      />
    </td>
  )
}

// Inline name editor
function EditName({ value, onChange }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft]     = useState(value)
  const commit = () => { setEditing(false); if (draft.trim() && draft !== value) onChange(draft.trim()) }
  if (editing) return (
    <input value={draft} onChange={e => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false) }}
      autoFocus onClick={e => e.stopPropagation()}
      style={{ background: 'rgba(14,165,233,0.1)', border: '1px solid rgba(14,165,233,0.4)', color: '#e2e8f0', borderRadius: 8, outline: 'none', fontSize: 13, padding: '3px 8px', width: 130 }} />
  )
  return (
    <span onClick={() => { setDraft(value); setEditing(true) }} title="Click to edit"
      className="cursor-pointer group/n flex items-center gap-1 font-semibold text-white text-sm">
      {value}
      <span className="opacity-0 group-hover/n:opacity-100 text-sky-400 text-[10px] transition-opacity">✎</span>
    </span>
  )
}

// Add Freelancer Modal
function AddFreelancerModal({ onAdd, onClose }) {
  const [name, setName]       = useState('')
  const [metrics, setMetrics] = useState(Object.fromEntries(METRICS.map(m => [m.key, { actual: 0, target: 0 }])))
  const iStyle = { background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(255,255,255,0.1)', color: '#e2e8f0', borderRadius: 10, outline: 'none', fontSize: 13, padding: '7px 10px', width: '100%' }
  const setM = (key, field) => e => setMetrics(m => ({ ...m, [key]: { ...m[key], [field]: parseFloat(e.target.value) || 0 } }))
  const canSubmit = name.trim()

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
        <div className="relative w-full max-w-lg rounded-2xl overflow-hidden" onClick={e => e.stopPropagation()}
          style={{ background: 'rgba(6,11,20,0.99)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 24px 64px rgba(0,0,0,0.8)' }}>
          <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg,transparent,rgba(14,165,233,0.6),transparent)' }} />

          <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
            <div>
              <h3 className="text-sm font-bold text-white">Add Freelancer</h3>
              <p className="text-xs text-slate-500 mt-0.5">Data syncs instantly to Supabase</p>
            </div>
            <button onClick={onClose} className="text-slate-500 hover:text-white text-lg leading-none">✕</button>
          </div>

          <div className="p-5 space-y-4 max-h-[65vh] overflow-y-auto scrollbar-thin">
            <div>
              <p className="text-[10px] text-slate-600 mb-1.5">Freelancer Name *</p>
              <input value={name} onChange={e => setName(e.target.value)} style={{ ...iStyle, fontSize: 14 }}
                placeholder="e.g. Priya Nair" autoFocus />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-3">Weekly Metrics</p>
              <div className="rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.07)' }}>
                <div className="grid grid-cols-3 gap-px text-[10px] font-bold uppercase tracking-widest text-slate-500 px-4 py-2"
                  style={{ background: 'rgba(15,23,42,0.8)', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                  <span>KPI</span><span className="text-center">Weekly Target</span><span className="text-center">Actual</span>
                </div>
                {METRICS.map(m => (
                  <div key={m.key} className="grid grid-cols-3 gap-3 items-center px-4 py-2.5"
                    style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                    <span className="text-sm text-slate-300">{m.label}</span>
                    <input type="number" min="0" value={metrics[m.key].target} onChange={setM(m.key, 'target')} style={iStyle} placeholder="0" />
                    <input type="number" min="0" value={metrics[m.key].actual} onChange={setM(m.key, 'actual')} style={iStyle} placeholder="0" />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="px-5 py-4 flex justify-end gap-2" style={{ borderTop: '1px solid rgba(255,255,255,0.07)' }}>
            <button onClick={onClose} className="text-xs px-4 py-2 rounded-xl text-slate-400"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}>
              Cancel
            </button>
            <button onClick={() => { if (canSubmit) { onAdd({ name: name.trim(), ...metrics }); onClose() } }}
              disabled={!canSubmit}
              className="text-xs font-semibold px-5 py-2 rounded-xl transition-all"
              style={{
                background: canSubmit ? 'linear-gradient(135deg,rgba(14,165,233,0.3),rgba(16,185,129,0.2))' : 'rgba(255,255,255,0.05)',
                border: `1px solid ${canSubmit ? 'rgba(14,165,233,0.4)' : 'rgba(255,255,255,0.08)'}`,
                color: canSubmit ? '#38bdf8' : '#475569',
                cursor: canSubmit ? 'pointer' : 'not-allowed',
              }}>
              + Add Freelancer
            </button>
          </div>
        </div>
      </div>
    </>
  )
}

// Main
export default function FreelancerTable({ freelancers: sheetFreelancers }) {
  const { freelancerList: localList, addFL, updateFL, removeFL } = useCrmContext()
  const [showAdd, setShowAdd] = useState(false)
  const [view, setView] = useState('performance') // 'performance' | 'recordings'

  const allFreelancers = useMemo(() => [
    ...localList.map(f => ({ ...f, _local: true })),
    ...sheetFreelancers.map(f => ({ ...f, _sheet: true })),
  ], [localList, sheetFreelancers])

  const freelancerNames = useMemo(() =>
    [...new Set(allFreelancers.map(f => f.name).filter(Boolean))].sort()
  , [allFreelancers])

  const teams = useMemo(() => METRICS.reduce((acc, m) => {
    acc[m.key] = {
      actual: allFreelancers.reduce((s, f) => s + (f[m.key]?.actual || 0), 0),
      target: allFreelancers.reduce((s, f) => s + (f[m.key]?.target || 0), 0),
    }
    return acc
  }, {}), [allFreelancers])

  const teamOverall = (() => {
    const ta = METRICS.reduce((s, m) => s + teams[m.key].actual, 0)
    const tt = METRICS.reduce((s, m) => s + teams[m.key].target, 0)
    return tt > 0 ? Math.round((ta / tt) * 100) : 0
  })()

  const weekLabel = getWeekRange()

  const handleExport = () => {
    const headers = ['Freelancer', 'KPI', 'Weekly Target', 'Actual', '%']
    const rows = allFreelancers.flatMap(f =>
      METRICS.map(m => {
        const actual = f[m.key]?.actual || 0
        const target = f[m.key]?.target || 0
        const pct = target > 0 ? `${Math.round((actual / target) * 100)}%` : '—'
        return [f.name, m.label, target, actual, pct]
      })
    )
    exportToCsv([headers, ...rows], `scirio-freelancers-${weekLabel.replace(/[^a-z0-9]/gi, '-')}.csv`)
  }

  const glassTable = {
    background: 'linear-gradient(135deg,rgba(15,23,42,0.85) 0%,rgba(30,41,59,0.65) 100%)',
    backdropFilter: 'blur(20px)',
    border: '1px solid rgba(255,255,255,0.07)',
    boxShadow: '0 4px 24px rgba(0,0,0,0.35)',
  }

  const tabBtnStyle = (v) => ({
    background: view === v ? 'linear-gradient(135deg,rgba(14,165,233,0.2),rgba(16,185,129,0.12))' : 'rgba(255,255,255,0.04)',
    border: `1px solid ${view === v ? 'rgba(14,165,233,0.35)' : 'rgba(255,255,255,0.08)'}`,
    color: view === v ? '#38bdf8' : '#64748b',
  })

  return (
    <div className="space-y-4">

      {/* Sub-view toggle */}
      <div className="flex items-center gap-2">
        <button onClick={() => setView('performance')}
          className="text-xs font-semibold px-3.5 py-1.5 rounded-lg transition-all"
          style={tabBtnStyle('performance')}>
          📊 Performance
        </button>
        <button onClick={() => setView('recordings')}
          className="text-xs font-semibold px-3.5 py-1.5 rounded-lg transition-all"
          style={tabBtnStyle('recordings')}>
          🎙️ Meeting Recordings
        </button>
      </div>

      {view === 'recordings' ? (
        <FreelancerRecordings freelancerNames={freelancerNames} />
      ) : (
      <>

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-bold text-white">Freelancer Performance</h2>
          {localList.length > 0 && (
            <span className="text-xs font-medium px-2.5 py-1 rounded-full"
              style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)', color: '#34d399' }}>
              {localList.length} manual · {sheetFreelancers.length} from sheet
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-slate-500">📅 {weekLabel}</span>
          <button onClick={() => setShowAdd(true)}
            className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg"
            style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)', color: '#10b981' }}>
            + Add Freelancer
          </button>
          <button onClick={handleExport}
            className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg"
            style={{ background: 'rgba(14,165,233,0.12)', border: '1px solid rgba(14,165,233,0.25)', color: '#38bdf8' }}>
            ↓ Export CSV
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl overflow-hidden" style={glassTable}>
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-sm">
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', background: 'rgba(15,23,42,0.7)' }}>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-400 w-40">Freelancer</th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-400">KPI Name</th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-400">Weekly Target</th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-400">Actual</th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-400">Status</th>
                <th className="px-2 py-3 w-8" />
              </tr>
            </thead>
            <tbody>
              {allFreelancers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-500 text-sm">
                    No freelancers yet — click "+ Add Freelancer" to get started
                  </td>
                </tr>
              ) : (
                allFreelancers.map((f, fi) => {
                  const pct      = overallPct(f)
                  const pctColor = pct >= 100 ? '#34d399' : pct >= 70 ? '#fbbf24' : '#f87171'

                  return METRICS.map((m, mi) => {
                    const actual   = f[m.key]?.actual || 0
                    const target   = f[m.key]?.target || 0
                    const { bg, text } = getColor(actual, target)
                    const pctVal   = target > 0 ? Math.round((actual / target) * 100) : null
                    const isFirst  = mi === 0
                    const isLast   = mi === METRICS.length - 1
                    const rowBg    = fi % 2 !== 0 ? 'rgba(30,41,59,0.3)' : 'transparent'
                    const borderStyle = isLast
                      ? '2px solid rgba(255,255,255,0.08)'
                      : '1px solid rgba(255,255,255,0.03)'

                    return (
                      <tr key={`${f._id || fi}-${m.key}`}
                        style={{ background: rowBg, borderBottom: borderStyle }}>

                        {/* Name cell — first metric row only, spans all 6 */}
                        {isFirst && (
                          <td rowSpan={METRICS.length}
                            className="px-5 py-3 align-top border-r"
                            style={{ borderRightColor: 'rgba(255,255,255,0.06)', verticalAlign: 'top', paddingTop: 14 }}>
                            <div className="flex flex-col gap-1.5">
                              {f._local
                                ? <EditName value={f.name} onChange={v => updateFL(f._id, { name: v })} />
                                : <span className="font-semibold text-white text-sm">{f.name}</span>
                              }
                              {f._local && (
                                <span className="text-[9px] font-bold px-1.5 py-px rounded-full w-fit"
                                  style={{ background: 'rgba(16,185,129,0.12)', color: '#34d399', border: '1px solid rgba(16,185,129,0.2)' }}>
                                  Manual
                                </span>
                              )}
                              {f._sheet && (
                                <span className="text-[9px] font-bold px-1.5 py-px rounded-full w-fit"
                                  style={{ background: 'rgba(14,165,233,0.08)', color: '#7dd3fc', border: '1px solid rgba(14,165,233,0.15)' }}>
                                  Sheet
                                </span>
                              )}
                              {/* Overall % mini bar */}
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <div className="w-14 h-1 bg-slate-700 rounded-full overflow-hidden">
                                  <div className="h-full rounded-full transition-all"
                                    style={{ width: `${Math.min(pct, 100)}%`, background: pctColor }} />
                                </div>
                                <span className="text-[10px] font-bold" style={{ color: pctColor }}>{pct}%</span>
                              </div>
                            </div>
                          </td>
                        )}

                        {/* KPI Name */}
                        <td className="px-5 py-2.5 text-slate-300 text-sm whitespace-nowrap">{m.label}</td>

                        {/* Weekly Target — editable for manual rows */}
                        <NumCell
                          value={target}
                          editable={!!f._local}
                          onSave={v => updateFL(f._id, { [m.key]: { actual: f[m.key]?.actual || 0, target: v } })}
                        />

                        {/* Actual — editable for manual rows */}
                        <NumCell
                          value={actual}
                          editable={!!f._local}
                          onSave={v => updateFL(f._id, { [m.key]: { target: f[m.key]?.target || 0, actual: v } })}
                        />

                        {/* Status badge */}
                        <td className="px-5 py-2.5">
                          <span className="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-md"
                            style={{ background: bg, color: text }}>
                            {pctVal !== null ? `${pctVal}%` : '—'}
                          </span>
                        </td>

                        {/* Delete — first metric row only, spans all 6 */}
                        {isFirst && (
                          <td rowSpan={METRICS.length} className="px-2 py-3 text-center align-top" style={{ paddingTop: 14 }}>
                            {f._local && (
                              <button onClick={() => removeFL(f._id)}
                                className="w-8 h-8 flex items-center justify-center rounded text-slate-600 hover:text-red-400 hover:bg-red-400/10 transition-all text-xs">
                                ✕
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    )
                  })
                })
              )}
            </tbody>

            {/* Team totals */}
            {allFreelancers.length > 0 && (
              <tfoot>
                {METRICS.map((m, mi) => {
                  const ta = teams[m.key].actual
                  const tt = teams[m.key].target
                  const { bg, text } = getColor(ta, tt)
                  const pctVal = tt > 0 ? Math.round((ta / tt) * 100) : null
                  const isFirst = mi === 0
                  const isLast  = mi === METRICS.length - 1

                  return (
                    <tr key={m.key}
                      style={{
                        background: 'rgba(30,41,59,0.6)',
                        borderTop: isFirst ? '2px solid rgba(255,255,255,0.12)' : '1px solid rgba(255,255,255,0.04)',
                        borderBottom: isLast ? undefined : '1px solid rgba(255,255,255,0.04)',
                      }}>
                      {isFirst && (
                        <td rowSpan={METRICS.length}
                          className="px-5 py-3 align-top border-r"
                          style={{ borderRightColor: 'rgba(255,255,255,0.06)', verticalAlign: 'top', paddingTop: 14 }}>
                          <div className="flex flex-col gap-1">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-300">Team Total</span>
                            {/* team overall bar */}
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <div className="w-14 h-1 bg-slate-600 rounded-full overflow-hidden">
                                <div className="h-full rounded-full"
                                  style={{ width: `${Math.min(teamOverall, 100)}%`, background: teamOverall >= 100 ? '#34d399' : teamOverall >= 70 ? '#fbbf24' : '#f87171' }} />
                              </div>
                              <span className="text-[10px] font-bold"
                                style={{ color: teamOverall >= 100 ? '#34d399' : teamOverall >= 70 ? '#fbbf24' : '#f87171' }}>
                                {teamOverall}%
                              </span>
                            </div>
                          </div>
                        </td>
                      )}
                      <td className="px-5 py-2.5 text-slate-400 text-sm whitespace-nowrap">{m.label}</td>
                      <td className="px-5 py-2.5 text-slate-200 text-sm font-medium">{tt}</td>
                      <td className="px-5 py-2.5 text-slate-200 text-sm font-medium">{ta}</td>
                      <td className="px-5 py-2.5">
                        <span className="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-md"
                          style={{ background: bg, color: text }}>
                          {pctVal !== null ? `${pctVal}%` : '—'}
                        </span>
                      </td>
                      {isFirst && <td rowSpan={METRICS.length} />}
                    </tr>
                  )
                })}
              </tfoot>
            )}
          </table>
        </div>

        {/* Add row trigger */}
        <div className="px-4 py-3" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
          <button onClick={() => setShowAdd(true)}
            className="flex items-center gap-2 text-sm font-semibold px-4 py-2 rounded-xl transition-all w-full justify-center"
            style={{ background: 'rgba(16,185,129,0.05)', border: '1px dashed rgba(16,185,129,0.25)', color: '#34d399' }}>
            + Add Freelancer
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 text-xs text-slate-500">
        <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" /> On Target (≥100%)</span>
        <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-500 inline-block" /> Near Target (70–99%)</span>
        <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-red-500 inline-block" /> Behind (&lt;70%)</span>
        <span className="text-slate-600 ml-auto">Manual rows: click Weekly Target or Actual to edit · Sheet rows are read-only</span>
      </div>

      {showAdd && <AddFreelancerModal onAdd={addFL} onClose={() => setShowAdd(false)} />}
      </>
      )}
    </div>
  )
}

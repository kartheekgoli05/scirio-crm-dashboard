import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { exportToCsv } from '../utils/exportCsv'
import { useCrmContext } from '../context/CrmContext'

const fmtRev  = (v) => v ? `₹${(v / 100000).toFixed(1)}L` : '₹0'
const costLbl = (c) => c === 0 ? '₹0 (free)' : `₹${Number(c).toLocaleString('en-IN')}/mo`
const pct     = (a, b) => (b > 0 ? Math.round((a / b) * 100) : null)

// KPI rows to display — order matches user spec
const KPI_ROWS = [
  { key: 'leadsGenerated',  label: 'Leads Generated'  },
  { key: 'emailsSent',      label: 'Emails Sent'       },
  { key: 'emailReplied',    label: 'Email Replied'     },
  { key: 'inviteSent',      label: 'Invites Sent'      },
  { key: 'inviteReplied',   label: 'Invite Replied'    },
  { key: 'meetingsBooked',  label: 'Meetings Booked'   },
  { key: 'proposalSent',    label: 'Proposal Sent'     },
  { key: 'revenueGenerated',label: 'Revenue Generated' },
]

// Derived efficiency rates per tool
function computeEfficiency(t) {
  const totalReplies = (t.emailReplied || 0) + (t.inviteReplied || 0)
  return {
    emailReplyRate:   pct(t.emailReplied,   t.emailsSent),
    inviteReplyRate:  pct(t.inviteReplied,  t.inviteSent),
    meetingRate:      pct(t.meetingsBooked, t.leadsGenerated),
    proposalRate:     pct(t.proposalSent,   t.meetingsBooked),
    overallFunnel:    pct(t.proposalSent,   t.leadsGenerated),
    roi:              t.monthlyCost > 0 ? Math.round(t.revenueGenerated / t.monthlyCost) : null,
    cpl:              (t.monthlyCost > 0 && t.leadsGenerated > 0) ? Math.round(t.monthlyCost / t.leadsGenerated) : null,
    cpr:              (t.monthlyCost > 0 && totalReplies > 0) ? Math.round(t.monthlyCost / totalReplies) : null,
    cpm:              (t.monthlyCost > 0 && t.meetingsBooked > 0) ? Math.round(t.monthlyCost / t.meetingsBooked) : null,
  }
}

const effBadge = (v, greenAt = 20) => {
  if (v === null) return { bg: 'rgba(100,116,139,0.1)', color: '#64748b', bar: '#475569' }
  if (v >= greenAt) return { bg: 'rgba(16,185,129,0.15)', color: '#34d399', bar: '#10b981' }
  if (v >= greenAt * 0.5) return { bg: 'rgba(245,158,11,0.15)', color: '#fbbf24', bar: '#f59e0b' }
  return { bg: 'rgba(239,68,68,0.15)', color: '#f87171', bar: '#ef4444' }
}

// ── Always-visible editable number input ─────────────────────────────────────
function EditNum({ value, onSave }) {
  const [draft, setDraft] = useState(String(value ?? 0))
  const focused = useRef(false)

  useEffect(() => {
    if (!focused.current) setDraft(String(value ?? 0))
  }, [value])

  const commit = () => {
    focused.current = false
    const v = parseFloat(draft) || 0
    if (v !== value) onSave(v)
  }

  return (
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
        padding: '3px 8px',
        width: 80,
        textAlign: 'right',
      }}
    />
  )
}

function EditName({ value, onSave }) {
  const [editing, setEditing] = useState(false)
  const [draft,   setDraft]   = useState('')
  const start  = (e) => { e.stopPropagation(); setDraft(value); setEditing(true) }
  const commit = () => { setEditing(false); if (draft.trim() && draft !== value) onSave(draft.trim()) }
  if (editing) return (
    <input value={draft} onChange={e => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false) }}
      autoFocus onClick={e => e.stopPropagation()}
      style={{ background: 'rgba(14,165,233,0.1)', border: '1px solid rgba(14,165,233,0.4)', color: '#e2e8f0', borderRadius: 8, outline: 'none', fontSize: 13, padding: '3px 8px', width: 140 }} />
  )
  return (
    <span onClick={start} title="Click to edit"
      className="cursor-pointer font-semibold text-white group/n flex items-center gap-1">
      {value || <span className="text-slate-500 italic text-xs font-normal">click to set</span>}
      <span className="opacity-0 group-hover/n:opacity-100 text-sky-400 text-[10px]">✎</span>
    </span>
  )
}

// ── Add Tool Modal ────────────────────────────────────────────────────────────
function AddToolModal({ onAdd, onClose }) {
  const [form, setForm] = useState({
    name: '', leadsGenerated: 0, emailsSent: 0, emailReplied: 0,
    inviteSent: 0, inviteReplied: 0, meetingsBooked: 0, proposalSent: 0,
    revenueGenerated: 0, monthlyCost: 0,
  })
  const iStyle = {
    background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(255,255,255,0.1)',
    color: '#e2e8f0', borderRadius: 10, outline: 'none', fontSize: 13, width: '100%', padding: '7px 10px',
  }
  const set = (k) => (e) => setForm(f => ({ ...f, [k]: k === 'name' ? e.target.value : (parseFloat(e.target.value) || 0) }))
  const canSubmit = form.name.trim()

  const fields = [
    ['leadsGenerated',  'Leads Generated'],
    ['emailsSent',      'Emails Sent'],
    ['emailReplied',    'Email Replied'],
    ['inviteSent',      'Invites Sent (LinkedIn)'],
    ['inviteReplied',   'Invite Replied (LinkedIn)'],
    ['meetingsBooked',  'Meetings Booked'],
    ['proposalSent',    'Proposals Sent'],
    ['revenueGenerated','Revenue Generated (₹)'],
    ['monthlyCost',     'Monthly Cost (₹)'],
  ]

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
        <div className="relative w-full max-w-lg rounded-2xl overflow-hidden" onClick={e => e.stopPropagation()}
          style={{ background: 'rgba(6,11,20,0.99)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 24px 64px rgba(0,0,0,0.8)' }}>
          <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg,transparent,rgba(14,165,233,0.6),transparent)' }} />

          <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
            <div>
              <h3 className="text-sm font-bold text-white">Add Tool / Channel</h3>
              <p className="text-xs text-slate-500 mt-0.5">Data syncs instantly to Supabase</p>
            </div>
            <button onClick={onClose} className="text-slate-500 hover:text-white text-lg leading-none">✕</button>
          </div>

          <div className="p-5 space-y-3 max-h-[65vh] overflow-y-auto scrollbar-thin">
            <div>
              <p className="text-[10px] text-slate-500 mb-1.5">Tool / Channel Name *</p>
              <input value={form.name} onChange={set('name')} style={{ ...iStyle, fontSize: 14 }}
                placeholder="e.g. Apollo.io, LinkedIn Sales Nav" autoFocus />
            </div>
            <div className="grid grid-cols-2 gap-3">
              {fields.map(([k, lbl]) => (
                <div key={k}>
                  <p className="text-[10px] text-slate-500 mb-1">{lbl}</p>
                  <input type="number" min="0" value={form[k]} onChange={set(k)} style={iStyle} placeholder="0" />
                </div>
              ))}
            </div>
          </div>

          <div className="px-5 py-4 flex justify-end gap-2" style={{ borderTop: '1px solid rgba(255,255,255,0.07)' }}>
            <button onClick={onClose} className="text-xs px-4 py-2 rounded-xl text-slate-400"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}>
              Cancel
            </button>
            <button onClick={() => { if (canSubmit) { onAdd(form); onClose() } }} disabled={!canSubmit}
              className="text-xs font-semibold px-5 py-2 rounded-xl transition-all"
              style={{
                background: canSubmit ? 'linear-gradient(135deg,rgba(14,165,233,0.3),rgba(16,185,129,0.2))' : 'rgba(255,255,255,0.05)',
                border: `1px solid ${canSubmit ? 'rgba(14,165,233,0.4)' : 'rgba(255,255,255,0.08)'}`,
                color: canSubmit ? '#38bdf8' : '#475569',
                cursor: canSubmit ? 'pointer' : 'not-allowed',
              }}>
              + Add Tool
            </button>
          </div>
        </div>
      </div>
    </>
  )
}

// ── Mini efficiency bar ───────────────────────────────────────────────────────
function EffBar({ label, value, greenAt = 20 }) {
  const s = effBadge(value, greenAt)
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[10px] text-slate-500 w-28 shrink-0">{label}</span>
      <div className="flex items-center gap-1.5 flex-1">
        <div className="flex-1 h-1 bg-slate-700 rounded-full overflow-hidden">
          <div className="h-full rounded-full" style={{ width: `${Math.min(value ?? 0, 100)}%`, background: s.bar }} />
        </div>
        <span className="text-[11px] font-semibold w-8 text-right" style={{ color: s.color }}>
          {value !== null ? `${value}%` : '—'}
        </span>
      </div>
    </div>
  )
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function ToolsROI({ tools: sheetTools, leads = [] }) {
  const {
    tools: localTools, addTool, updateTool, removeTool,
    toolCustomMetrics, setToolCustomMetrics,
    toolCustomValues,  setToolCustomValues,
  } = useCrmContext()
  const [showAdd,       setShowAdd]       = useState(false)
  const [expandedId,    setExpandedId]    = useState(null)
  const [addingMetric,  setAddingMetric]  = useState(false)
  const [newMetricName, setNewMetricName] = useState('')

  const customMetrics = toolCustomMetrics || []
  const customValues  = toolCustomValues  || {}

  const getCustomVal = useCallback((toolId, key) => customValues[toolId]?.[key] ?? 0, [customValues])
  const saveCustomVal = useCallback((toolId, key, val) => {
    setToolCustomValues({ ...customValues, [toolId]: { ...customValues[toolId], [key]: val } })
  }, [customValues, setToolCustomValues])

  const addCustomMetric = () => {
    const label = newMetricName.trim()
    if (!label) return
    const key = 'cm_' + label.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '')
    if (customMetrics.some(m => m.key === key)) return
    setToolCustomMetrics([...customMetrics, { key, label }])
    setNewMetricName('')
    setAddingMetric(false)
  }

  const removeCustomMetric = (key) => {
    if (!window.confirm('Remove this custom metric from all tools?')) return
    setToolCustomMetrics(customMetrics.filter(m => m.key !== key))
    const cleaned = {}
    Object.entries(customValues).forEach(([tid, vals]) => {
      const { [key]: _, ...rest } = vals
      cleaned[tid] = rest
    })
    setToolCustomValues(cleaned)
  }

  const allKpiRows = [...KPI_ROWS, ...customMetrics]

  // Count pipeline leads whose source matches a tool name (case-insensitive)
  const leadCountBySource = useMemo(() => {
    const counts = {}
    leads.forEach(l => {
      const src = (l.source || '').trim().toLowerCase()
      if (src) counts[src] = (counts[src] || 0) + 1
    })
    return counts
  }, [leads])

  const localNames = new Set(localTools.map(t => t.name?.trim().toLowerCase()).filter(Boolean))
  const allTools = [
    ...localTools.map(t => ({ ...t, _local: true })),
    ...sheetTools.filter(t => !localNames.has(t.name?.trim().toLowerCase())).map(t => ({ ...t, _sheet: true })),
  ].map(t => {
    const srcKey = (t.name || '').trim().toLowerCase()
    const pipelineLeads = leadCountBySource[srcKey]
    return {
      ...t,
      leadsGenerated: pipelineLeads !== undefined ? pipelineLeads : t.leadsGenerated,
      ...computeEfficiency({
        ...t,
        leadsGenerated: pipelineLeads !== undefined ? pipelineLeads : t.leadsGenerated,
      }),
    }
  })

  const countingTools    = allTools.filter(t => t.countsTowardTotalLeads !== false)
  const excludedToolNames = new Set(
    allTools.filter(t => t.countsTowardTotalLeads === false).map(t => (t.name || '').trim().toLowerCase())
  )

  const totals = KPI_ROWS.reduce((acc, { key }) => ({
    ...acc,
    [key]: (key === 'leadsGenerated' ? countingTools : allTools).reduce((s, t) => s + (t[key] || 0), 0),
  }), {})
  const totalMonthlyCost = allTools.reduce((s, t) => s + (t.monthlyCost || 0), 0)

  const customTotals = customMetrics.reduce((acc, { key }) => ({
    ...acc,
    [key]: localTools.reduce((s, t) => s + getCustomVal(t._id, key), 0),
  }), {})

  // Team Totals: leads = pipeline leads whose source doesn't match an excluded tool
  const filteredLeadsCount = excludedToolNames.size === 0
    ? leads.length
    : leads.filter(l => !excludedToolNames.has((l.source || '').trim().toLowerCase())).length
  const totalsDisplay = { ...totals, leadsGenerated: filteredLeadsCount }

  const totalEff = computeEfficiency({
    ...totalsDisplay,
    monthlyCost: totalMonthlyCost,
  })

  const handleExport = () => {
    const customHeaders = customMetrics.map(m => m.label)
    const headers = ['Tool', 'Source', 'Counts Toward Total Leads', ...KPI_ROWS.map(r => r.label), ...customHeaders, 'Monthly Cost', 'ROI', 'Email Reply%', 'Invite Reply%', 'Meeting Rate%', 'Proposal Rate%', 'Full Funnel%', 'Cost/Lead', 'Cost/Reply', 'Cost/Meeting']
    const rows = allTools.map(t => [
      t.name, t._local ? 'Manual' : 'Sheet',
      t.countsTowardTotalLeads !== false ? 'Yes' : 'No',
      ...KPI_ROWS.map(({ key }) => key === 'revenueGenerated' ? fmtRev(t[key]) : (t[key] ?? 0)),
      ...customMetrics.map(({ key }) => t._local ? getCustomVal(t._id, key) : '—'),
      costLbl(t.monthlyCost),
      t.roi !== null ? `${t.roi}x` : '∞',
      t.emailReplyRate  !== null ? `${t.emailReplyRate}%`  : '—',
      t.inviteReplyRate !== null ? `${t.inviteReplyRate}%` : '—',
      t.meetingRate     !== null ? `${t.meetingRate}%`     : '—',
      t.proposalRate    !== null ? `${t.proposalRate}%`    : '—',
      t.overallFunnel   !== null ? `${t.overallFunnel}%`   : '—',
      t.countsTowardTotalLeads !== false ? (t.cpl !== null ? `₹${t.cpl}` : '—') : 'N/A',
      t.cpr             !== null ? `₹${t.cpr}`             : '—',
      t.cpm             !== null ? `₹${t.cpm}`             : '—',
    ])
    exportToCsv([headers, ...rows], 'scirio-tools-roi.csv')
  }

  const glassCard = {
    background: 'linear-gradient(135deg,rgba(15,23,42,0.85) 0%,rgba(30,41,59,0.65) 100%)',
    backdropFilter: 'blur(20px)',
    border: '1px solid rgba(255,255,255,0.07)',
    boxShadow: '0 4px 24px rgba(0,0,0,0.35)',
  }

  return (
    <div className="space-y-4">

      {/* Toolbar */}
      <div className="flex items-center gap-2 justify-end flex-wrap">
        {localTools.length > 0 && (
          <span className="text-xs font-medium px-2.5 py-1 rounded-full mr-auto"
            style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)', color: '#34d399' }}>
            {localTools.length} tool{localTools.length !== 1 ? 's' : ''} tracked
          </span>
        )}
        <button onClick={() => setShowAdd(true)}
          className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg"
          style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)', color: '#10b981' }}>
          + Add Tool
        </button>
        <button onClick={handleExport}
          className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg"
          style={{ background: 'rgba(14,165,233,0.12)', border: '1px solid rgba(14,165,233,0.25)', color: '#38bdf8' }}>
          ↓ Export CSV
        </button>
      </div>

      {/* Tool cards */}
      {allTools.length === 0 ? (
        <div className="rounded-2xl p-10 text-center text-slate-500" style={glassCard}>
          No tools tracked yet — click "+ Add Tool" to get started
        </div>
      ) : (
        <div className="space-y-3">
          {allTools.map(tool => {
            const isExpanded = expandedId === (tool._id || tool.name)
            const toggle     = () => setExpandedId(isExpanded ? null : (tool._id || tool.name))

            return (
              <div key={tool._id || tool.name} className="rounded-2xl overflow-hidden" style={glassCard}>

                {/* ── Card header ── */}
                <div className="px-5 py-4 flex items-center gap-4 cursor-pointer select-none"
                  onClick={toggle}
                  style={{ borderBottom: isExpanded ? '1px solid rgba(255,255,255,0.06)' : 'none' }}>

                  {/* Name + badge */}
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    {tool._local
                      ? <EditName value={tool.name} onSave={v => updateTool(tool._id, { name: v })} />
                      : <span className="font-semibold text-white truncate">{tool.name}</span>}
                    {tool._local && (
                      <span className="text-[9px] font-bold px-1.5 py-px rounded-full shrink-0"
                        style={{ background: 'rgba(16,185,129,0.12)', color: '#34d399', border: '1px solid rgba(16,185,129,0.2)' }}>Manual</span>
                    )}
                    {tool._sheet && (
                      <span className="text-[9px] font-bold px-1.5 py-px rounded-full shrink-0"
                        style={{ background: 'rgba(14,165,233,0.08)', color: '#7dd3fc', border: '1px solid rgba(14,165,233,0.15)' }}>Sheet</span>
                    )}
                    {tool.countsTowardTotalLeads === false && (
                      <span className="text-[9px] font-bold px-1.5 py-px rounded-full shrink-0"
                        style={{ background: 'rgba(239,68,68,0.1)', color: '#f87171', border: '1px solid rgba(239,68,68,0.2)' }}>
                        excl. totals
                      </span>
                    )}
                    {/* Toggle: counts toward total leads */}
                    {tool._local && (
                      <button
                        onClick={e => { e.stopPropagation(); updateTool(tool._id, { countsTowardTotalLeads: !tool.countsTowardTotalLeads }) }}
                        title={tool.countsTowardTotalLeads ? 'Counts toward total leads — click to exclude' : 'Excluded from total leads — click to include'}
                        className="text-[9px] font-bold px-1.5 py-px rounded-full shrink-0 transition-all"
                        style={tool.countsTowardTotalLeads
                          ? { background: 'rgba(16,185,129,0.08)', color: '#34d399', border: '1px solid rgba(16,185,129,0.2)', cursor: 'pointer' }
                          : { background: 'rgba(100,116,139,0.1)', color: '#64748b', border: '1px solid rgba(100,116,139,0.2)', cursor: 'pointer' }
                        }>
                        {tool.countsTowardTotalLeads ? '✓ leads' : '○ leads'}
                      </button>
                    )}
                  </div>

                  {/* Quick stats */}
                  <div className="hidden sm:flex items-center gap-5 text-xs">
                    <div className="text-center">
                      <p className="text-slate-500">Leads</p>
                      <p className="font-bold text-slate-200">{tool.leadsGenerated}</p>
                    </div>
                    <div className="text-center">
                      <p className="text-slate-500">Meetings</p>
                      <p className="font-bold text-slate-200">{tool.meetingsBooked}</p>
                    </div>
                    <div className="text-center">
                      <p className="text-slate-500">Revenue</p>
                      <p className="font-bold text-slate-200">{fmtRev(tool.revenueGenerated)}</p>
                    </div>
                    <div className="text-center">
                      <p className="text-slate-500">Cost/mo</p>
                      <p className="font-bold text-slate-200">{costLbl(tool.monthlyCost)}</p>
                    </div>
                    <div className="text-center">
                      <p className="text-slate-500">ROI</p>
                      <p className="font-bold" style={{ color: '#38bdf8' }}>
                        {tool.roi === null ? '∞' : `${tool.roi}x`}
                      </p>
                    </div>
                    {/* Overall funnel efficiency badge */}
                    <div className="text-center">
                      <p className="text-slate-500">Efficiency</p>
                      {(() => { const s = effBadge(tool.overallFunnel); return (
                        <span className="text-xs font-bold px-2 py-0.5 rounded-md" style={{ background: s.bg, color: s.color }}>
                          {tool.overallFunnel !== null ? `${tool.overallFunnel}%` : '—'}
                        </span>
                      )})()}
                    </div>
                  </div>

                  {/* Delete */}
                  <div className="flex items-center gap-2">
                    {tool._local && (
                      <button onClick={e => { e.stopPropagation(); removeTool(tool._id) }}
                        className="w-8 h-8 flex items-center justify-center rounded text-slate-600 hover:text-red-400 hover:bg-red-400/10 transition-all text-xs">
                        ✕
                      </button>
                    )}
                    <span className="text-slate-500 text-sm transition-transform duration-200" style={{ transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}>▾</span>
                  </div>
                </div>

                {/* ── Expanded detail ── */}
                {isExpanded && (
                  <div className="px-5 py-4 grid grid-cols-1 md:grid-cols-2 gap-6">

                    {/* KPI table */}
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-3">KPI Tracker</p>
                      <div className="rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.06)' }}>
                        <div className="grid grid-cols-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 px-4 py-2"
                          style={{ background: 'rgba(15,23,42,0.6)', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                          <span>Metric</span><span className="text-right">Value</span>
                        </div>
                        {/* Built-in KPI rows */}
                        {KPI_ROWS.map(({ key, label }) => {
                          const isAutoLeads = key === 'leadsGenerated' && leadCountBySource[(tool.name || '').trim().toLowerCase()] !== undefined
                          return (
                            <div key={key} className="grid grid-cols-2 items-center px-4 py-2.5"
                              style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                              <span className="text-sm text-slate-300 flex items-center gap-1.5">
                                {label}
                                {isAutoLeads && (
                                  <span className="text-[9px] font-bold px-1.5 py-px rounded-full"
                                    style={{ background: 'rgba(16,185,129,0.1)', color: '#34d399', border: '1px solid rgba(16,185,129,0.2)' }}>
                                    auto
                                  </span>
                                )}
                              </span>
                              <span className="text-right font-semibold text-slate-200">
                                {isAutoLeads
                                  ? <span className="text-slate-200 font-semibold text-sm">{tool[key] ?? 0}</span>
                                  : tool._local
                                    ? <EditNum value={tool[key]} onSave={v => updateTool(tool._id, { [key]: v })} />
                                    : (key === 'revenueGenerated' ? fmtRev(tool[key]) : (tool[key] ?? 0))
                                }
                              </span>
                            </div>
                          )
                        })}
                        {/* Custom metric rows */}
                        {customMetrics.map(({ key, label }) => (
                          <div key={key} className="grid items-center px-4 py-2.5"
                            style={{ gridTemplateColumns: '1fr auto auto', borderBottom: '1px solid rgba(255,255,255,0.04)', background: 'rgba(14,165,233,0.03)' }}>
                            <span className="text-sm text-slate-300 flex items-center gap-1.5">
                              {label}
                              <span className="text-[9px] font-bold px-1.5 py-px rounded-full"
                                style={{ background: 'rgba(14,165,233,0.1)', color: '#38bdf8', border: '1px solid rgba(14,165,233,0.2)' }}>Custom</span>
                            </span>
                            <span className="text-right font-semibold text-slate-200 mr-2">
                              {tool._local
                                ? <EditNum value={getCustomVal(tool._id, key)} onSave={v => saveCustomVal(tool._id, key, v)} />
                                : (getCustomVal(tool._id, key))}
                            </span>
                            <button onClick={() => removeCustomMetric(key)}
                              className="w-5 h-5 flex items-center justify-center rounded text-slate-600 hover:text-red-400 text-xs"
                              title="Remove metric">✕</button>
                          </div>
                        ))}
                        {/* Monthly cost row */}
                        <div className="grid grid-cols-2 items-center px-4 py-2.5"
                          style={{ borderTop: '1px solid rgba(255,255,255,0.08)', background: 'rgba(15,23,42,0.4)' }}>
                          <span className="text-sm text-slate-300">Monthly Cost</span>
                          <span className="text-right font-semibold text-slate-200">
                            {tool._local
                              ? <EditNum value={tool.monthlyCost} onSave={v => updateTool(tool._id, { monthlyCost: v })} />
                              : costLbl(tool.monthlyCost)}
                          </span>
                        </div>
                        {/* Add custom metric */}
                        {tool._local && (
                          <div className="px-4 py-2.5" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                            {addingMetric ? (
                              <div className="flex items-center gap-2">
                                <input
                                  value={newMetricName}
                                  onChange={e => setNewMetricName(e.target.value)}
                                  onKeyDown={e => { if (e.key === 'Enter') addCustomMetric(); if (e.key === 'Escape') { setAddingMetric(false); setNewMetricName('') } }}
                                  autoFocus
                                  placeholder="Metric name (e.g. Demos Given)"
                                  style={{ flex: 1, background: 'rgba(14,165,233,0.08)', border: '1px solid rgba(14,165,233,0.3)', color: '#e2e8f0', borderRadius: 8, outline: 'none', fontSize: 12, padding: '5px 10px' }}
                                />
                                <button onClick={addCustomMetric}
                                  className="text-xs font-semibold px-3 py-1 rounded-lg"
                                  style={{ background: 'rgba(14,165,233,0.15)', border: '1px solid rgba(14,165,233,0.35)', color: '#38bdf8' }}>
                                  Add
                                </button>
                                <button onClick={() => { setAddingMetric(false); setNewMetricName('') }}
                                  className="text-xs text-slate-500 px-2 py-1">
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button onClick={() => setAddingMetric(true)}
                                className="flex items-center gap-1.5 text-xs font-semibold w-full justify-center py-1 rounded-lg transition-all"
                                style={{ color: '#38bdf8', border: '1px dashed rgba(14,165,233,0.25)', background: 'rgba(14,165,233,0.04)' }}>
                                + Add Metric
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Efficiency panel */}
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-3">Efficiency Metrics</p>
                      <div className="space-y-3 rounded-xl p-4" style={{ background: 'rgba(15,23,42,0.5)', border: '1px solid rgba(255,255,255,0.06)' }}>
                        <EffBar label="Email Reply Rate"    value={tool.emailReplyRate}  greenAt={20} />
                        <EffBar label="Invite Reply Rate"   value={tool.inviteReplyRate} greenAt={20} />
                        <EffBar label="Lead → Meeting"      value={tool.meetingRate}     greenAt={15} />
                        <EffBar label="Meeting → Proposal"  value={tool.proposalRate}    greenAt={50} />
                        <div className="pt-1" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                          <EffBar label="Full Funnel %"     value={tool.overallFunnel}   greenAt={10} />
                        </div>
                      </div>

                      {/* ROI + Cost metrics */}
                      <div className="mt-3 grid grid-cols-3 gap-2">
                        {[
                          { label: 'ROI', value: tool.roi !== null ? `${tool.roi}x` : '∞', color: '#38bdf8' },
                          tool.countsTowardTotalLeads === false
                            ? { label: 'Cost / Reply', value: tool.cpr !== null ? `₹${tool.cpr}` : '—', color: '#fb923c' }
                            : { label: 'Cost / Lead',  value: tool.cpl !== null ? `₹${tool.cpl}` : '—', color: '#a78bfa' },
                          { label: 'Cost / Meeting', value: tool.cpm !== null ? `₹${tool.cpm}` : '—', color: '#a78bfa' },
                        ].map(({ label, value, color }) => (
                          <div key={label} className="rounded-xl px-3 py-2.5 text-center"
                            style={{ background: 'rgba(15,23,42,0.6)', border: '1px solid rgba(255,255,255,0.07)' }}>
                            <p className="text-[10px] text-slate-500">{label}</p>
                            <p className="text-sm font-bold mt-0.5" style={{ color }}>{value}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Team Totals */}
      {allTools.length > 1 && (
        <div className="rounded-2xl p-5" style={glassCard}>
          <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-4">
            Team Totals{excludedToolNames.size > 0 ? ` — Leads from ${countingTools.length} tool${countingTools.length !== 1 ? 's' : ''} (${excludedToolNames.size} excluded)` : ' — All Tools Combined'}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
            {KPI_ROWS.map(({ key, label }) => (
              <div key={key} className="rounded-xl px-3 py-2.5 text-center"
                style={{ background: 'rgba(15,23,42,0.6)', border: '1px solid rgba(255,255,255,0.06)' }}>
                <p className="text-[10px] text-slate-500">{label}</p>
                <p className="text-sm font-bold text-slate-200 mt-0.5">
                  {key === 'revenueGenerated' ? fmtRev(totalsDisplay[key]) : (totalsDisplay[key] ?? 0)}
                </p>
              </div>
            ))}
            {customMetrics.map(({ key, label }) => (
              <div key={key} className="rounded-xl px-3 py-2.5 text-center"
                style={{ background: 'rgba(14,165,233,0.05)', border: '1px solid rgba(14,165,233,0.15)' }}>
                <p className="text-[10px] text-slate-500 flex items-center justify-center gap-1">
                  {label}
                  <span style={{ background: 'rgba(14,165,233,0.1)', color: '#38bdf8', border: '1px solid rgba(14,165,233,0.2)', borderRadius: 4, fontSize: 8, padding: '0 4px' }}>Custom</span>
                </p>
                <p className="text-sm font-bold text-slate-200 mt-0.5">{customTotals[key] ?? 0}</p>
              </div>
            ))}
            <div className="rounded-xl px-3 py-2.5 text-center"
              style={{ background: 'rgba(15,23,42,0.6)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <p className="text-[10px] text-slate-500">Total Cost/mo</p>
              <p className="text-sm font-bold text-slate-200 mt-0.5">{costLbl(totalMonthlyCost)}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { label: 'Blended ROI',         value: totalEff.roi !== null ? `${totalEff.roi}x` : '∞',                   color: '#38bdf8' },
              { label: 'Blended Cost/Lead',   value: totalEff.cpl !== null ? `₹${totalEff.cpl}` : '—',                   color: '#a78bfa' },
              { label: 'Email Reply Rate',     value: totalEff.emailReplyRate  !== null ? `${totalEff.emailReplyRate}%`  : '—', color: '#34d399' },
              { label: 'Invite Reply Rate',    value: totalEff.inviteReplyRate !== null ? `${totalEff.inviteReplyRate}%` : '—', color: '#34d399' },
              { label: 'Lead → Meeting',       value: totalEff.meetingRate     !== null ? `${totalEff.meetingRate}%`     : '—', color: '#fbbf24' },
              { label: 'Full Funnel Eff.',     value: totalEff.overallFunnel   !== null ? `${totalEff.overallFunnel}%`   : '—', color: '#a78bfa' },
            ].map(({ label, value, color }) => (
              <div key={label} className="rounded-xl px-4 py-3 text-center"
                style={{ background: 'rgba(15,23,42,0.5)', border: '1px solid rgba(255,255,255,0.07)' }}>
                <p className="text-[10px] text-slate-500">{label}</p>
                <p className="text-base font-bold mt-0.5" style={{ color }}>{value}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add trigger */}
      <button onClick={() => setShowAdd(true)}
        className="flex items-center gap-2 text-sm font-semibold px-4 py-3 rounded-2xl transition-all w-full justify-center"
        style={{ background: 'rgba(16,185,129,0.05)', border: '1px dashed rgba(16,185,129,0.25)', color: '#34d399' }}>
        + Add Tool / Channel
      </button>

      {/* Legend */}
      <div className="rounded-xl px-4 py-3 text-xs text-slate-500"
        style={{ background: 'rgba(14,165,233,0.04)', border: '1px solid rgba(14,165,233,0.1)' }}>
        <span className="font-semibold text-slate-400">Efficiency %</span> = Proposals Sent ÷ Leads Generated (full funnel). ·{' '}
        <span className="font-semibold text-slate-400">ROI</span> = Revenue ÷ Monthly Cost.{' '}
        <span className="text-emerald-400">∞</span> = free tier. · Click a tool card to expand KPIs and efficiency breakdown. · Manual rows: click any value to edit.
      </div>

      {showAdd && <AddToolModal onAdd={addTool} onClose={() => setShowAdd(false)} />}
    </div>
  )
}

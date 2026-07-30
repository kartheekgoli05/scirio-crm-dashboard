import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react'
import { useCrmContext } from '../context/CrmContext'

// ── Stage list (mirrors LeadTable.jsx) ────────────────────────────────────────
const STAGES = [
  { name: 'Cold Email Outreach to be sent', short: 'Cold Email',    color: { bg: 'rgba(6,182,212,0.15)',   border: 'rgba(6,182,212,0.38)',   text: '#67e8f9' } },
  { name: 'Intro Email to be sent',         short: 'Intro Email',   color: { bg: 'rgba(100,116,139,0.18)', border: 'rgba(100,116,139,0.4)', text: '#94a3b8' } },
  { name: 'Follow up needed',               short: 'Follow up',     color: { bg: 'rgba(249,115,22,0.15)',  border: 'rgba(249,115,22,0.35)',  text: '#fdba74' } },
  { name: 'Ready to call',                  short: 'Ready to call', color: { bg: 'rgba(14,165,233,0.15)', border: 'rgba(14,165,233,0.35)', text: '#7dd3fc' } },
  { name: 'Meeting Scheduled',              short: 'Meeting Set',   color: { bg: 'rgba(59,130,246,0.15)', border: 'rgba(59,130,246,0.35)', text: '#93c5fd' } },
  { name: 'Post Call Brief',                short: 'Post Call Brief', color: { bg: 'rgba(20,184,166,0.15)', border: 'rgba(20,184,166,0.38)', text: '#5eead4' } },
  { name: 'Follow up post call brief',      short: 'Follow Up',     color: { bg: 'rgba(124,58,237,0.15)', border: 'rgba(124,58,237,0.38)', text: '#ddd6fe' } },
  { name: 'Proposal Prep',                  short: 'Proposal Prep', color: { bg: 'rgba(168,85,247,0.15)', border: 'rgba(168,85,247,0.35)', text: '#d8b4fe' } },
  { name: 'Proposal Sent / Discussion',     short: 'Proposal Out',  color: { bg: 'rgba(139,92,246,0.15)', border: 'rgba(139,92,246,0.35)', text: '#c4b5fd' } },
  { name: 'Proposal Follow Up',             short: 'Proposal F/U',  color: { bg: 'rgba(99,102,241,0.15)', border: 'rgba(99,102,241,0.35)', text: '#a5b4fc' } },
  { name: 'Negotiation',                    short: 'Negotiation',   color: { bg: 'rgba(236,72,153,0.15)', border: 'rgba(236,72,153,0.35)', text: '#f9a8d4' } },
  { name: 'Closed Won',                     short: 'Closed Won',    color: { bg: 'rgba(16,185,129,0.15)', border: 'rgba(16,185,129,0.35)', text: '#6ee7b7' } },
  { name: 'Closed Lost',                    short: 'Closed Lost',   color: { bg: 'rgba(239,68,68,0.15)',  border: 'rgba(239,68,68,0.35)',  text: '#fca5a5' } },
  { name: 'On Hold',                        short: 'On Hold',       color: { bg: 'rgba(245,158,11,0.15)', border: 'rgba(245,158,11,0.35)', text: '#fcd34d' } },
  { name: 'Dead Lead',                      short: 'Dead Lead',     color: { bg: 'rgba(71,85,105,0.15)',  border: 'rgba(71,85,105,0.35)',  text: '#64748b' } },
]
const STAGE_MAP = Object.fromEntries(STAGES.map(s => [s.name, s]))
const getStage  = (n) => STAGE_MAP[n] || null

// ── Helpers ───────────────────────────────────────────────────────────────────
const fmtDate = (iso) => {
  const d = new Date(iso + 'T00:00:00')
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}

const toIsoDate = (d) => d.toISOString().slice(0, 10)

const todayIso = () => toIsoDate(new Date())

// DB-sourced leads have a real, stable id — use it as identity so two leads that share the same
// company+contact text (duplicate rows) never collide on the same status-update entry. Sheet
// leads have no id, so they still fall back to the company||contact string.
const identityFor = (lead) => lead?._id ? `id:${lead._id}` : `ck:${lead?.company || ''}||${lead?.contact || ''}`

function exportCSV(leads, dates, cellMap, getContactInfo) {
  const header = ['Name', 'Company', 'Email', 'Phone', 'Stage', 'Follow Up', ...dates.map(fmtDate)]
  const rows   = leads.map(l => {
    const key    = identityFor(l)
    const { email, phone } = getContactInfo(l)
    const fuDate = l.followUpDate
      ? (() => { const d = new Date(l.followUpDate + 'T00:00:00'); return `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}` })()
      : ''
    return [
      l.contact || '',
      l.company || '',
      email,
      phone,
      l.stage   || '',
      fuDate,
      ...dates.map(d => cellMap.get(`${key}::${d}`) || ''),
    ]
  })
  const csv  = [header, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
  const blob = new Blob([csv], { type: 'text/csv' })
  const a    = document.createElement('a')
  a.href     = URL.createObjectURL(blob)
  a.download = `lead-status-${todayIso()}.csv`
  a.click()
}

// ── Frozen-column widths (px) — must match colWidths below ───────────────────
const COL_NAME     = 155
const COL_COMPANY  = 145
const COL_EMAIL    = 170
const COL_PHONE    = 110
const COL_STAGE    = 145
const COL_FOLLOWUP = 100
const FROZEN_TOTAL = COL_NAME + COL_COMPANY + COL_EMAIL + COL_PHONE + COL_STAGE + COL_FOLLOWUP
const DATE_COL_W   = 160

// Shared cell style for the spreadsheet look
const cellBase = {
  border: '1px solid rgba(200,200,200,0.18)',
  background: '#ffffff',
  color: '#1e293b',
  padding: '6px 8px',
  fontSize: 12,
  lineHeight: '1.4',
  wordBreak: 'break-word',
  whiteSpace: 'pre-wrap',
  verticalAlign: 'top',
  textAlign: 'center',
}

const headerCellBase = {
  ...cellBase,
  background: '#f1f5f9',
  color: '#334155',
  fontWeight: 700,
  fontSize: 11,
  whiteSpace: 'nowrap',
  wordBreak: 'normal',
  textAlign: 'center',
}

// ── Inline stage editor ───────────────────────────────────────────────────────
function StageCell({ stage, leadKey, onUpdate, lead }) {
  const [editing, setEditing] = useState(false)
  const s = getStage(stage)

  const handleChange = (e) => {
    const newStage = e.target.value
    setEditing(false)
    onUpdate(lead, { stage: newStage })
  }

  const stageLeft = COL_NAME + COL_COMPANY + COL_EMAIL + COL_PHONE

  if (editing) {
    return (
      <td style={{ ...cellBase, width: COL_STAGE, minWidth: COL_STAGE, maxWidth: COL_STAGE, position: 'sticky', left: stageLeft, zIndex: 2, background: '#fff', padding: 4 }}>
        <select
          autoFocus
          value={stage || ''}
          onChange={handleChange}
          onBlur={() => setEditing(false)}
          style={{ width: '100%', fontSize: 11, background: '#f8fafc', border: '1px solid #94a3b8', borderRadius: 6, padding: '4px 6px', color: '#1e293b', outline: 'none' }}
        >
          {STAGES.map(st => (
            <option key={st.name} value={st.name}>{st.short}</option>
          ))}
        </select>
      </td>
    )
  }

  return (
    <td
      onClick={() => setEditing(true)}
      title="Click to change stage"
      style={{ ...cellBase, width: COL_STAGE, minWidth: COL_STAGE, maxWidth: COL_STAGE, position: 'sticky', left: stageLeft, zIndex: 2, cursor: 'pointer', background: '#fff', padding: '5px 6px' }}
    >
      {s ? (
        <span style={{ display: 'inline-block', fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 999, background: s.color.bg, color: s.color.text, border: `1px solid ${s.color.border}`, whiteSpace: 'nowrap' }}>
          {s.short}
        </span>
      ) : (
        <span style={{ color: '#94a3b8', fontStyle: 'italic', fontSize: 11 }}>—</span>
      )}
    </td>
  )
}

// ── Inline date-cell editor ───────────────────────────────────────────────────
function DateCell({ value, lead, date, upsertStatusUpdate }) {
  const [editing, setEditing]   = useState(false)
  const [draft,   setDraft]     = useState(value || '')
  const taRef                   = useRef(null)

  useEffect(() => { if (editing) { setDraft(value || ''); taRef.current?.focus() } }, [editing])

  const commit = useCallback(() => {
    setEditing(false)
    const trimmed = draft.trim()
    if (trimmed !== (value || '').trim()) {
      upsertStatusUpdate(lead, date, trimmed)
    }
  }, [draft, value, lead, date, upsertStatusUpdate])

  if (editing) {
    return (
      <td style={{ ...cellBase, width: DATE_COL_W, minWidth: DATE_COL_W, maxWidth: DATE_COL_W, padding: 4, background: '#fff' }}>
        <textarea
          ref={taRef}
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commit() } if (e.key === 'Escape') { setEditing(false); setDraft(value || '') } }}
          rows={3}
          placeholder="Type update… Enter to save"
          style={{ width: '100%', fontSize: 11, background: '#f0f9ff', border: '1px solid #38bdf8', borderRadius: 6, padding: '4px 6px', color: '#1e293b', outline: 'none', resize: 'vertical', lineHeight: '1.4' }}
        />
      </td>
    )
  }

  return (
    <td
      onClick={() => setEditing(true)}
      title={value ? 'Click to edit' : 'Click to add update'}
      style={{ ...cellBase, width: DATE_COL_W, minWidth: DATE_COL_W, maxWidth: DATE_COL_W, cursor: 'pointer', background: value ? '#fff' : '#fff' }}
      className="group/datecell"
    >
      {value
        ? <span style={{ fontSize: 11, color: '#1e293b' }}>{value}</span>
        : <span style={{ fontSize: 18, color: '#cbd5e1', opacity: 0 }} className="group-hover/datecell:opacity-100 transition-opacity select-none">+</span>
      }
    </td>
  )
}

// ── Add Update Modal ──────────────────────────────────────────────────────────
function AddUpdateModal({ leads, upsertStatusUpdate, onClose }) {
  const [selectedLead, setSelectedLead] = useState(null)
  const [date,     setDate]     = useState(todayIso())
  const [text,     setText]     = useState('')
  const [search,   setSearch]   = useState('')

  const filtered = useMemo(() => {
    if (!search.trim()) return leads.slice(0, 40)
    const q = search.toLowerCase()
    return leads.filter(l => (l.contact || '').toLowerCase().includes(q) || (l.company || '').toLowerCase().includes(q)).slice(0, 40)
  }, [leads, search])

  const handleSave = () => {
    if (!selectedLead || !date || !text.trim()) return
    upsertStatusUpdate(selectedLead, date, text.trim())
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overlay-enter" style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(8px)' }} onClick={onClose}>
      <div onClick={e => e.stopPropagation()} className="w-full max-w-md rounded-2xl overflow-hidden modal-enter" style={{ background: 'rgba(6,11,20,0.99)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 24px 64px rgba(0,0,0,0.8)' }}>

        {/* Header */}
        <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)', background: 'rgba(14,165,233,0.06)' }}>
          <div>
            <h3 className="text-sm font-bold text-white">Add Follow-up Update</h3>
            <p className="text-xs text-slate-500 mt-0.5">Log a dated note for a lead</p>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-white text-lg leading-none">✕</button>
        </div>

        <div className="p-5 space-y-4">
          {/* Lead picker */}
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Lead</p>
            <input
              type="text"
              placeholder="Search name or company…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ width: '100%', background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(255,255,255,0.12)', color: '#e2e8f0', borderRadius: 10, outline: 'none', fontSize: 13, padding: '8px 12px' }}
            />
            <div className="mt-1.5 max-h-40 overflow-y-auto rounded-xl" style={{ border: '1px solid rgba(255,255,255,0.07)' }}>
              {filtered.map(l => {
                const key = identityFor(l)
                const active = selectedLead && identityFor(selectedLead) === key
                return (
                  <button key={key} onClick={() => setSelectedLead(l)}
                    className="w-full text-left px-3 py-2 text-xs transition-all"
                    style={{ background: active ? 'rgba(14,165,233,0.15)' : 'transparent', color: active ? '#7dd3fc' : '#cbd5e1', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                    <span className="font-semibold">{l.contact || '—'}</span>
                    <span className="text-slate-500 ml-2">{l.company}</span>
                  </button>
                )
              })}
              {filtered.length === 0 && <p className="px-3 py-2 text-xs text-slate-500">No leads found</p>}
            </div>
          </div>

          {/* Date */}
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Date</p>
            <input type="date" value={date} onChange={e => setDate(e.target.value)}
              style={{ width: '100%', background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(255,255,255,0.12)', color: '#e2e8f0', borderRadius: 10, outline: 'none', fontSize: 13, padding: '8px 12px' }} />
          </div>

          {/* Text */}
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Update</p>
            <textarea value={text} onChange={e => setText(e.target.value)} rows={3} placeholder="e.g. Sent follow-up email, awaiting reply…"
              style={{ width: '100%', background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(255,255,255,0.12)', color: '#e2e8f0', borderRadius: 10, outline: 'none', fontSize: 13, padding: '8px 12px', resize: 'vertical' }} />
          </div>
        </div>

        <div className="px-5 pb-5 flex gap-3">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-slate-400" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>Cancel</button>
          <button onClick={handleSave} disabled={!selectedLead || !date || !text.trim()}
            className="flex-1 py-2.5 rounded-xl text-sm font-bold transition-all disabled:opacity-40"
            style={{ background: 'linear-gradient(135deg,rgba(14,165,233,0.25),rgba(16,185,129,0.15))', border: '1px solid rgba(14,165,233,0.4)', color: '#38bdf8' }}>
            Save Update
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────
export default function LeadStatusUpdate({ leads = [], updateOverride, statusUpdates = [], upsertStatusUpdate }) {
  const { getContactInfo, forceUpdateContactInfo, updateLead } = useCrmContext()

  // DB-sourced leads (CSV-imported / manually added) are canonical rows in crm_leads and must
  // be updated directly — writing to crm_lead_overrides for them would be silently ignored
  // everywhere else in the app, since only sheet-sourced leads read from that overlay table.
  const applyLeadUpdate = useCallback((lead, fields) => {
    if (lead._source === 'db') updateLead && updateLead(lead._id, fields)
    else updateOverride && updateOverride(lead, fields)
  }, [updateLead, updateOverride])

  const [stageFilter, setStageFilter] = useState('all')
  const [search,      setSearch]      = useState('')
  const [showAdd,     setShowAdd]     = useState(false)
  const [editMode,    setEditMode]    = useState(false)
  const [draftLeads,  setDraftLeads]  = useState({})   // leadKey → { contact, company, email, phone, stage, followUpDate }
  const [draftCells,  setDraftCells]  = useState({})   // "leadKey::date" → text

  // Build pivot structures
  const dates = useMemo(() => {
    const set = new Set(statusUpdates.map(u => u.followup_date))
    return [...set].sort()
  }, [statusUpdates])

  // cellMap: "identity::date" → update_text — identity mirrors identityFor() so DB-lead rows
  // (which now carry lead_id) never collide with a different duplicate lead sharing the same text.
  const cellMap = useMemo(() => {
    const m = new Map()
    statusUpdates.forEach(u => {
      const identity = u.lead_id ? `id:${u.lead_id}` : `ck:${u.lead_key}`
      m.set(`${identity}::${u.followup_date}`, u.update_text)
    })
    return m
  }, [statusUpdates])

  // Filtered + sorted leads
  const filteredLeads = useMemo(() => {
    let out = [...leads]
    if (stageFilter !== 'all') out = out.filter(l => l.stage === stageFilter)
    if (search.trim()) {
      const q = search.toLowerCase()
      out = out.filter(l => (l.contact || '').toLowerCase().includes(q) || (l.company || '').toLowerCase().includes(q))
    }
    // De-dupe by identity — sheet leads with no id still share a rendering slot if they collide
    // on company+contact (unavoidable, they have no other identity), but DB leads with a real
    // id are never merged even if another lead shares the same company+contact text.
    const seen = new Set()
    out = out.filter(l => {
      const key = identityFor(l)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    // Sort: leads with any update first, then by company name
    const hasUpdate = (l) => dates.some(d => cellMap.has(`${identityFor(l)}::${d}`))
    out.sort((a, b) => {
      const aU = hasUpdate(a) ? 0 : 1
      const bU = hasUpdate(b) ? 0 : 1
      if (aU !== bU) return aU - bU
      return (a.company || '').localeCompare(b.company || '')
    })
    return out
  }, [leads, stageFilter, search, dates, cellMap])

  // Recovers the lead object behind a draft cell's identity when saving (see saveAllEdits)
  const leadByIdentity = useMemo(() => {
    const m = new Map()
    filteredLeads.forEach(l => m.set(identityFor(l), l))
    return m
  }, [filteredLeads])

  const handleExportCSV = useCallback(() => {
    exportCSV(filteredLeads, dates, cellMap, getContactInfo)
  }, [filteredLeads, dates, cellMap, getContactInfo])

  const enterEditMode = useCallback(() => {
    const ld = {}
    filteredLeads.forEach(lead => {
      const key = identityFor(lead)
      const { email, phone } = getContactInfo(lead)
      ld[key] = {
        contact:     lead.contact      || '',
        company:     lead.company      || '',
        email:       lead.email        || email || '',
        phone:       lead.phone        || phone || '',
        stage:       lead.stage        || '',
        followUpDate: lead.followUpDate || '',
      }
    })
    const cd = {}
    filteredLeads.forEach(lead => {
      const key = identityFor(lead)
      dates.forEach(d => { cd[`${key}::${d}`] = cellMap.get(`${key}::${d}`) || '' })
    })
    setDraftLeads(ld)
    setDraftCells(cd)
    setEditMode(true)
  }, [filteredLeads, dates, cellMap, getContactInfo])

  const cancelEdit = useCallback(() => {
    setDraftLeads({})
    setDraftCells({})
    setEditMode(false)
  }, [])

  const saveAllEdits = useCallback(() => {
    filteredLeads.forEach(lead => {
      const key = identityFor(lead)
      const draft = draftLeads[key]
      if (!draft) return
      const { email: ciEmail, phone: ciPhone } = getContactInfo(lead)
      const changes = {}
      if (draft.contact      !== (lead.contact      || ''))              changes.contact      = draft.contact
      if (draft.company      !== (lead.company      || ''))              changes.company      = draft.company
      if (draft.email        !== (lead.email        || ciEmail || ''))   changes.email        = draft.email
      if (draft.phone        !== (lead.phone        || ciPhone || ''))   changes.phone        = draft.phone
      if (draft.stage        !== (lead.stage        || ''))              changes.stage        = draft.stage
      if (draft.followUpDate !== (lead.followUpDate || ''))              changes.followUpDate = draft.followUpDate
      if (Object.keys(changes).length) applyLeadUpdate(lead, changes)
      // Always push email/phone/name changes to the matched contact so all tabs stay in sync
      const contactPatch = {}
      if ('email'            in changes) contactPatch.email            = changes.email
      if ('phone'            in changes) contactPatch.phone            = changes.phone
      if ('contactFirstName' in changes) contactPatch.contactFirstName = changes.contactFirstName
      if ('contactLastName'  in changes) contactPatch.contactLastName  = changes.contactLastName
      if (Object.keys(contactPatch).length) forceUpdateContactInfo(lead, contactPatch)
    })
    Object.entries(draftCells).forEach(([cellKey, text]) => {
      const sep      = cellKey.lastIndexOf('::')
      const identity = cellKey.slice(0, sep)
      const date     = cellKey.slice(sep + 2)
      if (text !== (cellMap.get(cellKey) || '')) {
        const lead = leadByIdentity.get(identity)
        if (lead) upsertStatusUpdate(lead, date, text)
      }
    })
    setEditMode(false)
    setDraftLeads({})
    setDraftCells({})
  }, [filteredLeads, draftLeads, draftCells, cellMap, leadByIdentity, getContactInfo, applyLeadUpdate, forceUpdateContactInfo, upsertStatusUpdate])

  const setLeadDraft = useCallback((key, field, value) => {
    setDraftLeads(prev => ({ ...prev, [key]: { ...prev[key], [field]: value } }))
  }, [])

  const setCellDraft = useCallback((cellKey, value) => {
    setDraftCells(prev => ({ ...prev, [cellKey]: value }))
  }, [])

  return (
    <div className="flex flex-col" style={{ height: 'calc(100vh - 120px)' }}>

      {/* ── Toolbar ── */}
      <div className="flex-shrink-0 flex flex-wrap items-center gap-3 px-1 pb-3">
        <div>
          <h2 className="text-lg font-bold text-white">Lead Status Update</h2>
          <p className="text-xs text-slate-500 mt-0.5">Stage + dated follow-up notes · {filteredLeads.length} leads · {dates.length} date{dates.length !== 1 ? 's' : ''}</p>
        </div>

        <div className="flex items-center gap-2 ml-auto flex-wrap">
          {/* Search — disabled in edit mode */}
          <input
            type="text"
            placeholder="Search name / company…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            disabled={editMode}
            className="text-xs rounded-xl px-3 py-2 outline-none transition-all"
            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#e2e8f0', width: 200, opacity: editMode ? 0.4 : 1 }}
          />

          {/* Stage filter — disabled in edit mode */}
          <select
            value={stageFilter}
            onChange={e => setStageFilter(e.target.value)}
            disabled={editMode}
            className="text-xs rounded-xl px-3 py-2 outline-none"
            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#e2e8f0', opacity: editMode ? 0.4 : 1 }}
          >
            <option value="all">All stages</option>
            {STAGES.map(s => <option key={s.name} value={s.name}>{s.short}</option>)}
          </select>

          {editMode ? (
            <>
              {/* Save All */}
              <button
                onClick={saveAllEdits}
                className="text-xs font-bold px-4 py-2 rounded-xl transition-all hover:opacity-90"
                style={{ background: 'rgba(16,185,129,0.2)', border: '1px solid rgba(16,185,129,0.5)', color: '#34d399' }}
              >
                💾 Save All
              </button>
              {/* Cancel */}
              <button
                onClick={cancelEdit}
                className="text-xs font-semibold px-3 py-2 rounded-xl transition-all hover:opacity-80"
                style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171' }}
              >
                ✕ Cancel
              </button>
            </>
          ) : (
            <>
              {/* Edit */}
              <button
                onClick={enterEditMode}
                className="text-xs font-semibold px-3 py-2 rounded-xl transition-all hover:opacity-80"
                style={{ background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.35)', color: '#fbbf24' }}
              >
                ✎ Edit
              </button>

              {/* Add Update */}
              <button
                onClick={() => setShowAdd(true)}
                className="text-xs font-semibold px-3 py-2 rounded-xl transition-all hover:opacity-80"
                style={{ background: 'rgba(14,165,233,0.12)', border: '1px solid rgba(14,165,233,0.3)', color: '#38bdf8' }}
              >
                + Add Update
              </button>

              {/* CSV Export */}
              <button
                onClick={handleExportCSV}
                className="text-xs font-semibold px-3 py-2 rounded-xl transition-all hover:opacity-80"
                style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)', color: '#34d399' }}
              >
                ↓ CSV
              </button>
            </>
          )}
        </div>
      </div>

      {/* ── Edit mode banner ── */}
      {editMode && (
        <div className="flex-shrink-0 flex items-center gap-3 px-4 py-2 rounded-xl mb-3 slide-up"
          style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)' }}>
          <span className="text-xs font-bold text-amber-400">✎ Edit Mode</span>
          <span className="text-xs text-slate-400">All cells are editable — change or clear any field, then click <strong className="text-green-400">Save All</strong> to apply.</span>
        </div>
      )}

      {/* ── Spreadsheet grid ── */}
      <div
        className="flex-1 overflow-auto rounded-xl"
        style={{ border: '1px solid rgba(200,200,200,0.2)', background: '#ffffff' }}
      >
        <table
          style={{
            borderCollapse: 'collapse',
            tableLayout: 'fixed',
            width: FROZEN_TOTAL + Math.max(dates.length, 1) * DATE_COL_W,
            minWidth: '100%',
          }}
        >
          <thead>
            {/* ── Row 1: column group labels + banner ── */}
            <tr>
              <th rowSpan={2} style={{ ...headerCellBase, width: COL_NAME, minWidth: COL_NAME, maxWidth: COL_NAME, position: 'sticky', left: 0, top: 0, zIndex: 40 }}>Name</th>
              <th rowSpan={2} style={{ ...headerCellBase, width: COL_COMPANY, minWidth: COL_COMPANY, maxWidth: COL_COMPANY, position: 'sticky', left: COL_NAME, top: 0, zIndex: 40 }}>Company</th>
              <th rowSpan={2} style={{ ...headerCellBase, width: COL_EMAIL, minWidth: COL_EMAIL, maxWidth: COL_EMAIL, position: 'sticky', left: COL_NAME + COL_COMPANY, top: 0, zIndex: 40 }}>Email</th>
              <th rowSpan={2} style={{ ...headerCellBase, width: COL_PHONE, minWidth: COL_PHONE, maxWidth: COL_PHONE, position: 'sticky', left: COL_NAME + COL_COMPANY + COL_EMAIL, top: 0, zIndex: 40 }}>Phone</th>
              <th rowSpan={2} style={{ ...headerCellBase, width: COL_STAGE, minWidth: COL_STAGE, maxWidth: COL_STAGE, position: 'sticky', left: COL_NAME + COL_COMPANY + COL_EMAIL + COL_PHONE, top: 0, zIndex: 40 }}>Stage</th>
              <th rowSpan={2} style={{ ...headerCellBase, width: COL_FOLLOWUP, minWidth: COL_FOLLOWUP, maxWidth: COL_FOLLOWUP, position: 'sticky', left: COL_NAME + COL_COMPANY + COL_EMAIL + COL_PHONE + COL_STAGE, top: 0, zIndex: 40, borderRight: '2px solid rgba(14,165,233,0.35)' }}>Follow Up</th>
              {dates.length > 0 ? (
                <th
                  colSpan={dates.length}
                  style={{ ...headerCellBase, position: 'sticky', top: 0, zIndex: 30, background: '#e0f2fe', color: '#0369a1', fontSize: 11, letterSpacing: '0.04em', borderLeft: '2px solid rgba(14,165,233,0.35)' }}
                >
                  Date-wise updates — follow-ups
                </th>
              ) : (
                <th style={{ ...headerCellBase, width: DATE_COL_W, position: 'sticky', top: 0, zIndex: 30, background: '#f8fafc', color: '#94a3b8', fontStyle: 'italic', fontWeight: 400 }}>
                  No updates yet · click "+ Add Update"
                </th>
              )}
            </tr>

            {/* ── Row 2: individual dates ── */}
            <tr>
              {dates.length > 0
                ? dates.map(d => (
                    <th key={d} style={{ ...headerCellBase, width: DATE_COL_W, minWidth: DATE_COL_W, maxWidth: DATE_COL_W, position: 'sticky', top: headerCellBase.padding ? 34 : 34, zIndex: 30, background: '#f1f5f9', borderLeft: '2px solid rgba(14,165,233,0.35)' }}>
                      {fmtDate(d)}
                    </th>
                  ))
                : <th style={{ ...headerCellBase, width: DATE_COL_W, position: 'sticky', top: 34, zIndex: 30 }} />
              }
            </tr>
          </thead>

          <tbody>
            {filteredLeads.length === 0 ? (
              <tr>
                <td colSpan={6 + Math.max(dates.length, 1)} style={{ ...cellBase, textAlign: 'center', padding: '32px 16px', color: '#94a3b8', fontStyle: 'italic' }}>
                  No leads match the current filter.
                </td>
              </tr>
            ) : (
              filteredLeads.map((lead, ri) => {
                const leadKey            = identityFor(lead)
                const rowBg              = ri % 2 === 0 ? '#ffffff' : '#f8fafc'
                const { email, phone }   = getContactInfo(lead)

                const editIn = { width: '100%', fontSize: 11, background: '#fff', border: '1px solid #94a3b8', borderRadius: 4, padding: '3px 5px', color: '#1e293b', outline: 'none' }
                const draft  = draftLeads[leadKey] || {}

                return (
                  <tr key={leadKey} className="edit-row" style={{ background: editMode ? (ri % 2 === 0 ? '#fffbeb' : '#fef9c3') : rowBg }}>

                    {/* Name */}
                    <td style={{ ...cellBase, width: COL_NAME, minWidth: COL_NAME, maxWidth: COL_NAME, position: 'sticky', left: 0, zIndex: 2, background: editMode ? (ri % 2 === 0 ? '#fffbeb' : '#fef9c3') : rowBg, fontWeight: 600, padding: editMode ? 4 : undefined }}>
                      {editMode
                        ? <input value={draft.contact ?? ''} onChange={e => setLeadDraft(leadKey, 'contact', e.target.value)} style={editIn} placeholder="Contact name" />
                        : (lead.contact || <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>—</span>)
                      }
                    </td>

                    {/* Company */}
                    <td style={{ ...cellBase, width: COL_COMPANY, minWidth: COL_COMPANY, maxWidth: COL_COMPANY, position: 'sticky', left: COL_NAME, zIndex: 2, background: editMode ? (ri % 2 === 0 ? '#fffbeb' : '#fef9c3') : rowBg, padding: editMode ? 4 : undefined }}>
                      {editMode
                        ? <input value={draft.company ?? ''} onChange={e => setLeadDraft(leadKey, 'company', e.target.value)} style={editIn} placeholder="Company" />
                        : (lead.company || <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>—</span>)
                      }
                    </td>

                    {/* Email */}
                    <td style={{ ...cellBase, width: COL_EMAIL, minWidth: COL_EMAIL, maxWidth: COL_EMAIL, position: 'sticky', left: COL_NAME + COL_COMPANY, zIndex: 2, background: editMode ? (ri % 2 === 0 ? '#fffbeb' : '#fef9c3') : rowBg, padding: editMode ? 4 : undefined }}>
                      {editMode
                        ? <input type="email" value={draft.email ?? ''} onChange={e => setLeadDraft(leadKey, 'email', e.target.value)} style={editIn} placeholder="email@company.com" />
                        : (email ? <a href={`mailto:${email}`} style={{ color: '#0ea5e9', textDecoration: 'underline', fontSize: 11 }}>{email}</a> : <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>—</span>)
                      }
                    </td>

                    {/* Phone */}
                    <td style={{ ...cellBase, width: COL_PHONE, minWidth: COL_PHONE, maxWidth: COL_PHONE, position: 'sticky', left: COL_NAME + COL_COMPANY + COL_EMAIL, zIndex: 2, background: editMode ? (ri % 2 === 0 ? '#fffbeb' : '#fef9c3') : rowBg, padding: editMode ? 4 : undefined }}>
                      {editMode
                        ? <input type="tel" value={draft.phone ?? ''} onChange={e => setLeadDraft(leadKey, 'phone', e.target.value)} style={editIn} placeholder="+91 98765 43210" />
                        : (phone || <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>—</span>)
                      }
                    </td>

                    {/* Stage */}
                    {editMode
                      ? <td style={{ ...cellBase, width: COL_STAGE, minWidth: COL_STAGE, maxWidth: COL_STAGE, position: 'sticky', left: COL_NAME + COL_COMPANY + COL_EMAIL + COL_PHONE, zIndex: 2, background: ri % 2 === 0 ? '#fffbeb' : '#fef9c3', padding: 4 }}>
                          <select value={draft.stage ?? ''} onChange={e => setLeadDraft(leadKey, 'stage', e.target.value)}
                            style={{ ...editIn }}>
                            <option value="">— No Stage —</option>
                            {STAGES.map(st => <option key={st.name} value={st.name}>{st.short}</option>)}
                          </select>
                        </td>
                      : <StageCell stage={lead.stage} leadKey={leadKey} lead={lead} onUpdate={applyLeadUpdate} />
                    }

                    {/* Follow Up Date */}
                    <td style={{ ...cellBase, width: COL_FOLLOWUP, minWidth: COL_FOLLOWUP, maxWidth: COL_FOLLOWUP, position: 'sticky', left: COL_NAME + COL_COMPANY + COL_EMAIL + COL_PHONE + COL_STAGE, zIndex: 2, background: editMode ? (ri % 2 === 0 ? '#fffbeb' : '#fef9c3') : rowBg, borderRight: '2px solid rgba(14,165,233,0.35)', fontWeight: lead.followUpDate ? 600 : 400, padding: editMode ? 4 : undefined }}>
                      {editMode
                        ? <input type="date" value={draft.followUpDate ?? ''} onChange={e => setLeadDraft(leadKey, 'followUpDate', e.target.value)} style={{ ...editIn, colorScheme: 'light' }} />
                        : (lead.followUpDate
                            ? (() => { const d = new Date(lead.followUpDate + 'T00:00:00'); return `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}` })()
                            : <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>—</span>)
                      }
                    </td>

                    {/* Date cells */}
                    {dates.length > 0
                      ? dates.map(d => {
                          const cellKey = `${leadKey}::${d}`
                          return editMode
                            ? <td key={d} style={{ ...cellBase, width: DATE_COL_W, minWidth: DATE_COL_W, maxWidth: DATE_COL_W, padding: 4, background: '#fffbeb' }}>
                                <textarea
                                  value={draftCells[cellKey] ?? ''}
                                  onChange={e => setCellDraft(cellKey, e.target.value)}
                                  rows={2}
                                  placeholder="Type update or clear to remove…"
                                  style={{ ...editIn, resize: 'vertical', lineHeight: '1.4', padding: '4px 5px' }}
                                />
                              </td>
                            : <DateCell key={d} value={cellMap.get(cellKey) || ''} lead={lead} date={d} upsertStatusUpdate={upsertStatusUpdate} />
                        })
                      : <td style={{ ...cellBase, width: DATE_COL_W }} />
                    }
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <AddUpdateModal
          leads={leads}
          upsertStatusUpdate={upsertStatusUpdate}
          onClose={() => setShowAdd(false)}
        />
      )}
    </div>
  )
}

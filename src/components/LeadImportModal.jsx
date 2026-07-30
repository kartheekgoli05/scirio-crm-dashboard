import React, { useState, useRef } from 'react'

// ── Lead field definitions ────────────────────────────────────────────────────
export const LEAD_FIELDS = [
  { key: 'company',          label: 'Company Name',          required: true  },
  { key: 'contact',          label: 'Contact Name',          required: false },
  { key: 'email',            label: 'Email',                 required: false },
  { key: 'phone',            label: 'Phone',                 required: false },
  { key: 'industry',         label: 'Industry',              required: false },
  { key: 'source',           label: 'Source',                required: false },
  { key: 'size',             label: 'Company Size',          required: false },
  { key: 'status',           label: 'Stage / Status',        required: false },
  { key: 'pipelineValue',    label: 'Pipeline Value (₹)',    required: false },
  { key: 'dealStatus',       label: 'Deal Status',           required: false },
  { key: 'assignedTo',       label: 'Assigned To',           required: false },
  { key: 'dateAdded',        label: 'Date Added',            required: false },
  { key: 'followUpDate',     label: 'Follow-up Date',        required: false },
  { key: 'emailSent',        label: 'Email Sent',            required: false },
  { key: 'linkedinInvite',   label: 'LinkedIn Invite Sent',  required: false },
  { key: 'emailReplied',     label: 'Email Replied',         required: false },
  { key: 'linkedinAccepted', label: 'LinkedIn Accepted',     required: false },
  { key: 'discoveryCall',    label: 'Discovery Call',        required: false },
  { key: 'qualifiedOpp',     label: 'Qualified Opportunity', required: false },
  { key: 'proposalSent',     label: 'Proposal Sent',         required: false },
  { key: 'notes',            label: 'Notes',                 required: false },
]

// ── Auto-detect column names ──────────────────────────────────────────────────
const AUTO_MAP = {
  'company': 'company', 'company name': 'company', 'account': 'company', 'organization': 'company',
  'contact': 'contact', 'contact name': 'contact', 'name': 'contact', 'full name': 'contact',
  'email': 'email', 'email id': 'email', 'e-mail': 'email', 'email address': 'email', 'primary email': 'email', 'work email': 'email',
  'phone': 'phone', 'mobile': 'phone', 'phone number': 'phone', 'mobile number': 'phone', 'cell': 'phone', 'telephone': 'phone', 'whatsapp': 'phone',
  'industry': 'industry', 'sector': 'industry', 'vertical': 'industry',
  'source': 'source', 'lead source': 'source',
  'size': 'size', 'company size': 'size', 'employees': 'size',
  'stage': 'status', 'status': 'status', 'lead status': 'status', 'pipeline stage': 'status',
  'pipeline value': 'pipelineValue', 'deal value': 'pipelineValue', 'value': 'pipelineValue', 'pipeline': 'pipelineValue',
  'deal status': 'dealStatus',
  'assigned to': 'assignedTo', 'assigned rep': 'assignedTo', 'owner': 'assignedTo', 'rep': 'assignedTo',
  'date added': 'dateAdded', 'created date': 'dateAdded', 'date': 'dateAdded', 'added on': 'dateAdded',
  'follow-up date': 'followUpDate', 'follow up date': 'followUpDate', 'next follow up': 'followUpDate', 'follow up': 'followUpDate',
  'email sent': 'emailSent',
  'linkedin invite sent': 'linkedinInvite', 'linkedin invite': 'linkedinInvite', 'li invite': 'linkedinInvite',
  'email replied': 'emailReplied', 'reply': 'emailReplied', 'replied': 'emailReplied',
  'linkedin accepted': 'linkedinAccepted', 'li accepted': 'linkedinAccepted',
  'discovery call': 'discoveryCall', 'discovery': 'discoveryCall', 'call done': 'discoveryCall',
  'qualified opportunity': 'qualifiedOpp', 'qualified': 'qualifiedOpp', 'qual opp': 'qualifiedOpp',
  'proposal sent': 'proposalSent', 'proposal': 'proposalSent',
  'notes': 'notes', 'note': 'notes', 'description': 'notes', 'remarks': 'notes',
}

// ── Valid stage names (from LeadTable) ────────────────────────────────────────
const VALID_STAGES = [
  'Cold Email Outreach to be sent',
  'Intro Email to be sent','Follow up needed','Ready to call','Meeting Scheduled',
  'Post Call Brief','Follow up post call brief',
  'Proposal Prep','Proposal Sent / Discussion','Negotiation','Closed Won','Closed Lost',
  'On Hold','Dead Lead',
]
const VALID_DEAL_STATUSES = ['Active','Won','Lost','Stalled']

// ── Normalizers ───────────────────────────────────────────────────────────────
const parseBool  = v => ['true','1','yes','y','✓','done','x'].includes(String(v).toLowerCase().trim())
const parseNum   = v => {
  if (!v) return 0
  // strip currency symbols, commas, L/Lakhs suffix
  const cleaned = String(v).replace(/[₹,\s]/g, '').replace(/L$/i, '')
  const n = parseFloat(cleaned)
  // if original had 'L' suffix, multiply by 100000
  if (/L$/i.test(String(v).trim())) return isNaN(n) ? 0 : n * 100000
  return isNaN(n) ? 0 : n
}
const parseDate  = v => {
  if (!v) return null
  const s = String(v).trim()
  try {
    // Already ISO (yyyy-mm-dd) — unambiguous, trust it directly
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
      const d = new Date(s)
      return isNaN(d) ? null : s.slice(0, 10)
    }
    // dd/mm/yyyy or dd-mm-yyyy — Zoho / Indian exports are day-first, not JS's default month-first
    const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
    if (dmy) {
      const [, dd, mm, yyyy] = dmy
      const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd))
      return isNaN(d) ? null : d.toISOString().slice(0, 10)
    }
    // Fallback for text dates like "Jan 15, 2024"
    const d = new Date(s)
    return isNaN(d) ? null : d.toISOString().slice(0, 10)
  } catch { return null }
}
const normalizeStage = v => {
  if (!v) return 'Intro Email to be sent'
  const lower = v.toLowerCase().trim()
  const match = VALID_STAGES.find(s => s.toLowerCase().includes(lower) || lower.includes(s.toLowerCase().split(' ')[0]))
  if (match) return match
  console.warn(`[LeadImport] Invalid stage "${v}" — defaulting to Stage 01`)
  return 'Cold Email Outreach to be sent'
}
const normalizeDealStatus = v => {
  if (!v) return 'Active'
  const cap = String(v).trim()
  const match = VALID_DEAL_STATUSES.find(s => s.toLowerCase() === cap.toLowerCase())
  return match || 'Active'
}

// ── CSV parser ────────────────────────────────────────────────────────────────
function parseCSV(text) {
  const split = (line) => {
    const vals = []; let cur = '', inQ = false
    for (const c of line) {
      if (c === '"') inQ = !inQ
      else if (c === ',' && !inQ) { vals.push(cur.replace(/^"|"$/g, '').trim()); cur = '' }
      else cur += c
    }
    vals.push(cur.replace(/^"|"$/g, '').trim())
    return vals
  }
  const lines = text.trim().split(/\r?\n/).filter(Boolean)
  if (lines.length < 2) return { headers: [], rows: [] }
  const headers = split(lines[0])
  const rows = lines.slice(1).map(l => {
    const v = split(l)
    const o = {}
    headers.forEach((h, i) => { o[h] = v[i] || '' })
    return o
  }).filter(r => Object.values(r).some(Boolean))
  return { headers, rows }
}

// ── Build normalized lead from mapped CSV row ─────────────────────────────────
function buildLead(row, mapping) {
  const get = (key) => {
    const col = mapping[key]
    return col ? (row[col] || '') : ''
  }
  const company = get('company').trim()
  if (!company) return null  // skip empty company rows

  return {
    company,
    contact:          get('contact'),
    email:            get('email'),
    phone:            get('phone'),
    industry:         get('industry'),
    source:           get('source'),
    size:             get('size'),
    stage:            normalizeStage(get('status')),
    pipelineValue:    parseNum(get('pipelineValue')),
    dealStatus:       normalizeDealStatus(get('dealStatus')),
    assignedTo:       get('assignedTo'),
    dateAdded:        parseDate(get('dateAdded')) || new Date().toISOString().slice(0, 10),
    followUpDate:     parseDate(get('followUpDate')),
    emailSent:        parseBool(get('emailSent')),
    linkedinInvite:   parseBool(get('linkedinInvite')),
    emailReplied:     parseBool(get('emailReplied')),
    linkedinAccepted: parseBool(get('linkedinAccepted')),
    discoveryCall:    parseBool(get('discoveryCall')),
    qualifiedOpp:     parseBool(get('qualifiedOpp')),
    proposalSent:     parseBool(get('proposalSent')),
    notes:            get('notes'),
    _source:          'csv',
  }
}

// ── Modal ─────────────────────────────────────────────────────────────────────
export default function LeadImportModal({ onImport, onClose }) {
  const [step,     setStep]     = useState(1)
  const [parsed,   setParsed]   = useState(null)
  const [mapping,  setMapping]  = useState({})
  const [replace,  setReplace]  = useState(false)
  const [dragging, setDragging] = useState(false)
  const [fileName, setFileName] = useState('')
  const fileRef = useRef()

  const handleFile = (file) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = (e) => {
      const result = parseCSV(e.target.result)
      if (!result.headers.length) { alert('Could not parse file — make sure it is a valid CSV with a header row.'); return }
      const auto = {}
      result.headers.forEach(h => {
        const field = AUTO_MAP[h.toLowerCase().trim()]
        if (field) auto[field] = h
      })
      setParsed(result)
      setMapping(auto)
      setFileName(file.name)
      setStep(2)
    }
    reader.readAsText(file)
  }

  const builtLeads = () => parsed
    ? parsed.rows.map(r => buildLead(r, mapping)).filter(Boolean)
    : []

  const preview  = step === 3 ? builtLeads().slice(0, 5) : []
  const total    = step === 3 ? builtLeads().length : 0
  const mapped   = LEAD_FIELDS.filter(f => mapping[f.key]).length

  const selStyle = {
    background: 'rgba(6,11,20,0.8)', border: '1px solid rgba(255,255,255,0.1)',
    color: '#cbd5e1', borderRadius: 10, outline: 'none', fontSize: 12,
    padding: '6px 10px', width: '100%',
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}>
      <div onClick={e => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl overflow-hidden"
        style={{ background: 'rgba(6,11,20,0.99)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 24px 64px rgba(0,0,0,0.8)' }}>

        {/* Header */}
        <div className="px-6 py-4 flex items-center justify-between flex-shrink-0"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.07)', background: 'linear-gradient(90deg,rgba(14,165,233,0.08),transparent)' }}>
          <div>
            <h3 className="text-base font-bold text-white">Import Leads from CSV</h3>
            <div className="flex items-center gap-2 mt-1">
              {['Upload File', 'Map Columns', 'Preview & Import'].map((s, i) => (
                <React.Fragment key={s}>
                  <span className={`text-[10px] font-bold ${step === i+1 ? 'text-sky-400' : step > i+1 ? 'text-emerald-400' : 'text-slate-600'}`}>
                    {step > i+1 ? '✓ ' : `${i+1}. `}{s}
                  </span>
                  {i < 2 && <span className="text-slate-700 text-[10px]">›</span>}
                </React.Fragment>
              ))}
            </div>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-white text-xl">✕</button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto scrollbar-thin p-6">

          {/* Step 1 — Upload */}
          {step === 1 && (
            <div className="space-y-4">
              <div
                onDragOver={e => { e.preventDefault(); setDragging(true) }}
                onDragLeave={() => setDragging(false)}
                onDrop={e => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files[0]) }}
                onClick={() => fileRef.current?.click()}
                className="rounded-2xl flex flex-col items-center gap-4 p-12 cursor-pointer transition-all"
                style={{
                  border: `2px dashed ${dragging ? 'rgba(14,165,233,0.6)' : 'rgba(255,255,255,0.12)'}`,
                  background: dragging ? 'rgba(14,165,233,0.06)' : 'rgba(15,23,42,0.4)',
                }}>
                <span className="text-4xl">📊</span>
                <div className="text-center">
                  <p className="text-white font-semibold">Drop your leads CSV / spreadsheet here</p>
                  <p className="text-xs text-slate-500 mt-1">Export from Excel, Google Sheets, HubSpot, Apollo, Lemlist, or any CRM</p>
                </div>
                <input ref={fileRef} type="file" accept=".csv,.txt" className="hidden"
                  onChange={e => handleFile(e.target.files[0])} />
              </div>

              <div className="rounded-xl p-4" style={{ background: 'rgba(14,165,233,0.05)', border: '1px solid rgba(14,165,233,0.12)' }}>
                <p className="text-xs font-bold text-sky-400 uppercase tracking-wider mb-2">Expected columns (any order, any name)</p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Company · Contact · Email · Industry · Source · Company Size · Stage · Pipeline Value ·
                  Deal Status · Assigned To · Date Added · Follow-up Date ·
                  Email Sent · LinkedIn Invite · Email Replied · LinkedIn Accepted ·
                  Discovery Call · Qualified Opp · Proposal Sent · Notes
                </p>
                <p className="text-[10px] text-slate-600 mt-2">
                  Only <strong className="text-slate-400">Company Name</strong> is required. All other columns are optional and can be mapped in the next step.
                </p>
              </div>
            </div>
          )}

          {/* Step 2 — Map columns */}
          {step === 2 && parsed && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-300">
                  Found <span className="text-sky-400 font-bold">{parsed.rows.length} rows</span> · {' '}
                  <span className="text-sky-400 font-bold">{parsed.headers.length} columns</span>
                </p>
                <span className="text-xs font-semibold" style={{ color: mapped >= 3 ? '#10b981' : '#f59e0b' }}>
                  {mapped} / {LEAD_FIELDS.length} mapped
                </span>
              </div>

              <div className="rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.07)' }}>
                <div className="grid grid-cols-2 px-4 py-2.5 text-[10px] font-bold uppercase tracking-widest text-slate-500"
                  style={{ background: 'rgba(15,23,42,0.8)', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                  <span>Lead Field</span><span>Your CSV Column</span>
                </div>
                <div className="max-h-72 overflow-y-auto scrollbar-thin">
                  {LEAD_FIELDS.map(f => (
                    <div key={f.key} className="grid grid-cols-2 gap-4 items-center px-4 py-2.5"
                      style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', background: mapping[f.key] ? 'rgba(16,185,129,0.04)' : 'transparent' }}>
                      <div className="flex items-center gap-2">
                        {mapping[f.key]
                          ? <span className="text-emerald-400 text-xs font-bold">✓</span>
                          : <span className="text-slate-600 text-xs">○</span>}
                        <span className="text-sm text-slate-300 font-medium">
                          {f.label}{f.required && <span className="text-red-400 text-[10px] ml-0.5">*</span>}
                        </span>
                      </div>
                      <select value={mapping[f.key] || ''}
                        onChange={e => setMapping(m => ({ ...m, [f.key]: e.target.value || undefined }))}
                        style={selStyle}>
                        <option value="">— Skip —</option>
                        {parsed.headers.map(h => <option key={h} value={h}>{h}</option>)}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Sample rows */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-2">First rows from your file:</p>
                <div className="overflow-x-auto scrollbar-thin rounded-xl" style={{ border: '1px solid rgba(255,255,255,0.07)' }}>
                  <table className="text-xs whitespace-nowrap w-full">
                    <thead>
                      <tr style={{ background: 'rgba(15,23,42,0.7)', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                        {parsed.headers.map(h => (
                          <th key={h} className="px-3 py-2 text-left font-bold uppercase text-slate-500" style={{ maxWidth: 120 }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {parsed.rows.slice(0, 3).map((row, i) => (
                        <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                          {parsed.headers.map(h => (
                            <td key={h} className="px-3 py-2 text-slate-400 truncate" style={{ maxWidth: 120 }}>{row[h] || '—'}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Step 3 — Preview */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 rounded-xl p-4"
                style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)' }}>
                <span className="text-2xl">✅</span>
                <div>
                  <p className="text-sm font-bold text-emerald-400">Ready to import {total} leads</p>
                  <p className="text-xs text-slate-400">They will appear in the Lead Pipeline instantly — including Kanban and Cadence views</p>
                </div>
              </div>

              <div className="overflow-x-auto scrollbar-thin rounded-xl" style={{ border: '1px solid rgba(255,255,255,0.07)' }}>
                <table className="text-xs whitespace-nowrap w-full">
                  <thead>
                    <tr style={{ background: 'rgba(15,23,42,0.7)', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                      {['Company','Contact','Industry','Source','Stage','Pipeline Value','Deal Status','Assigned To'].map(h => (
                        <th key={h} className="px-3 py-2.5 text-left font-bold uppercase text-slate-500">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.map((l, i) => (
                      <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                        <td className="px-3 py-2.5 font-semibold text-white">{l.company}</td>
                        <td className="px-3 py-2.5 text-slate-300">{l.contact || '—'}</td>
                        <td className="px-3 py-2.5 text-slate-400">{l.industry || '—'}</td>
                        <td className="px-3 py-2.5 text-slate-400">{l.source || '—'}</td>
                        <td className="px-3 py-2.5 text-slate-400 text-[10px]">{l.stage}</td>
                        <td className="px-3 py-2.5 font-semibold" style={{ color: '#38bdf8' }}>
                          {l.pipelineValue ? `₹${(l.pipelineValue / 100000).toFixed(1)}L` : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-slate-400">{l.dealStatus}</td>
                        <td className="px-3 py-2.5 text-slate-400">{l.assignedTo || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {total > 5 && <p className="text-xs text-slate-500 text-center">…and {total - 5} more leads</p>}

              <div className="flex items-center gap-3 rounded-xl px-4 py-3"
                style={{ background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.15)' }}>
                <input type="checkbox" id="replaceLeads" checked={replace}
                  onChange={e => setReplace(e.target.checked)} className="w-4 h-4 accent-amber-400" />
                <label htmlFor="replaceLeads" className="text-xs text-amber-200 cursor-pointer">
                  <strong>Replace all previously imported CSV leads</strong> — untick to append to existing CSV imports
                  {' '}<span className="text-slate-500">(only removes leads from tracked CSV imports — manually-added and Google Sheet leads are never affected)</span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 flex items-center gap-3 flex-shrink-0"
          style={{ borderTop: '1px solid rgba(255,255,255,0.07)', background: 'rgba(6,11,20,0.5)' }}>
          {step > 1 && (
            <button onClick={() => setStep(s => s - 1)}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-400 flex-shrink-0"
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
              ← Back
            </button>
          )}
          <button onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-400"
            style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}>
            Cancel
          </button>
          <div className="flex-1" />
          {step === 1 && (
            <button onClick={() => fileRef.current?.click()}
              className="px-6 py-2.5 rounded-xl text-sm font-bold"
              style={{ background: 'linear-gradient(135deg,rgba(14,165,233,0.3),rgba(16,185,129,0.2))', border: '1px solid rgba(14,165,233,0.4)', color: '#38bdf8' }}>
              Browse File
            </button>
          )}
          {step === 2 && (
            <button onClick={() => setStep(3)} disabled={!mapping.company}
              className="px-6 py-2.5 rounded-xl text-sm font-bold transition-all"
              style={{
                background: mapping.company ? 'linear-gradient(135deg,rgba(14,165,233,0.3),rgba(16,185,129,0.2))' : 'rgba(255,255,255,0.04)',
                border: `1px solid ${mapping.company ? 'rgba(14,165,233,0.4)' : 'rgba(255,255,255,0.06)'}`,
                color: mapping.company ? '#38bdf8' : '#475569',
                cursor: mapping.company ? 'pointer' : 'not-allowed',
              }}>
              Preview → {mapping.company && `(${builtLeads().length} leads)`}
            </button>
          )}
          {step === 3 && (
            <button onClick={() => { onImport(builtLeads(), replace, fileName); onClose() }}
              className="px-6 py-2.5 rounded-xl text-sm font-bold"
              style={{ background: 'linear-gradient(135deg,rgba(16,185,129,0.3),rgba(14,165,233,0.2))', border: '1px solid rgba(16,185,129,0.4)', color: '#10b981' }}>
              ✓ Import {total} Leads
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

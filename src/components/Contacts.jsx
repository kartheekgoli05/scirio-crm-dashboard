import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react'
import { useCrmContext } from '../context/CrmContext'
import * as XLSX from 'xlsx'

const CONTACT_FIELDS = [
  { key: 'firstName', label: 'First Name',   required: true,  placeholder: 'Anita',                    group: 'core'     },
  { key: 'lastName',  label: 'Last Name',    required: false, placeholder: 'Reddy',                     group: 'core'     },
  { key: 'role',      label: 'Role / Title', required: false, placeholder: 'VP of Sales',               group: 'core'     },
  { key: 'company',   label: 'Company',      required: false, placeholder: "Divi's Laboratories",       group: 'core'     },
  { key: 'phone1',    label: 'Phone 1',      required: false, placeholder: '+91 98765 43210',           group: 'phone'    },
  { key: 'phone2',    label: 'Phone 2',      required: false, placeholder: '+91 91234 56789',           group: 'phone'    },
  { key: 'phone3',    label: 'Phone 3',      required: false, placeholder: '+91 90000 00000',           group: 'phone'    },
  { key: 'email',     label: 'Email ID 1',   required: false, placeholder: 'anita@company.com',         group: 'digital'  },
  { key: 'email2',    label: 'Email ID 2',   required: false, placeholder: 'anita.personal@gmail.com',  group: 'digital'  },
  { key: 'linkedin',  label: 'LinkedIn',     required: false, placeholder: 'linkedin.com/in/...',       group: 'digital'  },
  { key: 'website',   label: 'Website',      required: false, placeholder: 'https://company.com',       group: 'digital'  },
  { key: 'industry',  label: 'Industry',     required: false, placeholder: 'Pharma',                    group: 'location' },
  { key: 'country',   label: 'Country',      required: false, placeholder: 'India',                     group: 'location' },
  { key: 'state',     label: 'State / City', required: false, placeholder: 'Telangana',                 group: 'location' },
  { key: 'notes',     label: 'Notes',        required: false, placeholder: 'Any additional info',       group: 'other'    },
]

// Auto-detect CSV column → contact field mapping
const AUTO_MAP = {
  // First name
  'first name': 'firstName', 'firstname': 'firstName', 'first': 'firstName', 'given name': 'firstName',
  'name': 'firstName', 'full name': 'firstName', 'fullname': 'firstName',
  'contact name': 'firstName', 'contact': 'firstName',
  // Last name
  'last name': 'lastName', 'lastname': 'lastName', 'last': 'lastName', 'surname': 'lastName', 'family name': 'lastName',
  // Role
  'role': 'role', 'title': 'role', 'job title': 'role', 'position': 'role', 'designation': 'role', 'department': 'role',
  // Company
  'company': 'company', 'organization': 'company', 'organisation': 'company', 'company name': 'company', 'account': 'company', 'employer': 'company',
  // Phone 1
  'phone': 'phone1', 'mobile': 'phone1', 'phone number': 'phone1', 'mobile number': 'phone1',
  'phone 1': 'phone1', 'mobile 1': 'phone1', 'phone1': 'phone1',
  'cell': 'phone1', 'cell phone': 'phone1', 'telephone': 'phone1',
  'whatsapp': 'phone1', 'whatsapp number': 'phone1',
  // Phone 2
  'phone 2': 'phone2', 'mobile 2': 'phone2', 'alternate phone': 'phone2', 'phone2': 'phone2',
  'work phone': 'phone2', 'office phone': 'phone2', 'alternate mobile': 'phone2',
  // Phone 3
  'phone 3': 'phone3', 'mobile 3': 'phone3', 'phone3': 'phone3',
  // Email
  'email': 'email', 'email id': 'email', 'e-mail': 'email', 'email address': 'email',
  'email 1': 'email', 'primary email': 'email', 'work email': 'email', 'business email': 'email',
  // Email 2
  'email 2': 'email2', 'email id 2': 'email2', 'alternate email': 'email2',
  'secondary email': 'email2', 'personal email': 'email2',
  // LinkedIn
  'linkedin': 'linkedin', 'linkedin url': 'linkedin', 'linkedin profile': 'linkedin', 'linkedin id': 'linkedin',
  // Website
  'website': 'website', 'url': 'website', 'web': 'website', 'site': 'website', 'company website': 'website',
  // Country
  'country': 'country',
  // State / City
  'state': 'state', 'province': 'state', 'region': 'state', 'city': 'state', 'location': 'state', 'city/state': 'state',
  // Industry
  'industry': 'industry', 'sector': 'industry', 'vertical': 'industry', 'domain': 'industry',
  // Notes
  'notes': 'notes', 'note': 'notes', 'remarks': 'notes', 'comments': 'notes', 'description': 'notes', 'additional info': 'notes',
}

const EMPTY_CONTACT = {
  firstName: '', lastName: '', fullName: '', role: '', company: '', phone1: '', phone2: '', phone3: '',
  email: '', email2: '', linkedin: '', website: '', industry: '', country: '', state: '',
  notes: '', updates: [],
}

// ── Helpers ───────────────────────────────────────────────────────────────────
const makeId = () => Math.random().toString(36).slice(2) + Date.now().toString(36)
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
const today  = () => { const d = new Date(); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}` }
const fmtDate = (d) => { try { const dt = new Date(d); return `${dt.getDate()} ${MONTHS[dt.getMonth()]} ${dt.getFullYear()}` } catch { return String(d) } }

function parseCSV(text) {
  // Strip BOM (U+FEFF) that Excel adds to UTF-8 CSV exports
  text = text.replace(/^﻿/, '')

  // RFC 4180-compliant parser: handles quoted fields, escaped "" quotes, CRLF
  function splitLine(line) {
    const vals = []; let cur = '', inQ = false, i = 0
    while (i < line.length) {
      const c = line[i]
      if (inQ) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i += 2; continue } // escaped ""
        if (c === '"') { inQ = false; i++; continue }                           // closing quote
        if (c === '\r') { i++; continue }                                       // skip stray CR
        cur += c
      } else {
        if (c === '"') { inQ = true; i++; continue }
        if (c === ',') { vals.push(cur.trim()); cur = ''; i++; continue }
        if (c === '\r') { i++; continue }
        cur += c
      }
      i++
    }
    vals.push(cur.trim())
    return vals
  }

  const lines = text.split(/\r?\n/).filter(l => l.trim())
  if (lines.length < 2) return { headers: [], rows: [] }
  // Normalize header names: trim whitespace so row keys always match mapping keys
  const headers = splitLine(lines[0]).map(h => h.trim())
  const rows = lines.slice(1)
    .map(l => { const v = splitLine(l); const o = {}; headers.forEach((h, i) => { o[h] = (v[i] || '').trim() }); return o })
    .filter(r => Object.values(r).some(Boolean))
  return { headers, rows }
}

function parseExcel(arrayBuffer) {
  const wb = XLSX.read(new Uint8Array(arrayBuffer), { type: 'array' })
  const ws = wb.Sheets[wb.SheetNames[0]]
  const data = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' })
  if (data.length < 2) return { headers: [], rows: [] }
  const headers = data[0].map(h => String(h).trim()).filter(Boolean)
  const rows = data.slice(1)
    .map(r => { const o = {}; headers.forEach((h, i) => { o[h] = String(r[i] ?? '').trim() }); return o })
    .filter(r => Object.values(r).some(Boolean))
  return { headers, rows }
}


// ── Shared styles ─────────────────────────────────────────────────────────────
const glass = {
  background: 'linear-gradient(135deg,rgba(15,23,42,0.85) 0%,rgba(30,41,59,0.65) 100%)',
  backdropFilter: 'blur(20px)', border: '1px solid rgba(255,255,255,0.07)',
  boxShadow: '0 4px 24px rgba(0,0,0,0.35)',
}
const inputStyle = {
  background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(255,255,255,0.1)',
  color: '#e2e8f0', borderRadius: 10, outline: 'none', fontSize: 13,
  width: '100%', padding: '8px 12px',
}
const GrpLabel = ({ children }) => (
  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-2 mt-1">{children}</p>
)
const Field = ({ label, children, required }) => (
  <div>
    <label className="text-[10px] text-slate-600 mb-1 block">
      {label}{required && <span className="text-red-400 ml-0.5">*</span>}
    </label>
    {children}
  </div>
)

// ── Contact Drawer (view / edit / add) ────────────────────────────────────────
function ContactDrawer({ contact, mode, onSave, onDelete, onClose }) {
  const isAdd   = mode === 'add'
  const isEdit  = mode === 'edit' || isAdd
  const [form,  setForm]    = useState(contact || EMPTY_CONTACT)
  const [newUpd, setNewUpd] = useState('')
  const [tab,   setTab]     = useState('info') // 'info' | 'updates' | 'notes'

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const addUpdate = () => {
    if (!newUpd.trim()) return
    const entry = { id: makeId(), date: today(), text: newUpd.trim() }
    setForm(f => ({ ...f, updates: [entry, ...(f.updates || [])] }))
    setNewUpd('')
  }

  const removeUpdate = (id) =>
    setForm(f => ({ ...f, updates: (f.updates || []).filter(u => u.id !== id) }))

  const handleSave = () => {
    if (!form.firstName.trim()) { alert('First Name is required.'); return }
    const fullName = [form.firstName, form.lastName].filter(Boolean).join(' ')
    onSave({ ...form, fullName })
  }

  const displayName = [form.firstName, form.lastName].filter(Boolean).join(' ') || form.fullName || ''
  const initials = displayName ? displayName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() : '?'

  const TabBtn = ({ k, label }) => (
    <button onClick={() => setTab(k)}
      className="px-3 py-1.5 text-xs font-semibold rounded-lg transition-all"
      style={{
        background: tab === k ? 'rgba(14,165,233,0.2)' : 'transparent',
        color: tab === k ? '#38bdf8' : '#64748b',
        border: `1px solid ${tab === k ? 'rgba(14,165,233,0.35)' : 'transparent'}`,
      }}>{label}</button>
  )

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="fixed top-0 right-0 bottom-0 z-50 w-full max-w-md flex flex-col overflow-hidden"
        style={{ background: 'linear-gradient(180deg,rgba(6,11,20,0.99) 0%,rgba(15,23,42,0.99) 100%)', borderLeft: '1px solid rgba(255,255,255,0.08)', boxShadow: '-16px 0 48px rgba(0,0,0,0.6)' }}>

        <div className="h-px flex-shrink-0" style={{ background: 'linear-gradient(90deg,transparent,#0ea5e9,#10b981,transparent)' }} />

        {/* Header */}
        <div className="px-5 py-4 flex-shrink-0" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm flex-shrink-0"
              style={{ background: 'linear-gradient(135deg,rgba(14,165,233,0.25),rgba(16,185,129,0.15))', border: '1px solid rgba(14,165,233,0.35)', color: '#38bdf8' }}>
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-base font-bold text-white truncate">{displayName || 'New Contact'}</h2>
              <p className="text-xs text-slate-500 truncate">
                {[form.role, form.company].filter(Boolean).join(' · ') || 'No company'}
              </p>
            </div>
            <div className="flex items-center gap-1.5 flex-shrink-0">
              {!isAdd && (
                <button onClick={() => onDelete(contact.id)}
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:text-red-400 transition-colors"
                  style={{ background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.12)' }}
                  title="Delete contact">🗑</button>
              )}
              <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-white"
                style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)' }}>✕</button>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex gap-1 mt-3">
            <TabBtn k="info"    label="Contact Info" />
            <TabBtn k="updates" label={`Updates ${form.updates?.length ? `(${form.updates.length})` : ''}`} />
            <TabBtn k="notes"   label="Notes" />
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto scrollbar-thin px-5 py-5 space-y-5">

          {tab === 'info' && (
            <>
              <div>
                <GrpLabel>Core Details</GrpLabel>
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <Field label="First Name" required>
                      <input style={inputStyle} value={form.firstName || ''} placeholder="Anita"
                        onChange={e => set('firstName', e.target.value)} readOnly={!isEdit}
                        className={isEdit ? '' : 'cursor-default'} />
                    </Field>
                    <Field label="Last Name">
                      <input style={inputStyle} value={form.lastName || ''} placeholder="Reddy"
                        onChange={e => set('lastName', e.target.value)} readOnly={!isEdit}
                        className={isEdit ? '' : 'cursor-default'} />
                    </Field>
                  </div>
                  <Field label="Role / Title">
                    <input style={inputStyle} value={form.role || ''} placeholder="VP of Sales"
                      onChange={e => set('role', e.target.value)} readOnly={!isEdit}
                      className={isEdit ? '' : 'cursor-default'} />
                  </Field>
                  <Field label="Company">
                    <input style={inputStyle} value={form.company} placeholder="Divi's Laboratories"
                      onChange={e => set('company', e.target.value)} readOnly={!isEdit}
                      className={isEdit ? '' : 'cursor-default'} />
                  </Field>
                </div>
              </div>

              <div>
                <GrpLabel>Phone Numbers</GrpLabel>
                <div className="space-y-2.5">
                  {[['phone1','Phone 1 (Primary)'],['phone2','Phone 2'],['phone3','Phone 3']].map(([k, lbl]) => (
                    <Field key={k} label={lbl}>
                      <div className="flex items-center gap-2">
                        <span className="text-sm flex-shrink-0">📞</span>
                        <input style={inputStyle} value={form[k]} placeholder="+91 98765 43210"
                          onChange={e => set(k, e.target.value)} readOnly={!isEdit} />
                        {form[k] && (
                          <a href={`tel:${form[k]}`} className="text-sky-400 text-xs flex-shrink-0 hover:text-sky-300">Call</a>
                        )}
                      </div>
                    </Field>
                  ))}
                </div>
              </div>

              <div>
                <GrpLabel>Digital</GrpLabel>
                <div className="space-y-2.5">
                  <Field label="Email ID 1 (Work)">
                    <div className="flex items-center gap-2">
                      <span className="text-sm flex-shrink-0">📧</span>
                      <input style={inputStyle} value={form.email} placeholder="anita@company.com"
                        onChange={e => set('email', e.target.value)} readOnly={!isEdit} type={isEdit ? 'email' : 'text'} />
                      {form.email && (
                        <a href={`mailto:${form.email}`} className="text-sky-400 text-xs flex-shrink-0 hover:text-sky-300">Mail</a>
                      )}
                    </div>
                  </Field>
                  <Field label="Email ID 2 (Personal / Alt)">
                    <div className="flex items-center gap-2">
                      <span className="text-sm flex-shrink-0">📧</span>
                      <input style={inputStyle} value={form.email2 || ''} placeholder="anita.personal@gmail.com"
                        onChange={e => set('email2', e.target.value)} readOnly={!isEdit} type={isEdit ? 'email' : 'text'} />
                      {form.email2 && (
                        <a href={`mailto:${form.email2}`} className="text-sky-400 text-xs flex-shrink-0 hover:text-sky-300">Mail</a>
                      )}
                    </div>
                  </Field>
                  <Field label="LinkedIn">
                    <div className="flex items-center gap-2">
                      <span className="text-sm flex-shrink-0">💼</span>
                      <input style={inputStyle} value={form.linkedin} placeholder="linkedin.com/in/..."
                        onChange={e => set('linkedin', e.target.value)} readOnly={!isEdit} />
                      {form.linkedin && (
                        <a href={form.linkedin.startsWith('http') ? form.linkedin : `https://${form.linkedin}`}
                          target="_blank" rel="noopener noreferrer"
                          className="text-sky-400 text-xs flex-shrink-0 hover:text-sky-300">View</a>
                      )}
                    </div>
                  </Field>
                  <Field label="Website">
                    <div className="flex items-center gap-2">
                      <span className="text-sm flex-shrink-0">🌐</span>
                      <input style={inputStyle} value={form.website} placeholder="https://company.com"
                        onChange={e => set('website', e.target.value)} readOnly={!isEdit} />
                      {form.website && (
                        <a href={form.website.startsWith('http') ? form.website : `https://${form.website}`}
                          target="_blank" rel="noopener noreferrer"
                          className="text-sky-400 text-xs flex-shrink-0 hover:text-sky-300">Visit</a>
                      )}
                    </div>
                  </Field>
                </div>
              </div>

              <div>
                <GrpLabel>Location & Industry</GrpLabel>
                <div className="grid grid-cols-2 gap-2.5">
                  {[['industry','Industry','Pharma'],['country','Country','India'],['state','State','Telangana']].map(([k, lbl, ph]) => (
                    <Field key={k} label={lbl}>
                      <input style={inputStyle} value={form[k]} placeholder={ph}
                        onChange={e => set(k, e.target.value)} readOnly={!isEdit} />
                    </Field>
                  ))}
                </div>
              </div>

              {!isAdd && (
                <p className="text-[10px] text-slate-600 text-center">Added {form.dateAdded}</p>
              )}
            </>
          )}

          {tab === 'updates' && (
            <div className="space-y-4">
              {/* Add update */}
              <div className="rounded-xl p-3 space-y-2"
                style={{ background: 'rgba(14,165,233,0.06)', border: '1px solid rgba(14,165,233,0.15)' }}>
                <p className="text-[10px] font-bold text-sky-400 uppercase tracking-wider">Log an Update</p>
                <textarea
                  value={newUpd}
                  onChange={e => setNewUpd(e.target.value)}
                  placeholder="What happened? What's the next step? Any new information..."
                  rows={3}
                  className="w-full resize-none focus:outline-none placeholder-slate-600 text-sm leading-relaxed scrollbar-thin"
                  style={{ ...inputStyle, padding: '10px 12px', background: 'rgba(6,11,20,0.6)' }}
                  onKeyDown={e => { if (e.key === 'Enter' && e.ctrlKey) addUpdate() }}
                />
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-slate-600">Ctrl+Enter to save</span>
                  <button onClick={addUpdate} disabled={!newUpd.trim()}
                    className="text-xs font-semibold px-4 py-1.5 rounded-lg transition-all"
                    style={{
                      background: newUpd.trim() ? 'rgba(14,165,233,0.2)' : 'rgba(255,255,255,0.04)',
                      color: newUpd.trim() ? '#38bdf8' : '#475569',
                      border: `1px solid ${newUpd.trim() ? 'rgba(14,165,233,0.3)' : 'rgba(255,255,255,0.06)'}`,
                      cursor: newUpd.trim() ? 'pointer' : 'not-allowed',
                    }}>+ Log Update</button>
                </div>
              </div>

              {/* Timeline */}
              {(form.updates || []).length === 0 ? (
                <p className="text-xs text-slate-600 text-center py-6">No updates yet — log one above</p>
              ) : (
                <div className="space-y-3">
                  {(form.updates || []).map((u, i) => (
                    <div key={u.id} className="relative pl-4">
                      <div className="absolute left-0 top-1.5 w-2 h-2 rounded-full" style={{ background: '#0ea5e9', boxShadow: '0 0 6px rgba(14,165,233,0.5)' }} />
                      {i < (form.updates || []).length - 1 && (
                        <div className="absolute left-0.5 top-4 bottom-0 w-px" style={{ background: 'rgba(14,165,233,0.2)', transform: 'translateX(-0.5px)' }} />
                      )}
                      <div className="rounded-xl px-4 py-3" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-bold text-slate-500">{u.date}</span>
                          <button onClick={() => removeUpdate(u.id)}
                            className="text-[10px] text-slate-600 hover:text-red-400 transition-colors">✕</button>
                        </div>
                        <p className="text-sm text-slate-300 leading-relaxed">{u.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'notes' && (
            <div className="space-y-3">
              <GrpLabel>Notes</GrpLabel>
              <textarea
                value={form.notes || ''}
                onChange={e => set('notes', e.target.value)}
                placeholder="Key decision maker, budget cycle, relationship context, anything important..."
                rows={12}
                className="w-full resize-none focus:outline-none placeholder-slate-600 text-sm leading-relaxed scrollbar-thin"
                style={{ ...inputStyle, padding: '12px 14px', background: 'rgba(6,11,20,0.6)' }}
                readOnly={!isEdit}
              />
              <p className="text-[10px] text-slate-600">{(form.notes || '').length} characters</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 flex-shrink-0 flex items-center gap-3"
          style={{ borderTop: '1px solid rgba(255,255,255,0.07)', background: 'rgba(6,11,20,0.5)' }}>
          <button onClick={onClose}
            className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-slate-400 transition-all hover:text-white"
            style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
            Cancel
          </button>
          <button onClick={handleSave}
            className="flex-1 py-2.5 rounded-xl text-sm font-bold transition-all"
            style={{ background: 'linear-gradient(135deg,rgba(14,165,233,0.3),rgba(16,185,129,0.2))', border: '1px solid rgba(14,165,233,0.4)', color: '#38bdf8' }}>
            {isAdd ? '+ Add Contact' : 'Save Changes'}
          </button>
        </div>
      </div>
    </>
  )
}

// ── Import Modal (3-step wizard) ──────────────────────────────────────────────
function ImportModal({ onImport, onClose }) {
  const [step,      setStep]      = useState(1)          // 1=upload 2=map 3=preview
  const [parsed,    setParsed]    = useState(null)       // { headers, rows }
  const [mapping,   setMapping]   = useState({})         // fieldKey → csvHeader
  const [replace,   setReplace]   = useState(false)
  const [dragging,  setDragging]  = useState(false)
  const [importing, setImporting] = useState(false)
  const [importErr, setImportErr] = useState(null)
  const [fileName,  setFileName]  = useState('')
  const fileRef = useRef()

  const handleFile = (file) => {
    if (!file) return
    const isExcel = /\.(xlsx|xls)$/i.test(file.name)
    const reader = new FileReader()
    reader.onload = (e) => {
      const result = isExcel ? parseExcel(e.target.result) : parseCSV(e.target.result)
      if (!result.headers.length) {
        alert('Could not read the file. Make sure it has a header row and is a valid CSV or Excel file.')
        return
      }
      // Auto-map columns — headers are already trimmed by parseCSV/parseExcel
      const auto = {}
      result.headers.forEach(h => {
        const field = AUTO_MAP[h.toLowerCase()]
        if (field && !auto[field]) auto[field] = h
      })
      setParsed(result)
      setMapping(auto)
      setFileName(file.name)
      setStep(2)
    }
    if (isExcel) {
      reader.readAsArrayBuffer(file)
    } else {
      reader.readAsText(file)
    }
  }

  const buildContacts = () => {
    return parsed.rows.map(row => {
      const c = {}
      CONTACT_FIELDS.forEach(({ key }) => {
        const col = mapping[key]
        c[key] = col ? (row[col] || '') : ''
      })
      return c
    }).filter(c => c.firstName || c.fullName).map(c => {
      // if firstName not mapped but fullName was mapped, split it
      if (!c.firstName && c.fullName) {
        const parts = c.fullName.trim().split(/\s+/)
        c.firstName = parts[0] || ''
        c.lastName  = parts.slice(1).join(' ') || c.lastName || ''
      }
      c.fullName = [c.firstName, c.lastName].filter(Boolean).join(' ')
      return c
    })
  }

  const preview = step === 3 ? buildContacts().slice(0, 5) : []
  const total   = step === 3 ? buildContacts().length : 0

  const mappedCount = CONTACT_FIELDS.filter(f => mapping[f.key]).length

  const selStyle = {
    ...inputStyle, padding: '6px 10px', fontSize: 12,
    background: 'rgba(6,11,20,0.8)',
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}>
      <div onClick={e => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl overflow-hidden"
        style={{ background: 'rgba(6,11,20,0.99)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 24px 64px rgba(0,0,0,0.8)' }}>

        {/* Modal header */}
        <div className="px-6 py-4 flex items-center justify-between flex-shrink-0"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.07)', background: 'linear-gradient(90deg,rgba(14,165,233,0.08),transparent)' }}>
          <div>
            <h3 className="text-base font-bold text-white">Import Contacts</h3>
            <div className="flex items-center gap-2 mt-1">
              {['Upload File','Map Columns','Preview & Import'].map((s, i) => (
                <React.Fragment key={s}>
                  <span className={`text-[10px] font-bold ${step === i+1 ? 'text-sky-400' : step > i+1 ? 'text-emerald-400' : 'text-slate-600'}`}>
                    {step > i+1 ? '✓ ' : `${i+1}. `}{s}
                  </span>
                  {i < 2 && <span className="text-slate-700 text-[10px]">›</span>}
                </React.Fragment>
              ))}
            </div>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-white text-xl leading-none">✕</button>
        </div>

        {/* Modal body */}
        <div className="flex-1 overflow-y-auto scrollbar-thin p-6">

          {/* Step 1: Upload */}
          {step === 1 && (
            <div className="space-y-4">
              <div
                onDragOver={e => { e.preventDefault(); setDragging(true) }}
                onDragLeave={() => setDragging(false)}
                onDrop={e => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files[0]) }}
                onClick={() => fileRef.current?.click()}
                className="relative rounded-2xl flex flex-col items-center justify-center gap-4 p-12 cursor-pointer transition-all"
                style={{
                  border: `2px dashed ${dragging ? 'rgba(14,165,233,0.6)' : 'rgba(255,255,255,0.12)'}`,
                  background: dragging ? 'rgba(14,165,233,0.06)' : 'rgba(15,23,42,0.4)',
                }}>
                <span className="text-4xl">📂</span>
                <div className="text-center">
                  <p className="text-white font-semibold">Drop your Excel or CSV file here</p>
                  <p className="text-xs text-slate-500 mt-1">or click to browse · Supports .xlsx, .xls, .csv — exported from Excel, Google Sheets, or any CRM</p>
                </div>
                <input ref={fileRef} type="file" accept=".csv,.txt,.xlsx,.xls" className="hidden"
                  onChange={e => handleFile(e.target.files[0])} />
              </div>

              {/* Expected format hint */}
              <div className="rounded-xl p-4 space-y-2"
                style={{ background: 'rgba(14,165,233,0.05)', border: '1px solid rgba(14,165,233,0.12)' }}>
                <p className="text-xs font-bold text-sky-400 uppercase tracking-wider">Expected CSV columns (any order):</p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Full Name · Company · Phone 1 · Phone 2 · Phone 3 · Email ID · LinkedIn · Website · Industry · Country · State
                </p>
                <p className="text-[10px] text-slate-600">
                  Column names don't have to match exactly — you'll map them in the next step.
                  The file must have a header row.
                </p>
              </div>
            </div>
          )}

          {/* Step 2: Map columns */}
          {step === 2 && parsed && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-300">
                  Found <span className="text-sky-400 font-bold">{parsed.rows.length} rows</span> and{' '}
                  <span className="text-sky-400 font-bold">{parsed.headers.length} columns</span> in your file.
                  Match each field below.
                </p>
                <span className="text-xs text-emerald-400 font-semibold">{mappedCount} / {CONTACT_FIELDS.length} mapped</span>
              </div>

              <div className="rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.07)' }}>
                <div className="grid grid-cols-2 gap-px text-[10px] font-bold uppercase tracking-widest text-slate-500 px-4 py-2.5"
                  style={{ background: 'rgba(15,23,42,0.8)', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                  <span>Contact Field</span>
                  <span>Your CSV Column</span>
                </div>
                {CONTACT_FIELDS.map(f => (
                  <div key={f.key} className="grid grid-cols-2 gap-4 items-center px-4 py-2.5"
                    style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', background: mapping[f.key] ? 'rgba(16,185,129,0.04)' : 'transparent' }}>
                    <div className="flex items-center gap-2">
                      {mapping[f.key]
                        ? <span className="text-emerald-400 text-xs font-bold">✓</span>
                        : <span className="text-slate-600 text-xs">○</span>}
                      <span className="text-sm text-slate-300 font-medium">
                        {f.label}{f.required && <span className="text-red-400 ml-0.5 text-[10px]">*</span>}
                      </span>
                    </div>
                    <select
                      value={mapping[f.key] || ''}
                      onChange={e => setMapping(m => ({ ...m, [f.key]: e.target.value || undefined }))}
                      style={selStyle}>
                      <option value="">— Skip —</option>
                      {parsed.headers.map(h => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </div>
                ))}
              </div>

              {/* Sample rows */}
              <div className="space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">First rows from your file:</p>
                <div className="overflow-x-auto scrollbar-thin rounded-xl" style={{ border: '1px solid rgba(255,255,255,0.07)' }}>
                  <table className="text-xs whitespace-nowrap w-full">
                    <thead>
                      <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.07)', background: 'rgba(15,23,42,0.7)' }}>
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

          {/* Step 3: Preview & confirm */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 rounded-xl p-4"
                style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)' }}>
                <span className="text-2xl">✅</span>
                <div>
                  <p className="text-sm font-bold text-emerald-400">Ready to import {total} contacts</p>
                  <p className="text-xs text-slate-400">Preview of first 5 contacts shown below</p>
                </div>
              </div>

              <div className="overflow-x-auto scrollbar-thin rounded-xl" style={{ border: '1px solid rgba(255,255,255,0.07)' }}>
                <table className="text-xs whitespace-nowrap w-full">
                  <thead>
                    <tr style={{ background: 'rgba(15,23,42,0.7)', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                      {['Full Name','Company','Phone 1','Email','Country'].map(h => (
                        <th key={h} className="px-3 py-2.5 text-left font-bold uppercase text-slate-500">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.map((c, i) => (
                      <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                        <td className="px-3 py-2.5 font-semibold text-white">{c.fullName || '—'}</td>
                        <td className="px-3 py-2.5 text-slate-300">{c.company || '—'}</td>
                        <td className="px-3 py-2.5 text-slate-400">{c.phone1 || '—'}</td>
                        <td className="px-3 py-2.5 text-slate-400">{c.email || '—'}</td>
                        <td className="px-3 py-2.5 text-slate-400">{c.country || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {total > 5 && <p className="text-xs text-slate-500 text-center">…and {total - 5} more</p>}

              <div className="flex items-center gap-3 rounded-xl px-4 py-3"
                style={{ background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.15)' }}>
                <input type="checkbox" id="replaceAll" checked={replace}
                  onChange={e => setReplace(e.target.checked)}
                  className="w-4 h-4 accent-amber-400" />
                <label htmlFor="replaceAll" className="text-xs text-amber-200 cursor-pointer">
                  <strong>Replace all existing contacts</strong> — if unchecked, new contacts are added to the existing list
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Modal footer */}
        <div className="px-6 py-4 flex items-center gap-3 flex-shrink-0"
          style={{ borderTop: '1px solid rgba(255,255,255,0.07)', background: 'rgba(6,11,20,0.5)' }}>
          {step > 1 && (
            <button onClick={() => setStep(s => s - 1)}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-400 transition-all hover:text-white flex-shrink-0"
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
            <button onClick={() => setStep(3)} disabled={!mapping.firstName}
              className="px-6 py-2.5 rounded-xl text-sm font-bold transition-all"
              style={{
                background: mapping.firstName ? 'linear-gradient(135deg,rgba(14,165,233,0.3),rgba(16,185,129,0.2))' : 'rgba(255,255,255,0.04)',
                border: `1px solid ${mapping.firstName ? 'rgba(14,165,233,0.4)' : 'rgba(255,255,255,0.06)'}`,
                color: mapping.firstName ? '#38bdf8' : '#475569',
                cursor: mapping.firstName ? 'pointer' : 'not-allowed',
              }}>
              Preview →
            </button>
          )}
          {step === 3 && (
            <div className="flex flex-col items-end gap-1">
              {importErr && (
                <p className="text-xs text-red-400 max-w-xs text-right">{importErr}</p>
              )}
              <button
                onClick={async () => {
                  setImporting(true)
                  setImportErr(null)
                  const err = await onImport(buildContacts(), replace, fileName)
                  setImporting(false)
                  if (err) {
                    setImportErr(err.message || 'Import failed — check Supabase permissions or table schema.')
                  } else {
                    onClose()
                  }
                }}
                disabled={importing}
                className="px-6 py-2.5 rounded-xl text-sm font-bold"
                style={{
                  background: importing
                    ? 'rgba(255,255,255,0.05)'
                    : 'linear-gradient(135deg,rgba(16,185,129,0.3),rgba(14,165,233,0.2))',
                  border: `1px solid ${importing ? 'rgba(255,255,255,0.08)' : 'rgba(16,185,129,0.4)'}`,
                  color: importing ? '#475569' : '#10b981',
                  cursor: importing ? 'not-allowed' : 'pointer',
                }}>
                {importing ? 'Importing…' : `✓ Import ${total} Contacts`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Import History Modal ──────────────────────────────────────────────────────
function timeAgo(iso) {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1)   return 'just now'
  if (mins < 60)  return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24)   return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

function ImportHistoryModal({ batches, undoneIds, undoingId, onUndo, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}>
      <div onClick={e => e.stopPropagation()}
        className="w-full max-w-lg max-h-[80vh] flex flex-col rounded-2xl overflow-hidden"
        style={{ background: 'rgba(6,11,20,0.99)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 24px 64px rgba(0,0,0,0.8)' }}>

        <div className="px-6 py-4 flex items-center justify-between flex-shrink-0"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
          <div>
            <h3 className="text-base font-bold text-white">Import History</h3>
            <p className="text-xs text-slate-500 mt-0.5">Permanent log · undo an entire import in one click</p>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-white text-xl leading-none">✕</button>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-thin p-4 space-y-2">
          {batches.length === 0 ? (
            <p className="text-xs text-slate-600 text-center py-6">No imports recorded yet</p>
          ) : batches.map(b => {
            const isUndone = undoneIds?.has(b.id)
            return (
              <div key={b.id} className="flex items-center justify-between gap-3 rounded-xl px-4 py-3"
                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)', opacity: isUndone ? 0.55 : 1 }}>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{b.filename || 'Unnamed import'}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{b.item_count} contact{b.item_count !== 1 ? 's' : ''} · {timeAgo(b.created_at)}</p>
                </div>
                {isUndone ? (
                  <span className="flex-shrink-0 text-xs font-bold px-3 py-1.5 rounded-xl"
                    style={{ background: 'rgba(100,116,139,0.15)', border: '1px solid rgba(100,116,139,0.3)', color: '#94a3b8' }}>
                    ✓ Undone
                  </span>
                ) : (
                  <button
                    disabled={undoingId === b.id}
                    onClick={() => onUndo(b)}
                    className="flex-shrink-0 text-xs font-bold px-3 py-1.5 rounded-xl transition-all"
                    style={{
                      background: undoingId === b.id ? 'rgba(255,255,255,0.05)' : 'rgba(239,68,68,0.15)',
                      border: `1px solid ${undoingId === b.id ? 'rgba(255,255,255,0.08)' : 'rgba(239,68,68,0.35)'}`,
                      color: undoingId === b.id ? '#475569' : '#f87171',
                      cursor: undoingId === b.id ? 'not-allowed' : 'pointer',
                    }}>
                    {undoingId === b.id ? 'Undoing…' : '↩ Undo Import'}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ── Main Contacts component ───────────────────────────────────────────────────
export default function Contacts() {
  const {
    contacts, addContact: add, updateContact: update, removeContact: remove, removeManyContacts: removeMany, importManyContacts: importMany,
    importBatches, undoneBatchIds, undoImportBatch,
  } = useCrmContext()
  const [search,      setSearch]      = useState('')
  const [filterInd,   setFilterInd]   = useState('All')
  const [filterCntry, setFilterCntry] = useState('All')
  const [sortKey,     setSortKey]     = useState('dateAdded')
  const [sortDir,     setSortDir]     = useState('desc')
  const [drawer,      setDrawer]      = useState(null)  // { contact, mode }
  const [showImport,  setShowImport]  = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [undoingId,   setUndoingId]   = useState(null)
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [bulkDeleting, setBulkDeleting] = useState(false)

  const contactBatches = useMemo(
    () => (importBatches || []).filter(b => b.type === 'contacts'),
    [importBatches]
  )

  const industries = useMemo(() => ['All', ...new Set(contacts.map(c => c.industry).filter(Boolean))], [contacts])
  const countries  = useMemo(() => ['All', ...new Set(contacts.map(c => c.country).filter(Boolean))], [contacts])

  const filtered = useMemo(() => {
    let list = contacts.filter(c => {
      if (filterInd   !== 'All' && c.industry !== filterInd)   return false
      if (filterCntry !== 'All' && c.country  !== filterCntry) return false
      if (search) {
        const q = search.toLowerCase()
        if (![c.firstName, c.lastName, c.fullName, c.role, c.company, c.email, c.email2, c.phone1, c.country, c.state]
          .some(v => v?.toLowerCase().includes(q))) return false
      }
      return true
    })
    list = [...list].sort((a, b) => {
      let av = a[sortKey] || '', bv = b[sortKey] || ''
      return sortDir === 'asc' ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av))
    })
    return list
  }, [contacts, search, filterInd, filterCntry, sortKey, sortDir])

  const handleSort = (key) => {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortKey(key); setSortDir('asc') }
  }

  const openEdit = (contact) => setDrawer({ contact, mode: 'edit' })
  const openAdd  = ()        => setDrawer({ contact: null, mode: 'add' })

  const handleSave = (form) => {
    if (drawer.mode === 'add') add(form)
    else update(drawer.contact.id, form)
    setDrawer(null)
  }

  const exportCSV = () => {
    const headers = 'First Name,Last Name,Full Name,Role,Company,Phone 1,Phone 2,Phone 3,Email ID 1,Email ID 2,LinkedIn,Website,Industry,Country,State,Notes,Date Added'
    const rows = contacts.map(c =>
      [c.firstName, c.lastName, c.fullName || [c.firstName, c.lastName].filter(Boolean).join(' '), c.role, c.company, c.phone1, c.phone2, c.phone3, c.email, c.email2, c.linkedin, c.website, c.industry, c.country, c.state, (c.notes || '').replace(/,/g, ';'), c.dateAdded]
        .map(v => `"${v || ''}"`)
        .join(',')
    )
    const blob = new Blob([headers + '\n' + rows.join('\n')], { type: 'text/csv' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'scirio-contacts.csv'; a.click()
  }

  const Sel = ({ value, onChange, options }) => (
    <select value={value} onChange={e => onChange(e.target.value)}
      style={{ background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(255,255,255,0.08)', color: '#cbd5e1', fontSize: 13, borderRadius: 10, padding: '7px 12px', outline: 'none', cursor: 'pointer' }}>
      {options.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
  )

  const SortTH = ({ label, k, className = '' }) => {
    const active = sortKey === k
    return (
      <th onClick={() => handleSort(k)}
        className={`px-4 py-3.5 text-left text-[10px] font-bold uppercase tracking-widest cursor-pointer select-none whitespace-nowrap ${className}`}
        style={{ color: active ? '#38bdf8' : '#64748b', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        {label} {active ? (sortDir === 'asc' ? '↑' : '↓') : '↕'}
      </th>
    )
  }

  return (
    <div className="space-y-5">

      {/* ── Header ── */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Contact Directory</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {contacts.length} total · {filtered.length} shown
            {contacts.length > 0 && ` · ${countries.length - 1} countries`}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={exportCSV} disabled={!contacts.length}
            className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl transition-all"
            style={{ background: 'rgba(14,165,233,0.08)', border: '1px solid rgba(14,165,233,0.2)', color: contacts.length ? '#38bdf8' : '#334155' }}>
            ↓ Export CSV
          </button>
          <button onClick={() => setShowImport(true)}
            className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl transition-all"
            style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)', color: '#10b981' }}>
            ⬆ Import CSV
          </button>
          {contactBatches.length > 0 && (
            <button onClick={() => setShowHistory(true)}
              className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl transition-all"
              style={{ background: 'rgba(168,85,247,0.1)', border: '1px solid rgba(168,85,247,0.25)', color: '#c084fc' }}>
              🕘 Import History ({contactBatches.length})
            </button>
          )}
          <button onClick={openAdd}
            className="flex items-center gap-1.5 text-sm font-bold px-4 py-2 rounded-xl transition-all"
            style={{ background: 'linear-gradient(135deg,rgba(14,165,233,0.25),rgba(16,185,129,0.15))', border: '1px solid rgba(14,165,233,0.4)', color: '#38bdf8' }}>
            + Add Contact
          </button>
        </div>
      </div>

      {/* ── Stats bar ── */}
      {contacts.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Total Contacts',    value: contacts.length,                                          color: '#38bdf8' },
            { label: 'With Email',        value: contacts.filter(c => c.email || c.email2).length,        color: '#10b981' },
            { label: 'With LinkedIn',     value: contacts.filter(c => c.linkedin).length,                 color: '#a855f7' },
            { label: 'With 3 Phones',     value: contacts.filter(c => c.phone1 && c.phone2 && c.phone3).length, color: '#f59e0b' },
          ].map(s => (
            <div key={s.label} className="relative overflow-hidden rounded-xl px-4 py-3" style={glass}>
              <p className="text-xs text-slate-500 mb-0.5">{s.label}</p>
              <p className="text-xl font-bold" style={{ color: s.color }}>{s.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* ── Filters ── */}
      <div className="rounded-2xl p-4" style={glass}>
        <div className="flex flex-wrap gap-3 items-center">
          <div className="relative flex-1 min-w-[180px]">
            <input type="text" placeholder="Search name, company, email, phone…" value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full text-sm rounded-xl px-3 py-2 pl-8 focus:outline-none placeholder-slate-600"
              style={{ background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(255,255,255,0.08)', color: '#cbd5e1' }} />
            <span className="absolute left-2.5 top-2.5 text-slate-500 text-sm">🔍</span>
          </div>
          <Sel value={filterInd}   onChange={setFilterInd}   options={industries} />
          <Sel value={filterCntry} onChange={setFilterCntry} options={countries}  />
          {(search || filterInd !== 'All' || filterCntry !== 'All') && (
            <button onClick={() => { setSearch(''); setFilterInd('All'); setFilterCntry('All') }}
              className="text-xs text-slate-500 hover:text-white transition-colors px-2">
              ✕ Clear
            </button>
          )}
        </div>
      </div>

      {/* ── Empty state ── */}
      {contacts.length === 0 && (
        <div className="rounded-2xl p-16 text-center" style={glass}>
          <p className="text-4xl mb-4">📇</p>
          <p className="text-lg font-bold text-white mb-1">No contacts yet</p>
          <p className="text-sm text-slate-500 mb-6">Add contacts manually or import from a CSV file</p>
          <div className="flex items-center justify-center gap-3">
            <button onClick={() => setShowImport(true)}
              className="px-5 py-2.5 rounded-xl text-sm font-bold"
              style={{ background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.3)', color: '#10b981' }}>
              ⬆ Import CSV
            </button>
            <button onClick={openAdd}
              className="px-5 py-2.5 rounded-xl text-sm font-bold"
              style={{ background: 'linear-gradient(135deg,rgba(14,165,233,0.25),rgba(16,185,129,0.15))', border: '1px solid rgba(14,165,233,0.4)', color: '#38bdf8' }}>
              + Add First Contact
            </button>
          </div>
        </div>
      )}

      {/* ── Table ── */}
      {/* ── Bulk action bar ── */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-5 py-3 rounded-2xl shadow-2xl"
          style={{ background: 'rgba(15,23,42,0.97)', border: '1px solid rgba(239,68,68,0.4)', backdropFilter: 'blur(16px)' }}>
          <span className="text-sm font-semibold text-white">{selectedIds.size} contact{selectedIds.size > 1 ? 's' : ''} selected</span>
          <button onClick={() => setSelectedIds(new Set())}
            className="text-xs text-slate-400 hover:text-white transition-colors px-2">
            ✕ Deselect
          </button>
          <button
            disabled={bulkDeleting}
            onClick={async () => {
              if (!window.confirm(`Delete ${selectedIds.size} contact${selectedIds.size > 1 ? 's' : ''}? This cannot be undone.`)) return
              setBulkDeleting(true)
              await removeMany([...selectedIds])
              setBulkDeleting(false)
              setSelectedIds(new Set())
            }}
            className="text-xs font-bold px-4 py-1.5 rounded-xl transition-all"
            style={{
              background: bulkDeleting ? 'rgba(255,255,255,0.05)' : 'rgba(239,68,68,0.2)',
              border: `1px solid ${bulkDeleting ? 'rgba(255,255,255,0.08)' : 'rgba(239,68,68,0.5)'}`,
              color: bulkDeleting ? '#475569' : '#f87171',
              cursor: bulkDeleting ? 'not-allowed' : 'pointer',
            }}>
            {bulkDeleting ? 'Deleting…' : '🗑 Delete Selected'}
          </button>
        </div>
      )}

      {contacts.length > 0 && (
        <div className="relative overflow-hidden rounded-2xl" style={glass}>
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full text-sm whitespace-nowrap">
              <thead>
                <tr>
                  <th className="px-4 py-3.5 w-10" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                    <input type="checkbox"
                      className="accent-sky-500 cursor-pointer"
                      checked={filtered.length > 0 && filtered.every(c => selectedIds.has(c.id))}
                      onChange={e => {
                        if (e.target.checked) setSelectedIds(prev => new Set([...prev, ...filtered.map(c => c.id)]))
                        else setSelectedIds(prev => { const next = new Set(prev); filtered.forEach(c => next.delete(c.id)); return next })
                      }} />
                  </th>
                  <SortTH label="Name"      k="fullName"  />
                  <SortTH label="Role"      k="role"      />
                  <SortTH label="Company"   k="company"   />
                  <SortTH label="Phone 1"   k="phone1"    />
                  <SortTH label="Phone 2"   k="phone2"    />
                  <SortTH label="Phone 3"   k="phone3"    />
                  <SortTH label="Email 1"   k="email"     />
                  <SortTH label="Email 2"   k="email2"    />
                  <SortTH label="LinkedIn"  k="linkedin"  />
                  <SortTH label="Website"   k="website"   />
                  <SortTH label="Industry"  k="industry"  />
                  <SortTH label="Location"  k="country"   />
                  <SortTH label="Added"     k="dateAdded" />
                  <th className="px-4 py-3.5 text-[10px] font-bold uppercase tracking-widest text-slate-600" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>Updates</th>
                  <th className="px-4 py-3.5" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }} />
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr><td colSpan={16} className="px-4 py-12 text-center text-slate-500">No contacts match filters</td></tr>
                ) : filtered.map((c, i) => {
                  const name      = [c.firstName, c.lastName].filter(Boolean).join(' ') || c.fullName || ''
                  const initials  = name ? name.split(' ').map(n => n[0]).join('').slice(0,2).toUpperCase() : '?'
                  const phones    = [c.phone1, c.phone2, c.phone3].filter(Boolean)
                  const updCount  = (c.updates || []).length
                  const isChecked = selectedIds.has(c.id)
                  return (
                    <tr key={c.id}
                      className="transition-colors cursor-pointer"
                      style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', background: isChecked ? 'rgba(239,68,68,0.05)' : i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.015)' }}
                      onMouseEnter={e => { if (!isChecked) e.currentTarget.style.background = 'rgba(14,165,233,0.04)' }}
                      onMouseLeave={e => { e.currentTarget.style.background = isChecked ? 'rgba(239,68,68,0.05)' : i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.015)' }}
                      onClick={() => openEdit(c)}>

                      {/* Checkbox */}
                      <td className="px-4 py-3 w-10" onClick={e => e.stopPropagation()}>
                        <input type="checkbox"
                          className="accent-red-500 cursor-pointer"
                          checked={isChecked}
                          onChange={e => setSelectedIds(prev => {
                            const next = new Set(prev)
                            e.target.checked ? next.add(c.id) : next.delete(c.id)
                            return next
                          })} />
                      </td>

                      {/* Name */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg flex items-center justify-center text-[10px] font-bold flex-shrink-0"
                            style={{ background: 'linear-gradient(135deg,rgba(14,165,233,0.2),rgba(16,185,129,0.1))', border: '1px solid rgba(14,165,233,0.25)', color: '#38bdf8' }}>
                            {initials}
                          </div>
                          <span className="font-semibold text-white">{name || '—'}</span>
                        </div>
                      </td>

                      {/* Role */}
                      <td className="px-4 py-3 text-slate-400 text-xs">{c.role || '—'}</td>

                      {/* Company */}
                      <td className="px-4 py-3 text-slate-300">{c.company || '—'}</td>

                      {/* Phone 1 */}
                      <td className="px-4 py-3 text-xs text-slate-300">{c.phone1 || <span className="text-slate-600">—</span>}</td>

                      {/* Phone 2 */}
                      <td className="px-4 py-3 text-xs text-slate-300">{c.phone2 || <span className="text-slate-600">—</span>}</td>

                      {/* Phone 3 */}
                      <td className="px-4 py-3 text-xs text-slate-300">{c.phone3 || <span className="text-slate-600">—</span>}</td>

                      {/* Email 1 */}
                      <td className="px-4 py-3 text-xs">
                        {c.email
                          ? <a href={`mailto:${c.email}`} onClick={e => e.stopPropagation()}
                              className="text-sky-400 hover:text-sky-300 hover:underline transition-colors">
                              {c.email}
                            </a>
                          : <span className="text-slate-600">—</span>}
                      </td>

                      {/* Email 2 */}
                      <td className="px-4 py-3 text-xs">
                        {c.email2
                          ? <a href={`mailto:${c.email2}`} onClick={e => e.stopPropagation()}
                              className="text-slate-400 hover:text-sky-300 hover:underline transition-colors">
                              {c.email2}
                            </a>
                          : <span className="text-slate-600">—</span>}
                      </td>

                      {/* LinkedIn */}
                      <td className="px-4 py-3 text-xs">
                        {c.linkedin
                          ? <a href={c.linkedin.startsWith('http') ? c.linkedin : `https://${c.linkedin}`}
                              target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
                              className="text-indigo-400 hover:text-indigo-300 hover:underline transition-colors max-w-[140px] truncate block">
                              {c.linkedin}
                            </a>
                          : <span className="text-slate-600">—</span>}
                      </td>

                      {/* Website */}
                      <td className="px-4 py-3 text-xs">
                        {c.website
                          ? <a href={c.website.startsWith('http') ? c.website : `https://${c.website}`}
                              target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
                              className="text-sky-400 hover:text-sky-300 hover:underline transition-colors max-w-[140px] truncate block">
                              {c.website}
                            </a>
                          : <span className="text-slate-600">—</span>}
                      </td>

                      {/* Industry */}
                      <td className="px-4 py-3 text-slate-400 text-xs">{c.industry || '—'}</td>

                      {/* Location */}
                      <td className="px-4 py-3 text-slate-400 text-xs">
                        {[c.state, c.country].filter(Boolean).join(', ') || '—'}
                      </td>

                      {/* Added */}
                      <td className="px-4 py-3 text-slate-500 text-xs">{c.dateAdded || '—'}</td>

                      {/* Updates count */}
                      <td className="px-4 py-3 text-center">
                        {updCount > 0
                          ? <span className="text-xs font-bold px-2 py-0.5 rounded-full"
                              style={{ background: 'rgba(14,165,233,0.12)', color: '#38bdf8', border: '1px solid rgba(14,165,233,0.2)' }}>
                              {updCount}
                            </span>
                          : <span className="text-slate-700 text-xs">—</span>}
                      </td>

                      {/* Edit button */}
                      <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                        <button onClick={() => openEdit(c)}
                          className="text-xs text-slate-500 hover:text-sky-400 transition-colors px-2 py-1 rounded-lg"
                          style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}>
                          Edit
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-slate-600 text-center py-2.5">
            Click any row to view & edit · <span className="text-sky-400/60">LI</span> = LinkedIn · <span className="text-sky-400/60">Web</span> = Website
          </p>
        </div>
      )}

      {/* Drawers & modals */}
      {drawer && (
        <ContactDrawer
          contact={drawer.contact}
          mode={drawer.mode}
          onSave={handleSave}
          onDelete={(id) => { remove(id); setDrawer(null) }}
          onClose={() => setDrawer(null)}
        />
      )}
      {showImport && (
        <ImportModal
          onImport={importMany}
          onClose={() => setShowImport(false)}
        />
      )}
      {showHistory && (
        <ImportHistoryModal
          batches={contactBatches}
          undoneIds={undoneBatchIds}
          undoingId={undoingId}
          onUndo={async (batch) => {
            if (!window.confirm(`Undo this import? This will permanently delete the ${batch.item_count} contact${batch.item_count > 1 ? 's' : ''} it added (and any auto-created leads).`)) return
            setUndoingId(batch.id)
            await undoImportBatch(batch)
            setUndoingId(null)
          }}
          onClose={() => setShowHistory(false)}
        />
      )}
    </div>
  )
}

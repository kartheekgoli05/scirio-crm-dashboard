import React, { useState, useMemo, useRef, useEffect } from 'react'
import { useCrmContext } from '../context/CrmContext'

const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : ''

// ── Add / Edit Meeting Record Modal ───────────────────────────────────────────
function MeetingModal({ initial, leads, onSave, onClose }) {
  const [company,         setCompany]         = useState(initial?.company  || '')
  const [contact,         setContact]         = useState(initial?.contact  || '')
  const [notes,           setNotes]           = useState(initial?.notes    || '')
  const [links,           setLinks]           = useState(initial?.meeting_links || [])
  const [newLabel,        setNewLabel]        = useState('')
  const [newDate,         setNewDate]         = useState('')
  const [newUrl,          setNewUrl]          = useState('')
  const [addingLink,      setAddingLink]      = useState(false)
  const [showCoSuggest,   setShowCoSuggest]   = useState(false)

  const companySuggestions = useMemo(() => {
    if (!company.trim()) return []
    const q = company.trim().toLowerCase()
    return [...new Set(leads.map(l => l.company).filter(Boolean))]
      .filter(c => c.toLowerCase().includes(q))
      .slice(0, 6)
  }, [company, leads])

  const contactSuggestions = useMemo(() => {
    if (!company.trim()) return []
    return leads
      .filter(l => l.company?.toLowerCase() === company.trim().toLowerCase())
      .map(l => l.contact)
      .filter(Boolean)
  }, [company, leads])

  const addLink = () => {
    if (!newUrl.trim()) return
    const label = newLabel.trim() || 'Meeting Recording'
    const date  = newDate || new Date().toISOString().slice(0, 10)
    setLinks([{ label, date, url: newUrl.trim() }, ...links])
    setNewLabel(''); setNewDate(''); setNewUrl(''); setAddingLink(false)
  }

  const removeLink = (i) => setLinks(links.filter((_, idx) => idx !== i))

  const iStyle = {
    background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(255,255,255,0.1)',
    color: '#e2e8f0', borderRadius: 10, outline: 'none', fontSize: 13, width: '100%', padding: '8px 12px',
  }

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
        <div className="relative w-full max-w-xl rounded-2xl overflow-hidden" onClick={e => e.stopPropagation()}
          style={{ background: 'rgba(6,11,20,0.99)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 24px 64px rgba(0,0,0,0.8)', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
          <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg,transparent,rgba(14,165,233,0.6),transparent)' }} />

          {/* Header */}
          <div className="px-5 py-4 flex items-center justify-between flex-shrink-0" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
            <h3 className="text-sm font-bold text-white">{initial ? 'Edit Meeting Record' : 'New Meeting Record'}</h3>
            <button onClick={onClose} className="text-slate-500 hover:text-white text-lg leading-none">✕</button>
          </div>

          {/* Body */}
          <div className="p-5 space-y-4 overflow-y-auto scrollbar-thin flex-1">

            {/* Company */}
            <div className="relative">
              <p className="text-[10px] text-slate-500 mb-1.5">Client / Company *</p>
              <input value={company}
                onChange={e => { setCompany(e.target.value); setShowCoSuggest(true) }}
                onFocus={() => setShowCoSuggest(true)}
                onBlur={() => setTimeout(() => setShowCoSuggest(false), 150)}
                style={iStyle}
                placeholder="e.g. Tata Consultancy Services" autoFocus />
              {showCoSuggest && companySuggestions.length > 0 && (
                <div className="absolute left-0 right-0 mt-1 rounded-xl overflow-hidden z-10"
                  style={{ background: 'rgba(15,23,42,0.98)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 8px 24px rgba(0,0,0,0.6)' }}>
                  {companySuggestions.map(c => (
                    <button key={c}
                      onMouseDown={e => e.preventDefault()}
                      onClick={() => {
                        setCompany(c)
                        setShowCoSuggest(false)
                        const ct = leads.find(l => l.company === c)?.contact
                        if (ct) setContact(ct)
                      }}
                      className="w-full text-left px-4 py-2.5 text-xs text-slate-300 hover:bg-white/5 transition-colors">
                      {c}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Contact */}
            <div>
              <p className="text-[10px] text-slate-500 mb-1.5">Contact Person</p>
              {contactSuggestions.length > 0 ? (
                <select value={contact} onChange={e => setContact(e.target.value)} style={iStyle}>
                  <option value="">Select contact...</option>
                  {contactSuggestions.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              ) : (
                <input value={contact} onChange={e => setContact(e.target.value)} style={iStyle} placeholder="Contact name" />
              )}
            </div>

            {/* Meeting Links */}
            <div>
              <p className="text-[10px] text-slate-500 mb-2">Meeting Recordings</p>
              <div className="space-y-2">
                {links.map((lk, i) => (
                  <div key={lk.url + lk.date} className="flex items-center gap-2 px-3 py-2.5 rounded-xl"
                    style={{ background: 'rgba(14,165,233,0.06)', border: '1px solid rgba(14,165,233,0.15)' }}>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-slate-200 truncate">{lk.label}</p>
                      <p className="text-[10px] text-slate-500">{fmtDate(lk.date)}</p>
                    </div>
                    <a href={lk.url} target="_blank" rel="noreferrer"
                      className="text-[10px] font-semibold px-2 py-1 rounded-lg flex-shrink-0"
                      style={{ background: 'rgba(14,165,233,0.15)', color: '#38bdf8', border: '1px solid rgba(14,165,233,0.25)' }}>
                      Open ↗
                    </a>
                    <button onClick={() => removeLink(i)} className="text-slate-600 hover:text-red-400 text-xs flex-shrink-0">✕</button>
                  </div>
                ))}

                {addingLink ? (
                  <div className="space-y-2 p-3 rounded-xl" style={{ background: 'rgba(14,165,233,0.04)', border: '1px solid rgba(14,165,233,0.15)' }}>
                    <input value={newLabel} onChange={e => setNewLabel(e.target.value)} style={{ ...iStyle, fontSize: 12 }}
                      placeholder="Label (e.g. Discovery Call, Follow-up)" />
                    <input type="date" value={newDate} onChange={e => setNewDate(e.target.value)} style={{ ...iStyle, fontSize: 12 }} />
                    <input value={newUrl} onChange={e => setNewUrl(e.target.value)} style={{ ...iStyle, fontSize: 12 }}
                      placeholder="Recording URL (Google Meet / Zoom / Drive)" autoFocus
                      onKeyDown={e => e.key === 'Enter' && addLink()} />
                    <div className="flex gap-2">
                      <button onClick={addLink}
                        className="text-xs font-semibold px-3 py-1.5 rounded-lg"
                        style={{ background: 'rgba(14,165,233,0.15)', border: '1px solid rgba(14,165,233,0.35)', color: '#38bdf8' }}>
                        Add Link
                      </button>
                      <button onClick={() => { setAddingLink(false); setNewLabel(''); setNewDate(''); setNewUrl('') }}
                        className="text-xs text-slate-500 px-2 py-1">Cancel</button>
                    </div>
                  </div>
                ) : (
                  <button onClick={() => setAddingLink(true)}
                    className="flex items-center gap-1.5 text-xs font-semibold w-full justify-center py-2 rounded-xl transition-all"
                    style={{ color: '#38bdf8', border: '1px dashed rgba(14,165,233,0.25)', background: 'rgba(14,165,233,0.04)' }}>
                    + Add Recording Link
                  </button>
                )}
              </div>
            </div>

            {/* Notes */}
            <div>
              <p className="text-[10px] text-slate-500 mb-1.5">Meeting Notes</p>
              <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={5}
                placeholder="Key discussion points, action items, decisions made..."
                style={{ ...iStyle, resize: 'vertical', lineHeight: 1.6 }} />
            </div>
          </div>

          {/* Footer */}
          <div className="px-5 py-4 flex justify-end gap-2 flex-shrink-0" style={{ borderTop: '1px solid rgba(255,255,255,0.07)' }}>
            <button onClick={onClose} className="text-xs px-4 py-2 rounded-xl text-slate-400"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}>
              Cancel
            </button>
            <button
              disabled={!company.trim()}
              onClick={() => {
                if (!company.trim()) return
                // Include any link currently being typed in the form
                let finalLinks = links
                if (addingLink && newUrl.trim()) {
                  const lbl  = newLabel.trim() || 'Meeting Recording'
                  const dt   = newDate || new Date().toISOString().slice(0, 10)
                  finalLinks = [{ label: lbl, date: dt, url: newUrl.trim() }, ...links]
                }
                onSave({ company: company.trim(), contact, meeting_links: finalLinks, notes })
                onClose()
              }}
              className="text-xs font-semibold px-5 py-2 rounded-xl transition-all"
              style={{
                background: company.trim() ? 'linear-gradient(135deg,rgba(14,165,233,0.3),rgba(16,185,129,0.2))' : 'rgba(255,255,255,0.05)',
                border: `1px solid ${company.trim() ? 'rgba(14,165,233,0.4)' : 'rgba(255,255,255,0.08)'}`,
                color: company.trim() ? '#38bdf8' : '#475569',
                cursor: company.trim() ? 'pointer' : 'not-allowed',
              }}>
              Save Record
            </button>
          </div>
        </div>
      </div>
    </>
  )
}

// ── Main MeetingNotes ─────────────────────────────────────────────────────────
export default function MeetingNotes({ leads = [] }) {
  const { meetings, addMeeting, updateMeeting, removeMeeting } = useCrmContext()
  const [search,      setSearch]      = useState('')
  const [showSuggest, setShowSuggest] = useState(false)
  const [showAdd,     setShowAdd]     = useState(false)
  const [editing,     setEditing]     = useState(null)
  const [expanded,    setExpanded]    = useState(null)
  const searchRef = useRef(null)

  // All unique companies from the lead pipeline
  const pipelineCompanies = useMemo(() =>
    [...new Set(leads.map(l => l.company).filter(Boolean))].sort()
  , [leads])

  // Suggestions: pipeline companies matching the search query
  const suggestions = useMemo(() => {
    if (!search.trim()) return []
    const q = search.trim().toLowerCase()
    return pipelineCompanies.filter(c => c.toLowerCase().includes(q)).slice(0, 8)
  }, [search, pipelineCompanies])

  // Filter meeting records by search
  const filtered = useMemo(() => {
    if (!search.trim()) return meetings
    const q = search.trim().toLowerCase()
    return meetings.filter(m =>
      m.company?.toLowerCase().includes(q) ||
      m.contact?.toLowerCase().includes(q)
    )
  }, [meetings, search])

  // Close suggestions on outside click
  useEffect(() => {
    const handler = e => { if (searchRef.current && !searchRef.current.contains(e.target)) setShowSuggest(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const glassCard = {
    background: 'linear-gradient(135deg,rgba(15,23,42,0.85) 0%,rgba(30,41,59,0.65) 100%)',
    backdropFilter: 'blur(20px)', border: '1px solid rgba(255,255,255,0.07)',
    boxShadow: '0 4px 24px rgba(0,0,0,0.35)',
  }

  return (
    <div className="space-y-4">

      {/* Toolbar */}
      <div className="flex items-center gap-3">
        {/* Search with pipeline autocomplete */}
        <div ref={searchRef} className="relative flex-1 max-w-sm">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm">🔍</span>
          <input
            value={search}
            onChange={e => { setSearch(e.target.value); setShowSuggest(true) }}
            onFocus={() => setShowSuggest(true)}
            placeholder="Search by client name from pipeline..."
            className="w-full pl-9 pr-4 py-2 text-sm rounded-xl"
            style={{ background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(255,255,255,0.1)', color: '#e2e8f0', outline: 'none' }}
          />
          {search && (
            <button onClick={() => { setSearch(''); setShowSuggest(false) }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white text-xs">✕</button>
          )}
          {/* Pipeline suggestions dropdown */}
          {showSuggest && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 mt-1 rounded-xl overflow-hidden z-20"
              style={{ background: 'rgba(10,16,30,0.98)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 12px 32px rgba(0,0,0,0.7)' }}>
              <p className="px-3 py-1.5 text-[9px] font-bold uppercase tracking-widest text-slate-600"
                style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                From Lead Pipeline
              </p>
              {suggestions.map(c => {
                const hasRecord = meetings.some(m => m.company?.toLowerCase() === c.toLowerCase())
                return (
                  <button key={c} onClick={() => { setSearch(c); setShowSuggest(false) }}
                    className="w-full text-left px-4 py-2.5 text-xs hover:bg-white/5 transition-colors flex items-center justify-between gap-2">
                    <span className="text-slate-200">{c}</span>
                    {hasRecord
                      ? <span className="text-[9px] px-1.5 py-px rounded-full font-bold" style={{ background: 'rgba(16,185,129,0.1)', color: '#34d399', border: '1px solid rgba(16,185,129,0.2)' }}>Has record</span>
                      : <span className="text-[9px] text-slate-600">No record yet</span>
                    }
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <span className="text-xs text-slate-600 mr-auto">{meetings.length} record{meetings.length !== 1 ? 's' : ''}</span>

        <button onClick={() => setShowAdd(true)}
          className="flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-xl"
          style={{ background: 'rgba(14,165,233,0.12)', border: '1px solid rgba(14,165,233,0.3)', color: '#38bdf8' }}>
          + New Record
        </button>
      </div>

      {/* Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl p-12 text-center text-slate-500" style={glassCard}>
          {search ? `No records found for "${search}"` : 'No meeting records yet — click "+ New Record" to add one'}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(m => {
            const isOpen = expanded === m.id
            const links  = m.meeting_links || []
            const latest = links[0]
            return (
              <div key={m.id} className="rounded-2xl overflow-hidden" style={glassCard}>

                {/* Card header */}
                <div className="px-5 py-4 flex items-center gap-4 cursor-pointer select-none"
                  onClick={() => setExpanded(isOpen ? null : m.id)}
                  style={{ borderBottom: isOpen ? '1px solid rgba(255,255,255,0.06)' : 'none' }}>

                  {/* Avatar */}
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 text-sm font-bold"
                    style={{ background: 'rgba(14,165,233,0.15)', border: '1px solid rgba(14,165,233,0.25)', color: '#38bdf8' }}>
                    {(m.company || '?')[0].toUpperCase()}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-white truncate">{m.company}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{m.contact || 'No contact specified'}</p>
                  </div>

                  {/* Stats */}
                  <div className="hidden sm:flex items-center gap-4 text-xs">
                    <div className="text-center">
                      <p className="text-slate-500">Recordings</p>
                      <p className="font-bold text-slate-200">{links.length}</p>
                    </div>
                    {latest && (
                      <div className="text-center">
                        <p className="text-slate-500">Latest</p>
                        <p className="font-bold text-slate-200">{fmtDate(latest.date)}</p>
                      </div>
                    )}
                    {m.notes && (
                      <span className="text-[9px] font-bold px-2 py-1 rounded-full"
                        style={{ background: 'rgba(16,185,129,0.1)', color: '#34d399', border: '1px solid rgba(16,185,129,0.2)' }}>
                        Notes ✓
                      </span>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2">
                    <button onClick={e => { e.stopPropagation(); setEditing(m) }}
                      className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-500 hover:text-sky-400 hover:bg-sky-400/10 transition-all text-xs"
                      title="Edit">✎</button>
                    <button onClick={e => { e.stopPropagation(); removeMeeting(m.id) }}
                      className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-600 hover:text-red-400 hover:bg-red-400/10 transition-all text-xs"
                      title="Delete">✕</button>
                    <span className="text-slate-500 text-sm" style={{ transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}>▾</span>
                  </div>
                </div>

                {/* Expanded */}
                {isOpen && (
                  <div className="px-5 py-4 space-y-5">

                    {/* Recording links */}
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-3">
                        Meeting Recordings ({links.length})
                      </p>
                      {links.length === 0 ? (
                        <p className="text-xs text-slate-600 italic">No recordings added yet</p>
                      ) : (
                        <div className="space-y-2">
                          {links.map((lk, i) => (
                            <div key={lk.url + lk.date} className="flex items-center gap-3 px-4 py-3 rounded-xl"
                              style={{ background: i === 0 ? 'rgba(14,165,233,0.07)' : 'rgba(255,255,255,0.03)', border: `1px solid ${i === 0 ? 'rgba(14,165,233,0.2)' : 'rgba(255,255,255,0.06)'}` }}>
                              {i === 0 && (
                                <span className="text-[9px] font-bold px-1.5 py-px rounded-full flex-shrink-0"
                                  style={{ background: 'rgba(14,165,233,0.15)', color: '#38bdf8', border: '1px solid rgba(14,165,233,0.3)' }}>
                                  Latest
                                </span>
                              )}
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-semibold text-slate-200">{lk.label}</p>
                                <p className="text-[10px] text-slate-500 mt-0.5">{fmtDate(lk.date)}</p>
                              </div>
                              <a href={lk.url} target="_blank" rel="noreferrer"
                                className="text-xs font-semibold px-3 py-1.5 rounded-lg flex-shrink-0 flex items-center gap-1"
                                style={{ background: 'rgba(14,165,233,0.15)', color: '#38bdf8', border: '1px solid rgba(14,165,233,0.25)' }}>
                                Open Recording ↗
                              </a>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Notes */}
                    {m.notes && (
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-3">Notes</p>
                        <div className="px-4 py-3 rounded-xl text-sm text-slate-300 leading-relaxed whitespace-pre-wrap"
                          style={{ background: 'rgba(15,23,42,0.5)', border: '1px solid rgba(255,255,255,0.06)' }}>
                          {m.notes}
                        </div>
                      </div>
                    )}

                    {/* Quick edit button */}
                    <button onClick={() => setEditing(m)}
                      className="text-xs font-semibold px-4 py-2 rounded-xl w-full"
                      style={{ background: 'rgba(14,165,233,0.07)', border: '1px dashed rgba(14,165,233,0.2)', color: '#38bdf8' }}>
                      ✎ Edit record / Add new recording link
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Modals */}
      {showAdd && (
        <MeetingModal
          leads={leads}
          onSave={record => addMeeting(record)}
          onClose={() => setShowAdd(false)}
        />
      )}
      {editing && (
        <MeetingModal
          initial={editing}
          leads={leads}
          onSave={record => updateMeeting(editing.id, record)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

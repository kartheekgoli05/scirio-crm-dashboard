import React, { useState, useMemo, useRef, useEffect } from 'react'
import { useCrmContext } from '../context/CrmContext'

const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : ''

// ── Add / Edit Recording Record Modal ─────────────────────────────────────────
function RecordingModal({ initial, freelancerNames, onSave, onClose }) {
  const [freelancerName, setFreelancerName] = useState(initial?.freelancer_name || '')
  const [notes,          setNotes]          = useState(initial?.notes          || '')
  const [links,          setLinks]          = useState(initial?.recording_links || [])
  const [draftRows,      setDraftRows]      = useState([]) // new, unsaved link rows — [{label, date, url}]
  const [showSuggest,    setShowSuggest]    = useState(false)

  const nameSuggestions = useMemo(() => {
    if (!freelancerName.trim()) return []
    const q = freelancerName.trim().toLowerCase()
    return freelancerNames.filter(n => n.toLowerCase().includes(q)).slice(0, 6)
  }, [freelancerName, freelancerNames])

  const addDraftRow   = () => setDraftRows(rows => [...rows, { label: '', date: '', url: '' }])
  const updateDraftRow = (i, field, value) => setDraftRows(rows => rows.map((r, idx) => idx === i ? { ...r, [field]: value } : r))
  const removeDraftRow = (i) => setDraftRows(rows => rows.filter((_, idx) => idx !== i))
  const removeLink      = (i) => setLinks(links.filter((_, idx) => idx !== i))

  // Turns filled-in draft rows into saved link objects — newest-filled row shown first, matching removeLink order
  const draftsToLinks = () => draftRows
    .filter(r => r.url.trim())
    .map(r => ({ label: r.label.trim() || 'Meeting Recording', date: r.date || new Date().toISOString().slice(0, 10), url: r.url.trim() }))
    .reverse()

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
            <h3 className="text-sm font-bold text-white">{initial ? 'Edit Recording Record' : 'New Recording Record'}</h3>
            <button onClick={onClose} className="text-slate-500 hover:text-white text-lg leading-none">✕</button>
          </div>

          {/* Body */}
          <div className="p-5 space-y-4 overflow-y-auto scrollbar-thin flex-1">

            {/* Freelancer Name */}
            <div className="relative">
              <p className="text-[10px] text-slate-500 mb-1.5">Freelancer Name *</p>
              <input value={freelancerName}
                onChange={e => { setFreelancerName(e.target.value); setShowSuggest(true) }}
                onFocus={() => setShowSuggest(true)}
                onBlur={() => setTimeout(() => setShowSuggest(false), 150)}
                style={iStyle}
                placeholder="e.g. Priya Nair" autoFocus />
              {showSuggest && nameSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 mt-1 rounded-xl overflow-hidden z-10"
                  style={{ background: 'rgba(15,23,42,0.98)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 8px 24px rgba(0,0,0,0.6)' }}>
                  {nameSuggestions.map(n => (
                    <button key={n}
                      onMouseDown={e => e.preventDefault()}
                      onClick={() => { setFreelancerName(n); setShowSuggest(false) }}
                      className="w-full text-left px-4 py-2.5 text-xs text-slate-300 hover:bg-white/5 transition-colors">
                      {n}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Recording Links */}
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

                {draftRows.map((row, i) => (
                  <div key={`draft-${i}`} className="space-y-2 p-3 rounded-xl" style={{ background: 'rgba(14,165,233,0.04)', border: '1px solid rgba(14,165,233,0.15)' }}>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold text-slate-500">New Link {i + 1}</span>
                      <button onClick={() => removeDraftRow(i)} className="text-slate-600 hover:text-red-400 text-xs">✕</button>
                    </div>
                    <input value={row.label} onChange={e => updateDraftRow(i, 'label', e.target.value)} style={{ ...iStyle, fontSize: 12 }}
                      placeholder="Label (e.g. Weekly Sync, Onboarding Call)" autoFocus={i === draftRows.length - 1} />
                    <input type="date" value={row.date} onChange={e => updateDraftRow(i, 'date', e.target.value)} style={{ ...iStyle, fontSize: 12 }} />
                    <input value={row.url} onChange={e => updateDraftRow(i, 'url', e.target.value)} style={{ ...iStyle, fontSize: 12 }}
                      placeholder="Recording URL (Google Meet / Zoom / Drive)" />
                  </div>
                ))}

                <button onClick={addDraftRow}
                  className="flex items-center gap-1.5 text-xs font-semibold w-full justify-center py-2 rounded-xl transition-all"
                  style={{ color: '#38bdf8', border: '1px dashed rgba(14,165,233,0.25)', background: 'rgba(14,165,233,0.04)' }}>
                  + Add Recording Link{draftRows.length > 0 ? ' (Another)' : ''}
                </button>
              </div>
            </div>

            {/* Notes */}
            <div>
              <p className="text-[10px] text-slate-500 mb-1.5">Notes</p>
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
              disabled={!freelancerName.trim()}
              onClick={() => {
                if (!freelancerName.trim()) return
                // Merge every filled-in draft row (newest first) ahead of the already-saved links
                const finalLinks = [...draftsToLinks(), ...links]
                onSave({ freelancer_name: freelancerName.trim(), recording_links: finalLinks, notes })
                onClose()
              }}
              className="text-xs font-semibold px-5 py-2 rounded-xl transition-all"
              style={{
                background: freelancerName.trim() ? 'linear-gradient(135deg,rgba(14,165,233,0.3),rgba(16,185,129,0.2))' : 'rgba(255,255,255,0.05)',
                border: `1px solid ${freelancerName.trim() ? 'rgba(14,165,233,0.4)' : 'rgba(255,255,255,0.08)'}`,
                color: freelancerName.trim() ? '#38bdf8' : '#475569',
                cursor: freelancerName.trim() ? 'pointer' : 'not-allowed',
              }}>
              Save Record
            </button>
          </div>
        </div>
      </div>
    </>
  )
}

// ── Main FreelancerRecordings ─────────────────────────────────────────────────
export default function FreelancerRecordings({ freelancerNames = [] }) {
  const { freelancerRecordings: records, addFreelancerRecording, updateFreelancerRecording, removeFreelancerRecording } = useCrmContext()
  const [search,      setSearch]      = useState('')
  const [showSuggest, setShowSuggest] = useState(false)
  const [showAdd,     setShowAdd]     = useState(false)
  const [editing,     setEditing]     = useState(null)
  const [expanded,    setExpanded]    = useState(null)
  const searchRef = useRef(null)

  // Suggestions: known freelancer names matching the search query
  const suggestions = useMemo(() => {
    if (!search.trim()) return []
    const q = search.trim().toLowerCase()
    return freelancerNames.filter(n => n.toLowerCase().includes(q)).slice(0, 8)
  }, [search, freelancerNames])

  // Filter recording records by search — exact freelancer name filter
  const filtered = useMemo(() => {
    if (!search.trim()) return records
    const q = search.trim().toLowerCase()
    return records.filter(r => r.freelancer_name?.toLowerCase().includes(q))
  }, [records, search])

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
      <div className="flex items-center gap-3 flex-wrap">
        {/* Search with freelancer autocomplete */}
        <div ref={searchRef} className="relative flex-1 max-w-sm">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm">🔍</span>
          <input
            value={search}
            onChange={e => { setSearch(e.target.value); setShowSuggest(true) }}
            onFocus={() => setShowSuggest(true)}
            placeholder="Filter by freelancer name..."
            className="w-full pl-9 pr-4 py-2 text-sm rounded-xl"
            style={{ background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(255,255,255,0.1)', color: '#e2e8f0', outline: 'none' }}
          />
          {search && (
            <button onClick={() => { setSearch(''); setShowSuggest(false) }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white text-xs">✕</button>
          )}
          {/* Freelancer suggestions dropdown */}
          {showSuggest && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 mt-1 rounded-xl overflow-hidden z-20"
              style={{ background: 'rgba(10,16,30,0.98)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 12px 32px rgba(0,0,0,0.7)' }}>
              <p className="px-3 py-1.5 text-[9px] font-bold uppercase tracking-widest text-slate-600"
                style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                Freelancers
              </p>
              {suggestions.map(n => {
                const hasRecord = records.some(r => r.freelancer_name?.toLowerCase() === n.toLowerCase())
                return (
                  <button key={n} onClick={() => { setSearch(n); setShowSuggest(false) }}
                    className="w-full text-left px-4 py-2.5 text-xs hover:bg-white/5 transition-colors flex items-center justify-between gap-2">
                    <span className="text-slate-200">{n}</span>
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

        <span className="text-xs text-slate-600 mr-auto">{records.length} record{records.length !== 1 ? 's' : ''}</span>

        <button onClick={() => setShowAdd(true)}
          className="flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-xl"
          style={{ background: 'rgba(14,165,233,0.12)', border: '1px solid rgba(14,165,233,0.3)', color: '#38bdf8' }}>
          + New Recording
        </button>
      </div>

      {/* Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl p-12 text-center text-slate-500" style={glassCard}>
          {search ? `No records found for "${search}"` : 'No meeting recordings yet — click "+ New Recording" to add one'}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(r => {
            const isOpen = expanded === r.id
            const links  = r.recording_links || []
            const latest = links[0]
            return (
              <div key={r.id} className="rounded-2xl overflow-hidden" style={glassCard}>

                {/* Card header */}
                <div className="px-5 py-4 flex items-center gap-4 cursor-pointer select-none"
                  onClick={() => setExpanded(isOpen ? null : r.id)}
                  style={{ borderBottom: isOpen ? '1px solid rgba(255,255,255,0.06)' : 'none' }}>

                  {/* Avatar */}
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 text-sm font-bold"
                    style={{ background: 'rgba(14,165,233,0.15)', border: '1px solid rgba(14,165,233,0.25)', color: '#38bdf8' }}>
                    {(r.freelancer_name || '?')[0].toUpperCase()}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-white truncate">{r.freelancer_name}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{links.length} recording{links.length !== 1 ? 's' : ''}</p>
                  </div>

                  {/* Stats */}
                  <div className="hidden sm:flex items-center gap-4 text-xs">
                    {latest && (
                      <div className="text-center">
                        <p className="text-slate-500">Latest</p>
                        <p className="font-bold text-slate-200">{fmtDate(latest.date)}</p>
                      </div>
                    )}
                    {r.notes && (
                      <span className="text-[9px] font-bold px-2 py-1 rounded-full"
                        style={{ background: 'rgba(16,185,129,0.1)', color: '#34d399', border: '1px solid rgba(16,185,129,0.2)' }}>
                        Notes ✓
                      </span>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2">
                    <button onClick={e => { e.stopPropagation(); setEditing(r) }}
                      className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-500 hover:text-sky-400 hover:bg-sky-400/10 transition-all text-xs"
                      title="Edit">✎</button>
                    <button onClick={e => { e.stopPropagation(); removeFreelancerRecording(r.id) }}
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
                    {r.notes && (
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-3">Notes</p>
                        <div className="px-4 py-3 rounded-xl text-sm text-slate-300 leading-relaxed whitespace-pre-wrap"
                          style={{ background: 'rgba(15,23,42,0.5)', border: '1px solid rgba(255,255,255,0.06)' }}>
                          {r.notes}
                        </div>
                      </div>
                    )}

                    {/* Quick edit button */}
                    <button onClick={() => setEditing(r)}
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
        <RecordingModal
          freelancerNames={freelancerNames}
          onSave={record => addFreelancerRecording(record)}
          onClose={() => setShowAdd(false)}
        />
      )}
      {editing && (
        <RecordingModal
          initial={editing}
          freelancerNames={freelancerNames}
          onSave={record => updateFreelancerRecording(editing.id, record)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

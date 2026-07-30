import React, { useState, useMemo, useEffect, useLayoutEffect, useRef, useCallback } from 'react'
import { exportToCsv } from '../utils/exportCsv'
import LeadImportModal from './LeadImportModal'
import { useCrmContext } from '../context/CrmContext'

// ── Helpers ───────────────────────────────────────────────────────────────
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
const MONTHS_LONG = ['January','February','March','April','May','June','July','August','September','October','November','December']
const WEEKDAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
const formatPipeline = (v) => v ? `₹${(v / 100000).toFixed(1)}L` : '—'
const formatDate = (d) => { if (!d) return null; const dt = new Date(d); return `${dt.getDate()} ${MONTHS[dt.getMonth()]}` }
const formatFollowUp = (d) => { const dt = new Date(d); return `${WEEKDAYS[dt.getDay()]}, ${dt.getDate()} ${MONTHS_LONG[dt.getMonth()]}` }
const isOverdue  = (d) => d && new Date(d) < new Date(new Date().toDateString())
const isDueSoon  = (d) => { if (!d) return false; const diff = (new Date(d) - new Date(new Date().toDateString())) / 86400000; return diff >= 0 && diff <= 2 }
const isDueToday = (d) => d && new Date(d).toDateString() === new Date().toDateString()

// ── SciRio Pipeline Stages ────────────────────────────────────────────────
const STAGES = [
  { num: '01', name: 'Cold Email Outreach to be sent', short: 'Cold Email',    desc: 'Lead identified via cold email channel. No contact made yet.',              action: 'Write and send the first cold email — keep it short, relevant, and personalised to their work.',  color: { bg: 'rgba(6,182,212,0.15)',   border: 'rgba(6,182,212,0.38)',   text: '#67e8f9', dot: '#06b6d4' } },
  { num: '02', name: 'Intro Email to be sent',         short: 'Intro Email',   desc: 'Lead identified. No contact made yet.',                                     action: 'Send the SciRio introduction email with booking link.',                                           color: { bg: 'rgba(100,116,139,0.18)', border: 'rgba(100,116,139,0.4)', text: '#94a3b8', dot: '#64748b' } },
  { num: '03', name: 'Follow up needed',               short: 'Follow up',     desc: 'Email sent but no response yet.',                                           action: 'Send a follow up via email or WhatsApp.',                                                        color: { bg: 'rgba(249,115,22,0.15)',  border: 'rgba(249,115,22,0.35)',  text: '#fdba74', dot: '#f97316' } },
  { num: '04', name: 'Ready to call',                  short: 'Ready to call', desc: 'Lead responded positively.',                                                action: 'Send automated email with Zoho Bookings link for lead to pick a slot.',                          color: { bg: 'rgba(14,165,233,0.15)', border: 'rgba(14,165,233,0.35)', text: '#7dd3fc', dot: '#0ea5e9' } },
  { num: '05', name: 'Meeting Scheduled',              short: 'Meeting Set',   desc: 'Lead has booked a slot.',                                                   action: 'Prepare for discovery call. Confirmation auto-sent to lead.',                                     color: { bg: 'rgba(59,130,246,0.15)', border: 'rgba(59,130,246,0.35)', text: '#93c5fd', dot: '#3b82f6' } },
  { num: '06', name: 'Post Call Brief',                short: 'Post Call Brief', desc: 'Call/meeting completed. Writing up outcomes and next steps.',            action: 'Write a brief summarising the call — key points, objections, next steps.',                        color: { bg: 'rgba(20,184,166,0.15)', border: 'rgba(20,184,166,0.38)', text: '#5eead4', dot: '#14b8a6' } },
  { num: '07', name: 'Follow up post call brief',      short: 'Follow Up',     desc: 'Brief written. Following up with the lead before moving to proposal.',      action: 'Follow up with the lead based on the call brief.',                                                color: { bg: 'rgba(124,58,237,0.15)', border: 'rgba(124,58,237,0.38)', text: '#ddd6fe', dot: '#7c3aed' } },
  { num: '08', name: 'Proposal Prep',                  short: 'Proposal Prep', desc: 'Meeting done. Recording link added.',                                       action: 'Shreeraj and Ashwath notified. Start preparing proposal.',                                        color: { bg: 'rgba(168,85,247,0.15)', border: 'rgba(168,85,247,0.35)', text: '#d8b4fe', dot: '#a855f7' } },
  { num: '09', name: 'Proposal Sent / Discussion',     short: 'Proposal Out',  desc: 'Proposal sent. Negotiating scope and pricing.',                             action: 'Follow up regularly. Update deal description after every conversation.',                         color: { bg: 'rgba(139,92,246,0.15)', border: 'rgba(139,92,246,0.35)', text: '#c4b5fd', dot: '#8b5cf6' } },
  { num: '10', name: 'Proposal Follow Up',             short: 'Proposal F/U',  desc: 'Proposal sent. Awaiting response from the lead.',                           action: 'Follow up with the lead on the proposal. Check for questions or objections.',                    color: { bg: 'rgba(99,102,241,0.15)', border: 'rgba(99,102,241,0.35)', text: '#a5b4fc', dot: '#6366f1' } },
  { num: '11', name: 'Negotiation',                    short: 'Negotiation',   desc: 'Lead is seriously interested. Final terms being discussed.',                action: 'Finalise pricing and scope with Suchitha.',                                                      color: { bg: 'rgba(236,72,153,0.15)', border: 'rgba(236,72,153,0.35)', text: '#f9a8d4', dot: '#ec4899' } },
  { num: '12', name: 'Closed Won',                     short: 'Closed Won',    desc: 'Deal signed. Client onboarded.',                                            action: 'Hand over to delivery team. Create project in Zoho Projects.',                                   color: { bg: 'rgba(16,185,129,0.15)', border: 'rgba(16,185,129,0.35)', text: '#6ee7b7', dot: '#10b981' } },
  { num: '13', name: 'Closed Lost',                    short: 'Closed Lost',   desc: 'Lead decided not to move forward.',                                         action: 'Document reason in description before closing.',                                                 color: { bg: 'rgba(239,68,68,0.15)',  border: 'rgba(239,68,68,0.35)',  text: '#fca5a5', dot: '#ef4444' } },
  { num: '14', name: 'On Hold',                        short: 'On Hold',       desc: 'Interested but timing not right.',                                          action: '45-day follow up task auto-created. Check back when due.',                                       color: { bg: 'rgba(245,158,11,0.15)', border: 'rgba(245,158,11,0.35)', text: '#fcd34d', dot: '#f59e0b' } },
  { num: '15', name: 'Dead Lead',                      short: 'Dead Lead',     desc: 'No response after 3 or more attempts.',                                     action: 'Move here only after multiple follow up attempts fail.',                                          color: { bg: 'rgba(71,85,105,0.15)',  border: 'rgba(71,85,105,0.35)',  text: '#64748b', dot: '#475569' } },
]
const STAGE_MAP = Object.fromEntries(STAGES.map(s => [s.name, s]))
const getStageInfo = (n) => STAGE_MAP[n] || STAGES[0]

const TEAM_MEMBERS = ['Kartheek Goli', 'Priya Nair', 'Rohit Sharma', 'Ananya Reddy', 'Shreeraj', 'Suchitha Champak']
const DEAL_STATUSES = ['Active', 'Won', 'Lost', 'Stalled']
const DEAL_COLORS = {
  Active:  { bg: 'rgba(14,165,233,0.15)', text: '#7dd3fc' },
  Won:     { bg: 'rgba(16,185,129,0.15)', text: '#6ee7b7' },
  Lost:    { bg: 'rgba(239,68,68,0.15)',  text: '#fca5a5' },
  Stalled: { bg: 'rgba(245,158,11,0.15)', text: '#fcd34d' },
}
const ACTIVITIES = [
  { key: 'emailSent',        label: 'Email Sent'         },
  { key: 'linkedinInvite',   label: 'LinkedIn Invite'    },
  { key: 'emailReplied',     label: 'Email Replied'      },
  { key: 'linkedinAccepted', label: 'LinkedIn Accepted'  },
  { key: 'discoveryCall',    label: 'Discovery Call'     },
  { key: 'qualifiedOpp',     label: 'Qualified Opp'      },
  { key: 'proposalSent',     label: 'Proposal Sent'      },
]


// ── Reusable input styles ─────────────────────────────────────────────────
const inputStyle = {
  background: 'rgba(15,23,42,0.8)',
  border: '1px solid rgba(255,255,255,0.1)',
  color: '#e2e8f0', borderRadius: 10, outline: 'none',
  fontSize: 13, width: '100%', padding: '8px 12px',
}

// ── Toggle switch ─────────────────────────────────────────────────────────
function Toggle({ value, onChange }) {
  return (
    <button onClick={() => onChange(!value)}
      className="relative flex-shrink-0 transition-all duration-200"
      style={{
        width: 36, height: 20, borderRadius: 999,
        background: value ? '#10b981' : 'rgba(255,255,255,0.12)',
        border: `1px solid ${value ? '#10b98188' : 'rgba(255,255,255,0.1)'}`,
        boxShadow: value ? '0 0 8px rgba(16,185,129,0.4)' : 'none',
      }}>
      <span className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all duration-200"
        style={{ left: value ? 16 : 2, boxShadow: '0 1px 3px rgba(0,0,0,0.3)' }} />
    </button>
  )
}

// ── Stage Selector Modal ──────────────────────────────────────────────────
function StageSelector({ currentStage, onSelect, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    const h1 = e => { if (ref.current && !ref.current.contains(e.target)) onClose() }
    const h2 = e => { if (e.key === 'Escape') onClose() }
    document.addEventListener('mousedown', h1)
    document.addEventListener('keydown', h2)
    return () => { document.removeEventListener('mousedown', h1); document.removeEventListener('keydown', h2) }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 overlay-enter"
      style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}>
      <div ref={ref} onClick={e => e.stopPropagation()}
        className="w-full max-w-sm max-h-[85vh] overflow-y-auto scrollbar-thin rounded-2xl modal-enter"
        style={{ background: 'rgba(6,11,20,0.99)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 24px 64px rgba(0,0,0,0.8)' }}>
        <div className="px-5 py-4 sticky top-0 z-10"
          style={{ background: 'rgba(6,11,20,0.99)', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Move to Stage</h3>
              <p className="text-xs text-slate-500 mt-0.5">Select the new pipeline stage</p>
            </div>
            <button onClick={onClose} className="text-slate-500 hover:text-white text-lg">✕</button>
          </div>
        </div>
        <div className="p-3 space-y-1">
          {STAGES.map(stage => {
            const isActive = currentStage === stage.name
            return (
              <button key={stage.num} onClick={() => { onSelect(stage.name); onClose() }}
                className="w-full text-left px-4 py-3.5 rounded-xl transition-all"
                style={{
                  background: isActive ? stage.color.bg : 'rgba(255,255,255,0.02)',
                  border: isActive ? `1px solid ${stage.color.border}` : '1px solid rgba(255,255,255,0.05)',
                }}
                onMouseEnter={e => { if (!isActive) e.currentTarget.style.background = 'rgba(255,255,255,0.05)' }}
                onMouseLeave={e => { if (!isActive) e.currentTarget.style.background = 'rgba(255,255,255,0.02)' }}
              >
                <div className="flex items-start gap-3">
                  <span className="text-[11px] font-black px-2 py-1 rounded-lg flex-shrink-0 mt-0.5 min-w-[28px] text-center"
                    style={{ background: stage.color.bg, color: stage.color.text, border: `1px solid ${stage.color.border}` }}>
                    {stage.num}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold" style={{ color: isActive ? stage.color.text : '#e2e8f0' }}>{stage.name}</p>
                      {isActive && <span className="text-[9px] font-bold px-1.5 py-px rounded-full" style={{ background: stage.color.dot + '33', color: stage.color.dot }}>CURRENT</span>}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{stage.desc}</p>
                    <p className="text-xs mt-1 flex items-start gap-1" style={{ color: stage.color.dot }}>
                      <span>→</span><span>{stage.action}</span>
                    </p>
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ── Lead Detail + Edit Drawer ─────────────────────────────────────────────
// Defined at module scope (not inside LeadDrawer/AddLeadModal) so their identity is stable across
// re-renders — an inline component recreated on every keystroke forces React to unmount and
// remount the <input> inside it, which drops focus after every single character typed.
const Section = ({ title, children }) => (
  <div className="space-y-2">
    <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">{title}</p>
    {children}
  </div>
)

const Field = ({ label, children }) => (
  <div>
    <p className="text-[10px] text-slate-600 mb-1">{label}</p>
    {children}
  </div>
)

function LeadDrawer({ lead: baseLead, getMerged, update, onClose, onDelete }) {
  const lead = getMerged(baseLead)
  const { getContactInfo, syncLeadToContact, forceUpdateContactInfo } = useCrmContext()
  const s    = getStageInfo(lead.stage)
  const [showStageSelector, setShowStageSelector] = useState(false)
  const [newNote, setNewNote] = useState('')
  const [editingNoteIdx, setEditingNoteIdx] = useState(null)
  const [editingNoteText, setEditingNoteText] = useState('')
  const overdue = isOverdue(lead.followUpDate)
  const soon    = isDueSoon(lead.followUpDate)
  const done    = ACTIVITIES.filter(a => lead[a.key]).length

  // Resolve email/phone from contacts as fallback for display
  const contactInfo = getContactInfo(lead)

  // Local state for text inputs — declared before any useEffect that references them
  const [localFirst,    setLocalFirst]    = useState(lead.contactFirstName || '')
  const [localLast,     setLocalLast]     = useState(lead.contactLastName  || '')
  const [localPipeline, setLocalPipeline] = useState(String(lead.pipelineValue || ''))
  const [localEmail,    setLocalEmail]    = useState(lead.email || contactInfo.email || '')
  const [localPhone,    setLocalPhone]    = useState(lead.phone || contactInfo.phone || '')

  // Refs for scroll preservation and textarea focus
  const drawerRef   = useRef(null)
  const scrollRef   = useRef(0)
  const textareaRef = useRef(null)

  // ESC key closes drawer — flush any unsaved text fields first
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') { saveAllDetails(); onClose() } }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [onClose, localFirst, localLast, localPipeline, localEmail, localPhone])

  // Save scroll position on every scroll
  useEffect(() => {
    const el = drawerRef.current
    if (!el) return
    const onScroll = () => { scrollRef.current = el.scrollTop }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [])

  // Restore scroll position after every render (prevents scroll-to-top on re-render)
  useLayoutEffect(() => {
    if (drawerRef.current && scrollRef.current > 0) drawerRef.current.scrollTop = scrollRef.current
  })

  // Re-sync local fields only when a different lead is opened
  const leadId = lead._id
  useEffect(() => {
    setLocalFirst(lead.contactFirstName || '')
    setLocalLast(lead.contactLastName   || '')
    setLocalPipeline(String(lead.pipelineValue || ''))
    const ci = getContactInfo(lead)
    setLocalEmail(lead.email || ci.email || '')
    setLocalPhone(lead.phone || ci.phone || '')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leadId])

  const set = (fields) => update(baseLead, fields)

  const saveNames = () => {
    const patch = {}
    if (localFirst !== (lead.contactFirstName || '')) patch.contactFirstName = localFirst
    if (localLast  !== (lead.contactLastName  || '')) patch.contactLastName  = localLast
    const full = [localFirst, localLast].filter(Boolean).join(' ')
    if (Object.keys(patch).length) {
      set({ ...patch, contact: full })
      forceUpdateContactInfo(lead, patch)
    }
  }
  const savePipeline = () => {
    const val = parseFloat(localPipeline) || 0
    if (val !== (lead.pipelineValue || 0)) set({ pipelineValue: val })
  }
  const saveEmail = () => {
    const v = localEmail.trim()
    if (v !== (lead.email || '')) {
      set({ email: v })
      forceUpdateContactInfo(lead, { email: v })
    }
  }
  const savePhone = () => {
    const v = localPhone.trim()
    if (v !== (lead.phone || '')) {
      set({ phone: v })
      forceUpdateContactInfo(lead, { phone: v })
    }
  }
  const saveAllDetails = () => { saveNames(); savePipeline(); saveEmail(); savePhone() }

  const namesChanged    = localFirst !== (lead.contactFirstName || '') || localLast !== (lead.contactLastName || '')
  const pipelineChanged = (parseFloat(localPipeline) || 0) !== (lead.pipelineValue || 0)
  const emailChanged    = localEmail.trim() !== (lead.email || '')
  const phoneChanged    = localPhone.trim() !== (lead.phone || '')
  const hasUnsaved      = namesChanged || pipelineChanged || emailChanged || phoneChanged

  const addNote = () => {
    if (!newNote.trim()) return
    const _nd = new Date()
    const ts = `${_nd.getDate()} ${MONTHS[_nd.getMonth()]} ${_nd.getFullYear()}`
    const entry = `[${ts}] ${newNote.trim()}`
    const current = lead.notes || ''
    set({ notes: current ? `${entry}\n\n${current}` : entry })
    setNewNote('')
    // Keep focus on textarea so user can keep typing without scroll jumping
    setTimeout(() => textareaRef.current?.focus(), 0)
  }

  const startEditNote = (i) => {
    const parts = (lead.notes || '').split('\n\n')
    const raw = parts[i] || ''
    // Edit only the body text, keep the [date] prefix intact
    const body = raw.startsWith('[') ? raw.replace(/^\[[^\]]+\]\s*/, '') : raw
    setEditingNoteIdx(i)
    setEditingNoteText(body)
  }

  const saveEditedNote = () => {
    if (editingNoteIdx === null) return
    const parts = (lead.notes || '').split('\n\n')
    const raw = parts[editingNoteIdx] || ''
    const prefix = raw.startsWith('[') ? raw.match(/^(\[[^\]]+\])\s*/)?.[1] + ' ' : ''
    parts[editingNoteIdx] = prefix + editingNoteText.trim()
    set({ notes: parts.join('\n\n') })
    setEditingNoteIdx(null)
    setEditingNoteText('')
  }

  const deleteNote = (i) => {
    const parts = (lead.notes || '').split('\n\n')
    parts.splice(i, 1)
    set({ notes: parts.join('\n\n') })
  }

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm overlay-enter" onClick={onClose} />
      <div ref={drawerRef} className="fixed top-0 right-0 bottom-0 z-50 w-full max-w-md overflow-y-auto scrollbar-thin flex flex-col drawer-enter"
        style={{
          background: 'linear-gradient(180deg,rgba(6,11,20,0.99) 0%,rgba(15,23,42,0.99) 100%)',
          borderLeft: '1px solid rgba(255,255,255,0.08)',
          boxShadow: '-16px 0 48px rgba(0,0,0,0.6)',
        }}>

        <div className="h-px flex-shrink-0" style={{ background: `linear-gradient(90deg,transparent,${s.color.dot},transparent)` }} />

        {/* Header */}
        <div className="px-5 py-4 flex-shrink-0" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white truncate">{lead.company}</h2>
                {lead._edited && (
                  <span className="text-[9px] font-bold px-1.5 py-px rounded-full flex-shrink-0"
                    style={{ background: 'rgba(14,165,233,0.15)', color: '#38bdf8', border: '1px solid rgba(14,165,233,0.25)' }}>
                    EDITED
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-400 mt-0.5">
                {[lead.contactFirstName, lead.contactLastName].filter(Boolean).join(' ') || lead.contact || '—'}
              </p>
              <p className="text-xs text-slate-600 mt-0.5">{lead.industry} · {lead.size} · Added {lead.dateAdded}</p>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              {onDelete && (
                <button onClick={onDelete}
                  className="w-8 h-8 flex items-center justify-center rounded-xl text-red-400 hover:text-red-300 flex-shrink-0"
                  style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)' }}
                  title="Delete lead">
                  🗑
                </button>
              )}
              <button onClick={() => { saveAllDetails(); onClose() }}
                className="w-8 h-8 flex items-center justify-center rounded-xl text-slate-400 hover:text-white flex-shrink-0"
                style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)' }}>
                ✕
              </button>
            </div>
          </div>
        </div>

        <div className="flex-1 px-5 py-5 space-y-6 overflow-y-auto scrollbar-thin">

          {/* ── Stage ── */}
          <Section title="Pipeline Stage">
            <div className="rounded-xl p-4" style={{ background: s.color.bg, border: `1px solid ${s.color.border}` }}>
              <div className="flex items-start justify-between gap-3 mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black px-2 py-0.5 rounded-lg"
                    style={{ background: s.color.dot + '33', color: s.color.dot }}>{s.num}</span>
                  <span className="text-sm font-bold" style={{ color: s.color.text }}>{s.name}</span>
                </div>
                <button onClick={() => setShowStageSelector(true)}
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg flex-shrink-0 transition-all hover:opacity-80"
                  style={{ background: 'rgba(255,255,255,0.1)', color: '#94a3b8', border: '1px solid rgba(255,255,255,0.12)' }}>
                  Change ✎
                </button>
              </div>
              <p className="text-xs text-slate-400">{s.desc}</p>
              <p className="text-xs mt-1.5 flex gap-1" style={{ color: s.color.dot }}>
                <span>→</span><span>{s.action}</span>
              </p>
            </div>
          </Section>

          {/* ── Key fields ── */}
          <Section title="Lead Details">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Contact First Name">
                <input value={localFirst}
                  onChange={e => setLocalFirst(e.target.value)}
                  onBlur={saveNames}
                  onKeyDown={e => e.key === 'Enter' && saveNames()}
                  style={{ ...inputStyle, borderColor: namesChanged ? 'rgba(14,165,233,0.45)' : undefined }}
                  placeholder="Priya" />
              </Field>
              <Field label="Contact Last Name">
                <input value={localLast}
                  onChange={e => setLocalLast(e.target.value)}
                  onBlur={saveNames}
                  onKeyDown={e => e.key === 'Enter' && saveNames()}
                  style={{ ...inputStyle, borderColor: namesChanged ? 'rgba(14,165,233,0.45)' : undefined }}
                  placeholder="Sharma" />
              </Field>
              <Field label="Pipeline Value (₹)">
                <input type="number" value={localPipeline}
                  onChange={e => setLocalPipeline(e.target.value)}
                  onBlur={savePipeline}
                  onKeyDown={e => e.key === 'Enter' && savePipeline()}
                  style={{ ...inputStyle, borderColor: pipelineChanged ? 'rgba(14,165,233,0.45)' : undefined }}
                  placeholder="e.g. 450000" />
              </Field>
              <Field label="Deal Status">
                <select value={lead.dealStatus || 'Active'}
                  onChange={e => set({ dealStatus: e.target.value })}
                  style={{ ...inputStyle }}>
                  {DEAL_STATUSES.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </Field>
              <Field label="Assigned To">
                <select value={lead.assignedTo || ''}
                  onChange={e => set({ assignedTo: e.target.value })}
                  style={{ ...inputStyle }}>
                  <option value="">Unassigned</option>
                  {TEAM_MEMBERS.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </Field>
              <Field label="Source">
                <div className="px-3 py-2 rounded-xl text-sm text-slate-400"
                  style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}>
                  {lead.source}
                </div>
              </Field>
              <Field label="Email">
                <input
                  type="email"
                  value={localEmail}
                  onChange={e => setLocalEmail(e.target.value)}
                  onBlur={saveEmail}
                  onKeyDown={e => e.key === 'Enter' && saveEmail()}
                  style={{ ...inputStyle, borderColor: emailChanged ? 'rgba(14,165,233,0.45)' : undefined }}
                  placeholder="contact@company.com"
                />
              </Field>
              <Field label="Phone">
                <input
                  type="tel"
                  value={localPhone}
                  onChange={e => setLocalPhone(e.target.value)}
                  onBlur={savePhone}
                  onKeyDown={e => e.key === 'Enter' && savePhone()}
                  style={{ ...inputStyle, borderColor: phoneChanged ? 'rgba(14,165,233,0.45)' : undefined }}
                  placeholder="+91 98765 43210"
                />
              </Field>
            </div>
            {/* Save button — appears when contact name or pipeline value have unsaved changes */}
            <button
              onClick={saveAllDetails}
              disabled={!hasUnsaved}
              className="w-full mt-1 py-2 rounded-xl text-xs font-bold transition-all"
              style={{
                background: hasUnsaved ? 'rgba(14,165,233,0.18)' : 'rgba(255,255,255,0.03)',
                border: `1px solid ${hasUnsaved ? 'rgba(14,165,233,0.4)' : 'rgba(255,255,255,0.06)'}`,
                color: hasUnsaved ? '#38bdf8' : '#334155',
                cursor: hasUnsaved ? 'pointer' : 'default',
              }}>
              {hasUnsaved ? '💾 Save Changes' : '✓ All changes saved'}
            </button>
          </Section>

          {/* ── Follow-up Date ── */}
          <Section title="Follow-up Date">
            <div className="rounded-xl p-4 space-y-3"
              style={{
                background: overdue ? 'rgba(239,68,68,0.08)' : soon ? 'rgba(245,158,11,0.08)' : 'rgba(255,255,255,0.03)',
                border: `1px solid ${overdue ? 'rgba(239,68,68,0.25)' : soon ? 'rgba(245,158,11,0.25)' : 'rgba(255,255,255,0.08)'}`,
              }}>
              {lead.followUpDate && (
                <div className="flex items-center gap-2 text-sm font-semibold"
                  style={{ color: overdue ? '#f87171' : soon ? '#fbbf24' : '#6ee7b7' }}>
                  {overdue ? '🔴 Overdue:' : soon ? '🟡 Due soon:' : '📅'}
                  {formatFollowUp(lead.followUpDate)}
                </div>
              )}
              <div className="flex items-center gap-2">
                <input type="date" value={lead.followUpDate || ''}
                  onChange={e => set({ followUpDate: e.target.value })}
                  style={{ ...inputStyle, flex: 1, colorScheme: 'dark' }} />
                {lead.followUpDate && (
                  <button onClick={() => set({ followUpDate: '' })}
                    className="text-xs text-slate-500 hover:text-red-400 transition-colors px-2 py-2 flex-shrink-0">
                    Clear
                  </button>
                )}
              </div>
            </div>
          </Section>

          {/* ── Activity checklist ── */}
          <Section title={`Activity Checklist — ${done}/7 done`}>
            <div className="rounded-xl overflow-hidden"
              style={{ border: '1px solid rgba(255,255,255,0.07)' }}>
              <div className="h-1 rounded-t-xl" style={{
                background: `linear-gradient(90deg, ${done === 7 ? '#10b981' : '#f59e0b'} ${(done/7)*100}%, rgba(15,23,42,0.7) ${(done/7)*100}%)`,
                boxShadow: done === 7 ? '0 0 8px rgba(16,185,129,0.5)' : '0 0 8px rgba(245,158,11,0.4)',
              }} />
              {ACTIVITIES.map((a, i) => (
                <div key={a.key}
                  className="activity-row flex items-center justify-between px-4 py-3"
                  style={{
                    borderBottom: i < ACTIVITIES.length - 1 ? '1px solid rgba(255,255,255,0.05)' : 'none',
                    background: lead[a.key] ? 'rgba(16,185,129,0.08)' : 'transparent',
                  }}>
                  <span className="text-sm transition-colors duration-150" style={{ color: lead[a.key] ? '#6ee7b7' : '#94a3b8' }}>
                    {a.label}
                  </span>
                  <Toggle value={!!lead[a.key]} onChange={v => set({ [a.key]: v })} />
                </div>
              ))}
            </div>
          </Section>

          {/* ── Notes ── */}
          <Section title="Notes">
            {/* Add new note */}
            <div className="rounded-xl p-3 space-y-2"
              style={{ background: 'rgba(14,165,233,0.06)', border: '1px solid rgba(14,165,233,0.15)' }}>
              <p className="text-[10px] text-sky-400 font-semibold uppercase tracking-wider">Add Note</p>
              <textarea
                ref={textareaRef}
                value={newNote}
                onChange={e => setNewNote(e.target.value)}
                placeholder="Type a note… (what happened, next steps, context)"
                rows={3}
                className="w-full resize-none focus:outline-none placeholder-slate-600 text-sm leading-relaxed scrollbar-thin"
                style={{ ...inputStyle, padding: '10px 12px', background: 'rgba(6,11,20,0.6)' }}
                onKeyDown={e => { if (e.key === 'Enter' && e.ctrlKey) addNote() }}
              />
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-slate-600">Ctrl+Enter to save</span>
                <button
                  onMouseDown={e => e.preventDefault()}
                  onClick={addNote}
                  disabled={!newNote.trim()}
                  className="text-xs font-semibold px-4 py-1.5 rounded-lg transition-all"
                  style={{
                    background: newNote.trim() ? 'rgba(14,165,233,0.2)' : 'rgba(255,255,255,0.04)',
                    color: newNote.trim() ? '#38bdf8' : '#475569',
                    border: `1px solid ${newNote.trim() ? 'rgba(14,165,233,0.3)' : 'rgba(255,255,255,0.06)'}`,
                    cursor: newNote.trim() ? 'pointer' : 'not-allowed',
                  }}>
                  + Add Note
                </button>
              </div>
            </div>

            {/* Existing notes */}
            {lead.notes ? (
              <div className="space-y-2">
                {lead.notes.split('\n\n').map((note, i) => (
                  <div key={i} className="rounded-xl px-4 py-3 text-sm leading-relaxed"
                    style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}>
                    {editingNoteIdx === i ? (
                      /* ── Inline edit mode ── */
                      <div className="space-y-2">
                        {note.startsWith('[') && (
                          <span className="text-[10px] font-bold text-slate-500 block">
                            {note.match(/\[([^\]]+)\]/)?.[1]}
                          </span>
                        )}
                        <textarea
                          autoFocus
                          value={editingNoteText}
                          onChange={e => setEditingNoteText(e.target.value)}
                          rows={3}
                          className="w-full resize-none focus:outline-none text-sm leading-relaxed scrollbar-thin text-slate-200"
                          style={{ background: 'rgba(6,11,20,0.7)', border: '1px solid rgba(14,165,233,0.35)', borderRadius: 8, padding: '8px 10px' }}
                          onKeyDown={e => { if (e.key === 'Enter' && e.ctrlKey) saveEditedNote() }}
                        />
                        <div className="flex items-center gap-2 justify-end">
                          <span className="text-[10px] text-slate-600">Ctrl+Enter to save</span>
                          <button
                            onMouseDown={e => e.preventDefault()}
                            onClick={() => { setEditingNoteIdx(null); setEditingNoteText('') }}
                            className="text-xs font-semibold px-3 py-1 rounded-lg"
                            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)', color: '#64748b', cursor: 'pointer' }}>
                            Cancel
                          </button>
                          <button
                            onMouseDown={e => e.preventDefault()}
                            onClick={saveEditedNote}
                            disabled={!editingNoteText.trim()}
                            className="text-xs font-semibold px-3 py-1 rounded-lg"
                            style={{
                              background: editingNoteText.trim() ? 'rgba(14,165,233,0.2)' : 'rgba(255,255,255,0.04)',
                              border: `1px solid ${editingNoteText.trim() ? 'rgba(14,165,233,0.3)' : 'rgba(255,255,255,0.06)'}`,
                              color: editingNoteText.trim() ? '#38bdf8' : '#475569',
                              cursor: editingNoteText.trim() ? 'pointer' : 'not-allowed',
                            }}>
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* ── Read mode ── */
                      <div className="flex items-start gap-2 group">
                        <div className="flex-1 min-w-0 text-slate-300">
                          {note.startsWith('[') ? (
                            <>
                              <span className="text-[10px] font-bold text-slate-500 block mb-1">
                                {note.match(/\[([^\]]+)\]/)?.[1]}
                              </span>
                              <span>{note.replace(/\[[^\]]+\]\s*/, '')}</span>
                            </>
                          ) : note}
                        </div>
                        <div className="flex items-center gap-1 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            onMouseDown={e => e.preventDefault()}
                            onClick={() => startEditNote(i)}
                            title="Edit note"
                            className="w-8 h-8 flex items-center justify-center rounded text-slate-500 hover:text-sky-400 transition-colors"
                            style={{ background: 'rgba(255,255,255,0.04)', fontSize: 11 }}>
                            ✏
                          </button>
                          <button
                            onMouseDown={e => e.preventDefault()}
                            onClick={() => deleteNote(i)}
                            title="Delete note"
                            className="w-8 h-8 flex items-center justify-center rounded text-slate-500 hover:text-red-400 transition-colors"
                            style={{ background: 'rgba(255,255,255,0.04)', fontSize: 11 }}>
                            🗑
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-600 text-center py-3">No notes yet — add one above</p>
            )}
          </Section>

          {/* ── Pipeline value display ── */}
          <div className="rounded-xl p-4 text-center"
            style={{ background: 'rgba(14,165,233,0.06)', border: '1px solid rgba(14,165,233,0.12)' }}>
            <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Pipeline Value</p>
            <p className="text-3xl font-bold" style={{ color: '#38bdf8', textShadow: '0 0 20px rgba(14,165,233,0.35)' }}>
              {formatPipeline(lead.pipelineValue)}
            </p>
          </div>

        </div>
      </div>

      {showStageSelector && (
        <StageSelector
          currentStage={lead.stage}
          onSelect={newStage => { set({ stage: newStage }); setShowStageSelector(false) }}
          onClose={() => setShowStageSelector(false)}
        />
      )}
    </>
  )
}

// ── Stage Badge ───────────────────────────────────────────────────────────
function StageBadge({ stageName, onClick }) {
  const s = getStageInfo(stageName)
  return (
    <button onClick={e => { e.stopPropagation(); onClick?.() }}
      className="flex items-center gap-1.5 rounded-full transition-all hover:opacity-80"
      style={{ background: s.color.bg, border: `1px solid ${s.color.border}`, padding: '3px 8px 3px 6px' }}
      title="Click to change stage">
      <span className="text-[9px] font-bold px-1 py-px rounded" style={{ background: s.color.dot + '33', color: s.color.dot }}>{s.num}</span>
      <span className="text-[10px] font-bold whitespace-nowrap" style={{ color: s.color.text }}>{s.short}</span>
      <span className="text-[9px]" style={{ color: s.color.dot }}>✎</span>
    </button>
  )
}

// ── Board Notes Popup ─────────────────────────────────────────────────────
function NotesPopup({ initialNotes, company, onSave, onClose }) {
  const [notes, setNotes]         = useState(initialNotes || '')
  const [newNote, setNewNote]     = useState('')
  const [editIdx, setEditIdx]     = useState(null)
  const [editText, setEditText]   = useState('')
  const textRef = useRef()

  // Sync if Supabase realtime updates the notes while popup is open (and user isn't mid-edit)
  useEffect(() => {
    if (editIdx === null && !newNote) setNotes(initialNotes || '')
  }, [initialNotes])

  const parts = notes ? notes.split('\n\n') : []

  const push = (updated) => { setNotes(updated); onSave(updated) }

  const addNote = () => {
    if (!newNote.trim()) return
    const d = new Date()
    const ts = `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
    const entry = `[${ts}] ${newNote.trim()}`
    push(notes ? `${entry}\n\n${notes}` : entry)
    setNewNote('')
    setTimeout(() => textRef.current?.focus(), 0)
  }

  const startEdit = (i) => {
    const raw = parts[i] || ''
    setEditIdx(i)
    setEditText(raw.startsWith('[') ? raw.replace(/^\[[^\]]+\]\s*/, '') : raw)
  }

  const saveEdit = () => {
    if (editIdx === null) return
    const raw = parts[editIdx] || ''
    const prefix = raw.startsWith('[') ? (raw.match(/^(\[[^\]]+\])\s*/)?.[1] + ' ') : ''
    const updated = [...parts]
    updated[editIdx] = prefix + editText.trim()
    push(updated.join('\n\n'))
    setEditIdx(null)
    setEditText('')
  }

  const deleteNote = (i) => {
    const updated = [...parts]
    updated.splice(i, 1)
    push(updated.join('\n\n'))
  }

  return (
    <>
      <div className="fixed inset-0 z-[60] overlay-enter" onClick={onClose} />
      <div className="fixed inset-0 z-[61] flex items-center justify-center p-4 pointer-events-none">
        <div
          className="w-full max-w-sm rounded-2xl flex flex-col pointer-events-auto modal-enter"
          style={{ background: 'rgba(6,11,20,0.99)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 24px 64px rgba(0,0,0,0.8)', maxHeight: '80vh' }}
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-4 py-3 flex items-center justify-between flex-shrink-0"
            style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
            <div>
              <p className="text-xs font-bold text-white">📝 Notes</p>
              <p className="text-[10px] text-slate-500 mt-0.5 truncate">{company}</p>
            </div>
            <button onClick={onClose}
              className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-500 hover:text-white transition-colors"
              style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)', fontSize: 13 }}>✕</button>
          </div>

          {/* Add note */}
          <div className="px-4 pt-3 pb-2 flex-shrink-0 space-y-2">
            <textarea
              ref={textRef}
              value={newNote}
              onChange={e => setNewNote(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && e.ctrlKey) addNote() }}
              placeholder="Add a note… (Ctrl+Enter to save)"
              rows={2}
              className="w-full resize-none focus:outline-none text-xs leading-relaxed placeholder-slate-600 scrollbar-thin text-slate-200"
              style={{ background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, padding: '8px 10px' }}
            />
            <button
              onMouseDown={e => e.preventDefault()}
              onClick={addNote}
              disabled={!newNote.trim()}
              className="w-full py-1.5 rounded-lg text-xs font-bold transition-all"
              style={{
                background: newNote.trim() ? 'rgba(14,165,233,0.2)' : 'rgba(255,255,255,0.04)',
                border: `1px solid ${newNote.trim() ? 'rgba(14,165,233,0.3)' : 'rgba(255,255,255,0.06)'}`,
                color: newNote.trim() ? '#38bdf8' : '#475569',
                cursor: newNote.trim() ? 'pointer' : 'not-allowed',
              }}>
              + Add Note
            </button>
          </div>

          {/* Notes list */}
          <div className="flex-1 overflow-y-auto scrollbar-thin px-4 pb-4 space-y-2">
            {parts.length === 0 && (
              <p className="text-[10px] text-slate-600 text-center py-2">No notes yet</p>
            )}
            {parts.map((note, i) => (
              <div key={i} className="rounded-xl px-3 py-2.5 text-xs leading-relaxed"
                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}>
                {editIdx === i ? (
                  <div className="space-y-2">
                    {note.startsWith('[') && (
                      <span className="text-[10px] font-bold text-slate-500 block">
                        {note.match(/\[([^\]]+)\]/)?.[1]}
                      </span>
                    )}
                    <textarea
                      autoFocus
                      value={editText}
                      onChange={e => setEditText(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter' && e.ctrlKey) saveEdit() }}
                      rows={3}
                      className="w-full resize-none focus:outline-none text-xs leading-relaxed scrollbar-thin text-slate-200"
                      style={{ background: 'rgba(6,11,20,0.7)', border: '1px solid rgba(14,165,233,0.35)', borderRadius: 6, padding: '6px 8px' }}
                    />
                    <div className="flex gap-2 justify-end">
                      <button onMouseDown={e => e.preventDefault()} onClick={() => { setEditIdx(null); setEditText('') }}
                        className="px-2.5 py-1 rounded-lg text-[10px] font-semibold"
                        style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)', color: '#64748b', cursor: 'pointer' }}>
                        Cancel
                      </button>
                      <button onMouseDown={e => e.preventDefault()} onClick={saveEdit} disabled={!editText.trim()}
                        className="px-2.5 py-1 rounded-lg text-[10px] font-semibold"
                        style={{
                          background: editText.trim() ? 'rgba(14,165,233,0.2)' : 'rgba(255,255,255,0.04)',
                          border: `1px solid ${editText.trim() ? 'rgba(14,165,233,0.3)' : 'rgba(255,255,255,0.06)'}`,
                          color: editText.trim() ? '#38bdf8' : '#475569',
                          cursor: editText.trim() ? 'pointer' : 'not-allowed',
                        }}>
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-1.5 group">
                    <div className="flex-1 min-w-0 text-slate-300">
                      {note.startsWith('[') ? (
                        <>
                          <span className="text-[10px] font-bold text-slate-500 block mb-0.5">
                            {note.match(/\[([^\]]+)\]/)?.[1]}
                          </span>
                          <span>{note.replace(/\[[^\]]+\]\s*/, '')}</span>
                        </>
                      ) : note}
                    </div>
                    <div className="flex gap-1 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onMouseDown={e => e.preventDefault()} onClick={() => startEdit(i)}
                        title="Edit" className="w-5 h-5 flex items-center justify-center rounded text-slate-500 hover:text-sky-400 transition-colors"
                        style={{ background: 'rgba(255,255,255,0.05)', fontSize: 10 }}>✏</button>
                      <button onMouseDown={e => e.preventDefault()} onClick={() => deleteNote(i)}
                        title="Delete" className="w-5 h-5 flex items-center justify-center rounded text-slate-500 hover:text-red-400 transition-colors"
                        style={{ background: 'rgba(255,255,255,0.05)', fontSize: 10 }}>🗑</button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}

// ── Kanban Card Quick Edit ────────────────────────────────────────────────
function CardQuickEdit({ lead, merged, update, onClose }) {
  const [localPipeline, setLocalPipeline] = useState(String(merged.pipelineValue || ''))
  const [localStatus,   setLocalStatus]   = useState(merged.dealStatus   || 'Active')
  const [localDate,     setLocalDate]     = useState(merged.followUpDate || '')
  const [localAssigned, setLocalAssigned] = useState(merged.assignedTo   || '')

  useEffect(() => {
    const h = e => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [onClose])

  const handleSave = () => {
    const changes = {}
    const pv = parseFloat(localPipeline) || 0
    if (pv !== (merged.pipelineValue || 0))          changes.pipelineValue = pv
    if (localStatus   !== (merged.dealStatus   || 'Active')) changes.dealStatus   = localStatus
    if (localDate     !== (merged.followUpDate || ''))       changes.followUpDate = localDate
    if (localAssigned !== (merged.assignedTo   || ''))       changes.assignedTo   = localAssigned
    if (Object.keys(changes).length) update(lead, changes)
    onClose()
  }

  const popupInput = { background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', outline: 'none', color: '#f1f5f9', borderRadius: 8, padding: '6px 10px', fontSize: 13, width: '100%' }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overlay-enter" style={{ background: 'rgba(0,0,0,0.55)' }} onClick={onClose}>
      <div onClick={e => e.stopPropagation()} className="modal-enter" style={{ background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 14, padding: 18, width: 256, boxShadow: '0 20px 60px rgba(0,0,0,0.6)' }}>
        <div className="flex items-center justify-between mb-3">
          <span style={{ fontWeight: 700, color: '#f1f5f9', fontSize: 14 }}>✎ Quick Edit</span>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#64748b', fontSize: 14, cursor: 'pointer', padding: '0 2px' }}>✕</button>
        </div>
        <p style={{ fontSize: 11, color: '#38bdf8', marginBottom: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{merged.company}</p>

        <label style={{ fontSize: 11, color: '#64748b', display: 'block', marginBottom: 4 }}>Pipeline Value (₹)</label>
        <input type="number" value={localPipeline} onChange={e => setLocalPipeline(e.target.value)} style={{ ...popupInput, marginBottom: 10 }} />

        <label style={{ fontSize: 11, color: '#64748b', display: 'block', marginBottom: 4 }}>Deal Status</label>
        <select value={localStatus} onChange={e => setLocalStatus(e.target.value)} style={{ ...popupInput, marginBottom: 10, background: '#1e293b' }}>
          {DEAL_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
        </select>

        <label style={{ fontSize: 11, color: '#64748b', display: 'block', marginBottom: 4 }}>Follow-up Date</label>
        <input type="date" value={localDate} onChange={e => setLocalDate(e.target.value)} style={{ ...popupInput, marginBottom: 10, colorScheme: 'dark' }} />

        <label style={{ fontSize: 11, color: '#64748b', display: 'block', marginBottom: 4 }}>Assigned To</label>
        <input type="text" value={localAssigned} onChange={e => setLocalAssigned(e.target.value)} placeholder="e.g. Arjun" style={{ ...popupInput, marginBottom: 14 }} />

        <div className="flex gap-2">
          <button onClick={handleSave} style={{ flex: 1, padding: '7px 0', borderRadius: 8, fontSize: 13, fontWeight: 700, background: 'rgba(14,165,233,0.18)', border: '1px solid rgba(14,165,233,0.45)', color: '#38bdf8', cursor: 'pointer' }}>
            💾 Save
          </button>
          <button onClick={onClose} style={{ padding: '7px 12px', borderRadius: 8, fontSize: 13, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: '#64748b', cursor: 'pointer' }}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Kanban Card ───────────────────────────────────────────────────────────
function KanbanCard({ lead, getMerged, update, onOpen, selectedIds, toggleSelect }) {
  const d = getMerged(lead)
  const s = getStageInfo(d.stage)
  const overdue   = isOverdue(d.followUpDate)
  const soon      = isDueSoon(d.followUpDate)
  const done      = ACTIVITIES.filter(a => d[a.key]).length
  const isSelected = lead._source === 'db' && selectedIds?.has(lead._id)
  const [showStage,     setShowStage]     = useState(false)
  const [showNotes,     setShowNotes]     = useState(false)
  const [showQuickEdit, setShowQuickEdit] = useState(false)

  return (
    <>
      <div onClick={() => onOpen(lead)}
        className="relative rounded-xl p-3.5 cursor-pointer mb-2.5 transition-all duration-200 group/card"
        style={{ background: 'linear-gradient(135deg,rgba(15,23,42,0.9),rgba(30,41,59,0.7))', border: isSelected ? '1px solid rgba(239,68,68,0.45)' : '1px solid rgba(255,255,255,0.07)', boxShadow: '0 2px 12px rgba(0,0,0,0.3)' }}
        onMouseEnter={e => { e.currentTarget.style.transform='translateY(-2px)'; if (!isSelected) e.currentTarget.style.borderColor='rgba(14,165,233,0.25)' }}
        onMouseLeave={e => { e.currentTarget.style.transform='translateY(0)'; e.currentTarget.style.borderColor=isSelected?'rgba(239,68,68,0.45)':'rgba(255,255,255,0.07)' }}
      >
        {lead._source === 'db' && (
          <div className="absolute top-2 right-2 z-10" onClick={e => { e.stopPropagation(); toggleSelect?.(lead._id, e) }}>
            <input type="checkbox" readOnly checked={isSelected}
              className="cursor-pointer w-3.5 h-3.5" style={{ accentColor: '#ef4444' }} />
          </div>
        )}
        <div className={`flex items-start justify-between gap-2 mb-1.5 ${lead._source === 'db' ? 'pr-5' : ''}`}>
          <p className="font-semibold text-white text-sm leading-tight truncate">{d.company}</p>
          <span className="text-xs font-bold flex-shrink-0" style={{ color: '#38bdf8' }}>{formatPipeline(d.pipelineValue)}</span>
        </div>
        <p className="text-xs text-slate-500 mb-3 truncate">
          {[d.contactFirstName, d.contactLastName].filter(Boolean).join(' ') || d.contact || '—'}
        </p>
        <div className="flex items-center justify-between">
          <button onClick={e => { e.stopPropagation(); setShowStage(true) }}
            className="flex items-center gap-1 rounded-full px-2 py-0.5 hover:opacity-80 transition-all"
            style={{ background: s.color.bg, border: `1px solid ${s.color.border}` }}>
            <span className="text-[9px] font-bold" style={{ color: s.color.dot }}>{s.num}</span>
            <span className="text-[9px]" style={{ color: s.color.text }}>✎</span>
          </button>
          <div className="flex gap-0.5 items-center">
            {ACTIVITIES.slice(0, 4).map((a, i) => (
              <span key={i} className="w-1.5 h-1.5 rounded-full" style={{ background: d[a.key] ? '#10b981' : '#1e293b' }} />
            ))}
            <span className="text-[9px] text-slate-600 ml-1">{done}/7</span>
          </div>
        </div>
        {d.followUpDate && (
          <div className="mt-2 text-[10px] font-semibold rounded-lg px-2 py-1"
            style={{ background: overdue ? 'rgba(239,68,68,0.12)' : soon ? 'rgba(245,158,11,0.1)' : 'rgba(16,185,129,0.08)', color: overdue ? '#f87171' : soon ? '#fbbf24' : '#6ee7b7' }}>
            {overdue ? '⚠ Overdue ·' : '📅'} {formatDate(d.followUpDate)}
          </div>
        )}
        <div className="mt-1.5 flex items-center justify-between gap-1 group/notes">
          {d.notes
            ? <p className="text-[10px] text-slate-600 truncate flex-1">📝 {d.notes.split('\n\n')[0].replace(/\[[^\]]+\]\s*/,'')}</p>
            : <p className="text-[10px] text-slate-700 flex-1">📝 No notes</p>
          }
          <button
            onClick={e => { e.stopPropagation(); setShowNotes(true) }}
            className="flex-shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded opacity-0 group-hover/notes:opacity-100 transition-opacity hover:text-sky-400"
            style={{ background: 'rgba(14,165,233,0.1)', border: '1px solid rgba(14,165,233,0.2)', color: '#38bdf8' }}
            title="Edit notes">
            ✏
          </button>
        </div>
        <div className="mt-2 flex justify-end opacity-0 group-hover/card:opacity-100 transition-opacity">
          <button
            onClick={e => { e.stopPropagation(); setShowQuickEdit(true) }}
            className="text-[10px] font-semibold px-2 py-0.5 rounded hover:text-sky-300 transition-colors"
            style={{ background: 'rgba(14,165,233,0.08)', border: '1px solid rgba(14,165,233,0.2)', color: '#38bdf8' }}
            title="Edit pipeline value, status, date, assigned to">
            ✎ Edit Fields
          </button>
        </div>
      </div>
      {showStage && (
        <StageSelector
          currentStage={d.stage}
          onSelect={ns => { update(lead, { stage: ns }); setShowStage(false) }}
          onClose={() => setShowStage(false)}
        />
      )}
      {showNotes && (
        <NotesPopup
          initialNotes={d.notes}
          company={d.company}
          onSave={notes => update(lead, { notes })}
          onClose={() => setShowNotes(false)}
        />
      )}
      {showQuickEdit && (
        <CardQuickEdit
          lead={lead}
          merged={d}
          update={update}
          onClose={() => setShowQuickEdit(false)}
        />
      )}
    </>
  )
}

// ── Kanban Column ─────────────────────────────────────────────────────────
function KanbanColumn({ stage, leads, getMerged, update, onOpen, selectedIds, toggleSelect }) {
  const mergedLeads = useMemo(() => leads.map(l => getMerged(l)), [leads, getMerged])
  const total   = mergedLeads.reduce((s, l) => s + (l.pipelineValue || 0), 0)
  const overdue = mergedLeads.filter(l => isOverdue(l.followUpDate)).length

  return (
    <div className="flex-shrink-0 w-60 flex flex-col rounded-2xl overflow-hidden"
      style={{ background: 'rgba(15,23,42,0.5)', border: '1px solid rgba(255,255,255,0.06)' }}>
      <div className="px-3 py-3 flex-shrink-0" style={{ background: stage.color.bg, borderBottom: `1px solid ${stage.color.border}` }}>
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-black px-1.5 py-0.5 rounded" style={{ background: stage.color.dot+'33', color: stage.color.dot }}>{stage.num}</span>
            <span className="text-[11px] font-bold truncate" style={{ color: stage.color.text }}>{stage.short}</span>
          </div>
          <span className="text-[10px] font-bold rounded-full px-1.5 py-0.5" style={{ background: 'rgba(255,255,255,0.08)', color: '#94a3b8' }}>{leads.length}</span>
        </div>
        <p className="text-[11px] font-semibold" style={{ color: stage.color.dot }}>
          {formatPipeline(total)}{overdue > 0 && <span className="ml-2 text-red-400">· {overdue} overdue</span>}
        </p>
      </div>
      <div className="flex-1 overflow-y-auto scrollbar-thin p-2" style={{ minHeight: 80, maxHeight: 'calc(100vh - 300px)' }}>
        {leads.length === 0
          ? <p className="text-[11px] text-slate-600 text-center py-6">No leads</p>
          : leads.map(l => <KanbanCard key={l._id || l.company} lead={l} getMerged={getMerged} update={update} onOpen={onOpen} selectedIds={selectedIds} toggleSelect={toggleSelect} />)
        }
      </div>
    </div>
  )
}

// ── Sequences / Cadence view ──────────────────────────────────────────────
function SequencesView({ leads, getMerged, onOpen, selectedIds, toggleSelect }) {
  const seqGlass = { background: 'linear-gradient(135deg,rgba(15,23,42,0.85) 0%,rgba(30,41,59,0.65) 100%)', backdropFilter: 'blur(20px)', border: '1px solid rgba(255,255,255,0.07)', boxShadow: '0 4px 24px rgba(0,0,0,0.3)' }

  if (leads.length === 0) return (
    <div className="rounded-2xl p-12 text-center text-slate-500" style={seqGlass}>No leads match filters</div>
  )

  return (
    <div className="rounded-2xl overflow-hidden" style={seqGlass}>
      {/* Column headers */}
      <div className="flex items-center gap-4 px-5 py-2.5"
        style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', background: 'rgba(15,23,42,0.6)' }}>
        <span className="w-5 flex-shrink-0" />
        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500 w-36 flex-shrink-0">Lead</span>
        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500 hidden sm:block w-32 flex-shrink-0">Stage</span>
        <div className="flex-1 flex justify-center">
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Outreach Steps</span>
        </div>
        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500 hidden lg:block w-20 text-right flex-shrink-0">Progress</span>
        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500 hidden md:block w-24 text-right flex-shrink-0">Follow-up</span>
      </div>

      {leads.map((l, i) => {
        const d = getMerged(l)
        const overdue    = isOverdue(d.followUpDate)
        const soon       = isDueSoon(d.followUpDate)
        const doneCount  = ACTIVITIES.filter(a => d[a.key]).length
        const nextIdx    = ACTIVITIES.findIndex(a => !d[a.key])
        const s          = getStageInfo(d.stage)

        return (
          <div key={l._id || `${l.company}-${l.dateAdded}`} onClick={() => onOpen(l)}
            className="flex items-center gap-4 px-5 py-3.5 cursor-pointer transition-colors"
            style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.015)' }}
            onMouseEnter={e => e.currentTarget.style.background = 'rgba(14,165,233,0.05)'}
            onMouseLeave={e => e.currentTarget.style.background = i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.015)'}
          >
            {/* Checkbox */}
            <div className="w-5 flex-shrink-0" onClick={e => e.stopPropagation()}>
              {l._source === 'db' && (
                <input type="checkbox" checked={selectedIds?.has(l._id) || false}
                  onChange={e => toggleSelect?.(l._id, e)}
                  className="cursor-pointer" style={{ accentColor: '#ef4444' }} />
              )}
            </div>
            {/* Company */}
            <div className="min-w-0 w-36 flex-shrink-0">
              <p className="text-sm font-semibold text-white truncate">{d.company}</p>
              <p className="text-xs text-slate-500 truncate">{d.contact}</p>
            </div>

            {/* Stage */}
            <div className="flex-shrink-0 w-32 hidden sm:block">
              <span className="flex items-center gap-1 text-[9px] font-bold px-2 py-1 rounded-full w-fit"
                style={{ background: s.color.bg, border: `1px solid ${s.color.border}`, color: s.color.text }}>
                <span style={{ color: s.color.dot }}>{s.num}</span> {s.short}
              </span>
            </div>

            {/* Step dots */}
            <div className="flex items-end gap-2 flex-1 justify-center">
              {ACTIVITIES.map((a, ai) => {
                const done   = !!d[a.key]
                const isNext = ai === nextIdx
                return (
                  <div key={a.key} className="flex flex-col items-center gap-1">
                    <div className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0 transition-all"
                      style={{
                        background: done ? 'rgba(16,185,129,0.2)' : isNext ? 'rgba(14,165,233,0.18)' : 'rgba(30,41,59,0.5)',
                        border: done ? '1.5px solid #10b981' : isNext ? '1.5px solid #0ea5e9' : '1.5px solid rgba(255,255,255,0.07)',
                        color: done ? '#10b981' : isNext ? '#0ea5e9' : '#334155',
                        boxShadow: isNext ? '0 0 8px rgba(14,165,233,0.35)' : done ? '0 0 6px rgba(16,185,129,0.2)' : 'none',
                      }}>
                      {done ? '✓' : ai + 1}
                    </div>
                    <span className="text-[8px] text-slate-600 text-center leading-tight hidden sm:block" style={{ maxWidth: 36 }}>
                      {a.label.split(' ')[0]}
                    </span>
                  </div>
                )
              })}
            </div>

            {/* Progress */}
            <div className="flex-shrink-0 w-20 hidden lg:block">
              <div className="flex justify-between text-[10px] text-slate-500 mb-1">
                <span>{doneCount}/7</span>
                <span>{Math.round((doneCount / 7) * 100)}%</span>
              </div>
              <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(15,23,42,0.7)' }}>
                <div className="h-full rounded-full" style={{
                  width: `${(doneCount / 7) * 100}%`,
                  background: doneCount === 7 ? '#10b981' : doneCount >= 4 ? '#0ea5e9' : '#f59e0b',
                  boxShadow: doneCount === 7 ? '0 0 6px rgba(16,185,129,0.5)' : 'none',
                }} />
              </div>
            </div>

            {/* Follow-up */}
            <div className="flex-shrink-0 w-24 text-right hidden md:block">
              {d.followUpDate
                ? <span className="text-xs font-semibold" style={{ color: overdue ? '#f87171' : soon ? '#fbbf24' : '#6ee7b7' }}>
                    {overdue ? '⚠ ' : ''}{formatDate(d.followUpDate)}
                  </span>
                : <span className="text-slate-600 text-xs">—</span>}
            </div>

          </div>
        )
      })}

      <p className="text-xs text-slate-600 text-center py-2">
        <span style={{ color: '#10b981' }}>✓</span> = done ·
        <span className="mx-1.5" style={{ color: '#0ea5e9' }}>●</span> = next step ·
        Click any row to edit
      </p>
    </div>
  )
}

// ── Add Lead Modal ────────────────────────────────────────────────────────
function AddLeadModal({ onAdd, onClose }) {
  const today = new Date().toISOString().slice(0, 10)
  const [form, setForm] = useState({
    dateAdded: today, company: '', contactFirstName: '', contactLastName: '', contact: '', industry: '', size: '', source: '',
    stage: STAGES[0].name, pipelineValue: '', dealStatus: 'Active', assignedTo: '', notes: '',
  })
  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }))
  const canSubmit = form.company.trim()

  const submit = () => {
    if (!canSubmit) return
    const contact = [form.contactFirstName, form.contactLastName].filter(Boolean).join(' ') || form.contact
    onAdd({
      ...form,
      contact,
      pipelineValue: parseFloat(form.pipelineValue) || 0,
      _source: 'csv',
      emailSent: false, linkedinInvite: false, emailReplied: false,
      linkedinAccepted: false, discoveryCall: false, qualifiedOpp: false, proposalSent: false,
    })
    onClose()
  }

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm overlay-enter" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
        <div className="relative w-full max-w-lg rounded-2xl overflow-hidden modal-enter" onClick={e => e.stopPropagation()}
          style={{ background: 'rgba(6,11,20,0.99)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 24px 64px rgba(0,0,0,0.8)' }}>
          <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg,transparent,rgba(14,165,233,0.6),transparent)' }} />

          <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
            <div>
              <h3 className="text-sm font-bold text-white">Add New Lead</h3>
              <p className="text-xs text-slate-500 mt-0.5">Saved locally · no spreadsheet needed</p>
            </div>
            <button onClick={onClose} className="text-slate-500 hover:text-white text-lg leading-none">✕</button>
          </div>

          <div className="p-5 space-y-4 max-h-[65vh] overflow-y-auto scrollbar-thin">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Company Name *">
                <input value={form.company} onChange={set('company')} style={inputStyle} placeholder="Acme Bio Labs" autoFocus />
              </Field>
              <Field label="Contact First Name">
                <input value={form.contactFirstName} onChange={set('contactFirstName')} style={inputStyle} placeholder="Priya" />
              </Field>
              <Field label="Contact Last Name">
                <input value={form.contactLastName} onChange={set('contactLastName')} style={inputStyle} placeholder="Sharma" />
              </Field>
              <Field label="Date Added">
                <input type="date" value={form.dateAdded} onChange={set('dateAdded')} style={{ ...inputStyle, colorScheme: 'dark' }} />
              </Field>
              <Field label="Source">
                <select value={form.source} onChange={set('source')} style={inputStyle}>
                  <option value="">Select source</option>
                  {SOURCES.filter(s => s !== 'All').map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="Industry">
                <select value={form.industry} onChange={set('industry')} style={inputStyle}>
                  <option value="">Select industry</option>
                  {INDUSTRIES.filter(i => i !== 'All').map(i => <option key={i} value={i}>{i}</option>)}
                </select>
              </Field>
              <Field label="Company Size">
                <select value={form.size} onChange={set('size')} style={inputStyle}>
                  <option value="">Select size</option>
                  {SIZES.filter(s => s !== 'All').map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="Pipeline Value (₹)">
                <input type="number" value={form.pipelineValue} onChange={set('pipelineValue')} style={inputStyle} placeholder="e.g. 450000" />
              </Field>
              <Field label="Deal Status">
                <select value={form.dealStatus} onChange={set('dealStatus')} style={inputStyle}>
                  {DEAL_STATUSES.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </Field>
              <Field label="Assigned To">
                <select value={form.assignedTo} onChange={set('assignedTo')} style={inputStyle}>
                  <option value="">Unassigned</option>
                  {TEAM_MEMBERS.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </Field>
              <Field label="Stage">
                <select value={form.stage} onChange={set('stage')} style={inputStyle}>
                  {STAGES.map(s => <option key={s.num} value={s.name}>{s.num} · {s.short}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Notes">
              <textarea value={form.notes} onChange={set('notes')} rows={3}
                style={{ ...inputStyle, resize: 'none' }}
                placeholder="Initial context, how they were found, etc." />
            </Field>
          </div>

          <div className="px-5 py-4 flex justify-end gap-2" style={{ borderTop: '1px solid rgba(255,255,255,0.07)' }}>
            <button onClick={onClose} className="text-xs px-4 py-2 rounded-xl text-slate-400"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}>
              Cancel
            </button>
            <button onClick={submit} disabled={!canSubmit}
              className="text-xs font-semibold px-5 py-2 rounded-xl transition-all"
              style={{
                background: canSubmit ? 'linear-gradient(135deg,rgba(14,165,233,0.3),rgba(16,185,129,0.2))' : 'rgba(255,255,255,0.05)',
                border: `1px solid ${canSubmit ? 'rgba(14,165,233,0.4)' : 'rgba(255,255,255,0.08)'}`,
                color: canSubmit ? '#38bdf8' : '#475569',
                cursor: canSubmit ? 'pointer' : 'not-allowed',
              }}>
              + Add Lead
            </button>
          </div>
        </div>
      </div>
    </>
  )
}

// ── Filters ───────────────────────────────────────────────────────────────
const INDUSTRIES = ['All','Pharma','Biotech','AgriScience','MedTech','Research Institutes','CROs']
const SOURCES    = ['All','Contact','LinkedIn','Referral','Cold Email','Inbound','Conference']
const SIZES      = ['All','1-50','51-200','201-500','500+']
const Sel = ({ value, onChange, options, label }) => (
  <select value={value} onChange={e => onChange(e.target.value)} aria-label={label}
    style={{ background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(255,255,255,0.08)', color: '#cbd5e1', fontSize: 13, borderRadius: 10, padding: '7px 12px', outline: 'none', cursor: 'pointer' }}>
    {options.map(o => <option key={o} value={o}>{o}</option>)}
  </select>
)

// ── Import History Modal ──────────────────────────────────────────────────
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
                  <p className="text-xs text-slate-500 mt-0.5">{b.item_count} lead{b.item_count !== 1 ? 's' : ''} · {timeAgo(b.created_at)}</p>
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

// ── Main component ────────────────────────────────────────────────────────
export default function LeadTable({ leads, dbLeads = [], addLead, updateLead, deleteLead, bulkAddLeads, getOverrideMerged, updateOverride }) {
  const { importBatches, undoneBatchIds, undoImportBatch } = useCrmContext()
  const [viewMode,    setViewMode]    = useState('table')
  const [industry,    setIndustry]    = useState('All')
  const [source,      setSource]      = useState('All')
  const [stageFilter, setStageFilter] = useState('All')
  const [size,        setSize]        = useState('All')
  const [search,      setSearch]      = useState('')
  const [openLead,    setOpenLead]    = useState(null)
  const [showOverdue, setShowOverdue] = useState(false)
  const [stagePicker, setStagePicker] = useState(null)
  const [showImport,  setShowImport]  = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [undoingId,   setUndoingId]   = useState(null)
  const [showAddLead,     setShowAddLead]     = useState(false)
  const [selectedIds,     setSelectedIds]     = useState(new Set())
  const [bulkDeleting,    setBulkDeleting]     = useState(false)
  const [showFollowUpBar, setShowFollowUpBar] = useState(true)

  const leadBatches = useMemo(
    () => (importBatches || []).filter(b => b.type === 'leads'),
    [importBatches]
  )

  useEffect(() => { setSelectedIds(new Set()) }, [viewMode])

  const toggleSelect = (id, e) => {
    e?.stopPropagation()
    setSelectedIds(prev => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next })
  }

  // DB leads are canonical (no overrides); sheet leads use Supabase overrides
  const getMerged = useCallback(
    (lead) => lead._source === 'db' ? lead : (getOverrideMerged ? getOverrideMerged(lead) : lead),
    [getOverrideMerged]
  )
  const update = useCallback((lead, fields) => {
    if (lead._source === 'db') { updateLead && updateLead(lead._id, fields) }
    else { updateOverride && updateOverride(lead, fields) }
  }, [updateLead, updateOverride])

  const allLeads = useMemo(() => [...dbLeads, ...leads], [leads, dbLeads])

  // Always resolve openLead from the latest allLeads so the drawer reflects updates immediately
  const resolvedOpenLead = useMemo(() => {
    if (!openLead) return null
    if (openLead._source === 'db') return allLeads.find(l => l._id === openLead._id) || openLead
    return openLead
  }, [openLead, allLeads])

  const overdueCount    = useMemo(() => allLeads.filter(l => isOverdue(getMerged(l).followUpDate)).length, [allLeads, getMerged])
  const dueTodayLeads   = useMemo(() => allLeads.filter(l => isDueToday(getMerged(l).followUpDate)), [allLeads, getMerged])
  const overdueLeads    = useMemo(() => allLeads.filter(l => isOverdue(getMerged(l).followUpDate)), [allLeads, getMerged])

  const filtered = useMemo(() => {
    return allLeads.filter(l => {
      const d = getMerged(l)
      if (industry    !== 'All' && l.industry !== industry)       return false
      if (source      !== 'All' && l.source   !== source)         return false
      if (stageFilter !== 'All' && d.stage    !== stageFilter)    return false
      if (size        !== 'All' && l.size     !== size)           return false
      if (showOverdue && !isOverdue(d.followUpDate))              return false
      if (search) {
        const q = search.toLowerCase()
        const contactName = [l.contactFirstName, l.contactLastName, l.contact].filter(Boolean).join(' ')
        if (!l.company.toLowerCase().includes(q) && !contactName.toLowerCase().includes(q)) return false
      }
      return true
    })
  }, [allLeads, getMerged, industry, source, stageFilter, size, search, showOverdue])

  const filteredDbLeads = useMemo(() => filtered.filter(l => l._source === 'db'), [filtered])
  const allDbSelected = filteredDbLeads.length > 0 && filteredDbLeads.every(l => selectedIds.has(l._id))
  const toggleSelectAll = () => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (allDbSelected) { filteredDbLeads.forEach(l => next.delete(l._id)) }
      else { filteredDbLeads.forEach(l => next.add(l._id)) }
      return next
    })
  }
  const handleBulkDelete = async () => {
    if (bulkDeleting) return // guard against a double-click firing two overlapping delete batches
    const ids = [...selectedIds]
    if (!ids.length) return
    if (!window.confirm(`Delete ${ids.length} lead${ids.length === 1 ? '' : 's'}? This cannot be undone.`)) return
    setBulkDeleting(true)
    try {
      const results = await Promise.allSettled(ids.map(id => deleteLead(id)))
      const failed = results.filter(r => r.status === 'rejected' || r.value).length
      if (failed) window.alert(`${ids.length - failed} of ${ids.length} leads deleted. ${failed} failed — please retry those.`)
      if (openLead?._id && ids.includes(openLead._id)) setOpenLead(null)
      setSelectedIds(new Set())
    } finally {
      setBulkDeleting(false)
    }
  }

  const handleExport = () => {
    const headers = ['Date','Company','Contact First Name','Contact Last Name','Contact','Industry','Size','Source','Stage',
      'Email','LI Invite','Replied','LI Accepted','Discovery','Qual Opp',
      'Proposal','Pipeline','Follow-up','Deal Status','Assigned To','Notes']
    const rows = filtered.map(l => {
      const d = getMerged(l)
      return [l.dateAdded, l.company, l.contactFirstName, l.contactLastName, [l.contactFirstName, l.contactLastName].filter(Boolean).join(' ') || l.contact, l.industry, l.size, l.source, d.stage,
        d.emailSent?'Yes':'No', d.linkedinInvite?'Yes':'No', d.emailReplied?'Yes':'No',
        d.linkedinAccepted?'Yes':'No', d.discoveryCall?'Yes':'No', d.qualifiedOpp?'Yes':'No',
        d.proposalSent?'Yes':'No', formatPipeline(d.pipelineValue),
        d.followUpDate||'', d.dealStatus||'', d.assignedTo||'', (d.notes||'').replace(/\n/g,' ')]
    })
    exportToCsv([headers, ...rows], 'scirio-leads.csv')
  }

  const glass = { background: 'linear-gradient(135deg,rgba(15,23,42,0.85) 0%,rgba(30,41,59,0.65) 100%)', backdropFilter: 'blur(20px)', border: '1px solid rgba(255,255,255,0.07)', boxShadow: '0 4px 24px rgba(0,0,0,0.3)' }

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="rounded-2xl p-4" style={glass}>
        <div className="flex flex-wrap gap-3 items-center">
          <div className="flex rounded-xl overflow-hidden flex-shrink-0"
            style={{ border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(15,23,42,0.7)' }}>
            {[{k:'table',l:'☰ Table'},{k:'board',l:'⊞ Board'},{k:'sequences',l:'◉ Cadence'}].map(v => (
              <button key={v.k} onClick={() => setViewMode(v.k)}
                className="px-3 py-2 text-xs font-semibold transition-all"
                style={{
                  background: viewMode===v.k ? 'linear-gradient(135deg,rgba(14,165,233,0.25),rgba(16,185,129,0.15))' : 'transparent',
                  color: viewMode===v.k ? '#38bdf8' : '#64748b',
                  borderRight: '1px solid rgba(255,255,255,0.06)',
                }}>{v.l}</button>
            ))}
          </div>
          <Sel value={industry} onChange={setIndustry} options={INDUSTRIES} label="Industry" />
          <Sel value={source}   onChange={setSource}   options={SOURCES}    label="Source" />
          <Sel value={size}     onChange={setSize}     options={SIZES}      label="Size" />
          <select value={stageFilter} onChange={e => setStageFilter(e.target.value)}
            style={{ background:'rgba(15,23,42,0.8)', border:'1px solid rgba(255,255,255,0.08)', color:'#cbd5e1', fontSize:13, borderRadius:10, padding:'7px 12px', outline:'none', cursor:'pointer', maxWidth:180 }}>
            <option value="All">All Stages</option>
            {STAGES.map(s => <option key={s.num} value={s.name}>{s.num} · {s.short}</option>)}
          </select>
          <button onClick={() => setShowOverdue(o => !o)}
            className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl transition-all"
            style={{ background: showOverdue?'rgba(239,68,68,0.15)':'rgba(15,23,42,0.8)', border:`1px solid ${showOverdue?'rgba(239,68,68,0.35)':'rgba(255,255,255,0.08)'}`, color: showOverdue?'#f87171':'#64748b' }}>
            {overdueCount>0 && <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse" />}
            ⚠ Overdue {overdueCount>0&&`(${overdueCount})`}
          </button>
          <div className="relative flex-1 min-w-[160px]">
            <input type="text" placeholder="Search…" value={search} onChange={e => setSearch(e.target.value)}
              className="w-full text-sm rounded-xl px-3 py-2 pl-8 focus:outline-none placeholder-slate-600"
              style={{ background:'rgba(15,23,42,0.8)', border:'1px solid rgba(255,255,255,0.08)', color:'#cbd5e1' }} />
            <span className="absolute left-2.5 top-2.5 text-slate-500 text-sm">🔍</span>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button onClick={() => setShowAddLead(true)}
              className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg whitespace-nowrap flex-shrink-0"
              style={{ background: 'linear-gradient(135deg,rgba(14,165,233,0.2),rgba(16,185,129,0.12))', border: '1px solid rgba(14,165,233,0.35)', color: '#38bdf8' }}>
              + Add Lead
            </button>
            <button onClick={() => setShowImport(true)}
              className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg whitespace-nowrap flex-shrink-0"
              style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.2)', color: '#10b981' }}>
              ⬆ Import CSV
            </button>
            {leadBatches.length > 0 && (
              <button onClick={() => setShowHistory(true)}
                className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg whitespace-nowrap flex-shrink-0"
                style={{ background: 'rgba(168,85,247,0.1)', border: '1px solid rgba(168,85,247,0.25)', color: '#c084fc' }}>
                🕘 Import History ({leadBatches.length})
              </button>
            )}
            <span className="text-xs text-slate-400 whitespace-nowrap"><span className="text-sky-400 font-semibold">{filtered.length}</span> / {allLeads.length}</span>
            <button onClick={handleExport} className="text-xs font-semibold px-3 py-1.5 rounded-lg whitespace-nowrap flex-shrink-0"
              style={{ background:'rgba(14,165,233,0.12)', border:'1px solid rgba(14,165,233,0.25)', color:'#38bdf8' }}>
              ↓ CSV
            </button>
          </div>
        </div>
      </div>

      {/* DB leads count banner */}
      {dbLeads.length > 0 && (
        <div className="relative overflow-hidden rounded-2xl px-5 py-3 flex items-center gap-3"
          style={{
            background: 'linear-gradient(135deg,rgba(14,165,233,0.08) 0%,rgba(16,185,129,0.06) 100%)',
            border: '1px solid rgba(14,165,233,0.2)',
          }}>
          <span className="text-base flex-shrink-0">☁</span>
          <p className="text-xs text-slate-300">
            <span className="font-bold text-sky-400">{dbLeads.length}</span> team-added leads synced from Supabase · visible to all team members
          </p>
        </div>
      )}

      {/* Follow-up notification bar */}
      {showFollowUpBar && (dueTodayLeads.length > 0 || overdueLeads.length > 0) && (
        <div className="rounded-2xl px-4 py-3 space-y-2"
          style={{ background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.22)' }}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 space-y-2">
              {dueTodayLeads.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-amber-400 flex-shrink-0">
                    📅 Follow-up due today ({dueTodayLeads.length}):
                  </span>
                  {dueTodayLeads.slice(0, 6).map((l) => (
                    <button key={l._id || l.company} onClick={() => setOpenLead(l)}
                      className="text-xs font-semibold px-2 py-0.5 rounded-md transition-all hover:opacity-80"
                      style={{ background: 'rgba(245,158,11,0.15)', border: '1px solid rgba(245,158,11,0.3)', color: '#fde68a' }}>
                      {getMerged(l).company}
                    </button>
                  ))}
                  {dueTodayLeads.length > 6 && (
                    <span className="text-xs text-slate-500">+{dueTodayLeads.length - 6} more</span>
                  )}
                </div>
              )}
              {overdueLeads.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-red-400 flex-shrink-0">
                    ⚠ Overdue ({overdueLeads.length}):
                  </span>
                  {overdueLeads.slice(0, 6).map((l) => (
                    <button key={l._id || l.company} onClick={() => setOpenLead(l)}
                      className="text-xs font-semibold px-2 py-0.5 rounded-md transition-all hover:opacity-80"
                      style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.28)', color: '#fca5a5' }}>
                      {getMerged(l).company}
                    </button>
                  ))}
                  {overdueLeads.length > 6 && (
                    <span className="text-xs text-slate-500">+{overdueLeads.length - 6} more</span>
                  )}
                </div>
              )}
            </div>
            <button onClick={() => setShowFollowUpBar(false)}
              className="text-slate-500 hover:text-white text-sm flex-shrink-0 mt-0.5">✕</button>
          </div>
        </div>
      )}

      {/* Bulk delete toolbar */}
      {selectedIds.size > 0 && (
        <div className="flex items-center gap-3 px-4 py-2.5 rounded-2xl"
          style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)' }}>
          <span className="text-sm font-semibold text-red-300">
            {selectedIds.size} lead{selectedIds.size === 1 ? '' : 's'} selected
          </span>
          <button onClick={handleBulkDelete} disabled={bulkDeleting}
            className="text-xs font-bold px-3 py-1.5 rounded-lg"
            style={{
              background: 'rgba(239,68,68,0.2)', border: '1px solid rgba(239,68,68,0.4)', color: '#fca5a5',
              opacity: bulkDeleting ? 0.6 : 1, cursor: bulkDeleting ? 'not-allowed' : 'pointer',
            }}>
            {bulkDeleting ? '⏳ Deleting…' : '🗑 Delete Selected'}
          </button>
          <button onClick={() => setSelectedIds(new Set())}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg"
            style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: '#64748b' }}>
            Clear
          </button>
        </div>
      )}

      {/* Board */}
      {viewMode === 'board' && (
        <div className="overflow-x-auto scrollbar-thin pb-4">
          <div className="flex gap-3" style={{ minWidth: 'max-content' }}>
            {STAGES.map(stage => (
              <KanbanColumn key={stage.num} stage={stage}
                leads={filtered.filter(l => getMerged(l).stage === stage.name)}
                getMerged={getMerged} update={update} onOpen={setOpenLead}
                selectedIds={selectedIds} toggleSelect={toggleSelect} />
            ))}
          </div>
          <p className="text-xs text-slate-600 mt-3 text-center">Click any card to edit · Click ✎ to change stage</p>
        </div>
      )}

      {/* Sequences */}
      {viewMode === 'sequences' && (
        <SequencesView leads={filtered} getMerged={getMerged} onOpen={setOpenLead}
          selectedIds={selectedIds} toggleSelect={toggleSelect} />
      )}

      {/* Table */}
      {viewMode === 'table' && (
        <div className="rounded-2xl overflow-hidden" style={glass}>
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full text-sm whitespace-nowrap">
              <thead>
                <tr style={{ borderBottom:'1px solid rgba(255,255,255,0.06)', background:'rgba(15,23,42,0.6)' }}>
                  <th className="px-4 py-3" style={{ width: 36 }}>
                    {filteredDbLeads.length > 0 && (
                      <input type="checkbox" checked={allDbSelected} onChange={toggleSelectAll}
                        className="cursor-pointer" style={{ accentColor: '#ef4444' }} />
                    )}
                  </th>
                  {['Date','Company','Contact','Industry','Source','Stage ✎','✉','🔗','↩','✓','📞','★','📄','Pipeline','Follow-up'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-widest" style={{ color:'#64748b' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0
                  ? <tr><td colSpan={16} className="px-4 py-12 text-center text-slate-500">No leads match filters</td></tr>
                  : filtered.map((l, i) => {
                    const d = getMerged(l)
                    const overdue = isOverdue(d.followUpDate)
                    const soon    = isDueSoon(d.followUpDate)
                    return (
                      <tr key={l._id || `${l.company}-${l.dateAdded}`} onClick={() => setOpenLead(l)}
                        className="transition-colors cursor-pointer"
                        style={{ borderBottom:'1px solid rgba(255,255,255,0.04)', background: overdue?'rgba(239,68,68,0.04)':i%2===0?'transparent':'rgba(255,255,255,0.02)' }}
                        onMouseEnter={e => e.currentTarget.style.background='rgba(14,165,233,0.05)'}
                        onMouseLeave={e => e.currentTarget.style.background=overdue?'rgba(239,68,68,0.04)':i%2===0?'transparent':'rgba(255,255,255,0.02)'}
                      >
                        <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                          {l._source === 'db' && (
                            <input type="checkbox" checked={selectedIds.has(l._id)} onChange={e => toggleSelect(l._id, e)}
                              className="cursor-pointer" style={{ accentColor: '#ef4444' }} />
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-500 text-xs">{l.dateAdded}</td>
                        <td className="px-4 py-3 font-semibold text-white">
                          {l.company}
                          {d._edited && <span className="ml-1.5 text-[9px] text-sky-400/60">●</span>}
                          {l._source === 'csv' && <span className="ml-1.5 text-[9px] font-bold text-emerald-500/70">CSV</span>}
                        </td>
                        <td className="px-4 py-3 text-slate-300">
                          {[l.contactFirstName, l.contactLastName].filter(Boolean).join(' ') || l.contact || '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-400">{l.industry}</td>
                        <td className="px-4 py-3 text-slate-400">{l.source}</td>
                        <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                          <StageBadge stageName={d.stage} onClick={() => setStagePicker({ lead: l, currentStage: d.stage })} />
                        </td>
                        {ACTIVITIES.map(a => (
                          <td key={a.key} className="px-4 py-3 text-center">
                            <span style={{ color: d[a.key]?'#10b981':'#334155', fontWeight:700 }}>{d[a.key]?'✓':'✗'}</span>
                          </td>
                        ))}
                        <td className="px-4 py-3 font-semibold" style={{ color:'#38bdf8' }}>{formatPipeline(d.pipelineValue)}</td>
                        <td className="px-4 py-3">
                          {d.followUpDate
                            ? <span className="text-xs font-semibold" style={{ color: overdue?'#f87171':soon?'#fbbf24':'#6ee7b7' }}>
                                {overdue?'⚠ ':soon?'🟡 ':'📅 '}{formatDate(d.followUpDate)}
                              </span>
                            : <span className="text-slate-600 text-xs">—</span>}
                        </td>
                      </tr>
                    )
                  })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-600 text-center py-2">Click any row to edit · Click ✎ on stage to change · <span className="text-sky-400/60">●</span> = locally edited</p>
        </div>
      )}

      {/* Add Lead modal */}
      {showAddLead && (
        <AddLeadModal
          onAdd={(lead) => { addLead && addLead(lead); setShowAddLead(false) }}
          onClose={() => setShowAddLead(false)}
        />
      )}

      {/* CSV Import modal */}
      {showImport && (
        <LeadImportModal
          onImport={async (rows, replace, filename) => {
            if (!bulkAddLeads) return
            // "Replace" only removes leads from previously tracked CSV imports — never touches
            // manually-added or Google Sheet leads.
            if (replace && leadBatches.length) {
              for (const b of leadBatches) await undoImportBatch(b)
            }
            await bulkAddLeads(rows, filename)
            setShowImport(false)
          }}
          onClose={() => setShowImport(false)}
        />
      )}

      {/* Import History modal */}
      {showHistory && (
        <ImportHistoryModal
          batches={leadBatches}
          undoneIds={undoneBatchIds}
          undoingId={undoingId}
          onUndo={async (batch) => {
            if (!window.confirm(`Undo this import? This will permanently delete the ${batch.item_count} lead${batch.item_count > 1 ? 's' : ''} it added.`)) return
            setUndoingId(batch.id)
            await undoImportBatch(batch)
            setUndoingId(null)
          }}
          onClose={() => setShowHistory(false)}
        />
      )}

      {/* Stage picker (from table badge) */}
      {stagePicker && (
        <StageSelector
          currentStage={stagePicker.currentStage}
          onSelect={ns => { update(stagePicker.lead, { stage: ns }); setStagePicker(null) }}
          onClose={() => setStagePicker(null)}
        />
      )}

      {/* Full edit drawer */}
      {resolvedOpenLead && (
        <LeadDrawer
          lead={resolvedOpenLead}
          getMerged={getMerged}
          update={update}
          onClose={() => setOpenLead(null)}
          onDelete={resolvedOpenLead._source === 'db' ? async () => {
            if (!window.confirm('Delete this lead? This cannot be undone.')) return
            await deleteLead(resolvedOpenLead._id)
            setOpenLead(null)
          } : null}
        />
      )}
    </div>
  )
}

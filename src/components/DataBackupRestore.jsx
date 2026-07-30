import React, { useState, useEffect, useRef } from 'react'
import { useCrmContext } from '../context/CrmContext'

const STORAGE_KEY = 'scirio_backups_v1'
const MAX_BACKUPS  = 7

function loadBackups() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') } catch { return [] }
}
function saveBackups(list) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)) } catch (e) {
    console.warn('Backup storage failed (may be full):', e.message)
  }
}
function fmtDate(ts) {
  return new Date(ts).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

// ── hook used by App.jsx to auto-snapshot ─────────────────────────────────────
export function useDataBackup() {
  const { contacts, dbLeads, freelancerList, tools } = useCrmContext()
  const snappedThisSession = useRef(false)

  useEffect(() => {
    if (snappedThisSession.current) return
    // Wait until at least one table has loaded some data
    const total = contacts.length + dbLeads.length + freelancerList.length + tools.length
    if (total === 0) return

    snappedThisSession.current = true
    const snapshot = {
      timestamp: Date.now(),
      contacts:    contacts,
      leads:       dbLeads,
      freelancers: freelancerList,
      tools:       tools,
    }
    const existing = loadBackups()
    // Don't save a duplicate snapshot taken within 30 min of the last one
    if (existing[0] && Date.now() - existing[0].timestamp < 30 * 60 * 1000) return
    saveBackups([snapshot, ...existing].slice(0, MAX_BACKUPS))
  }, [contacts.length + dbLeads.length + freelancerList.length + tools.length])
}

// ── Restore Modal ──────────────────────────────────────────────────────────────
function RestoreModal({ onClose }) {
  const { importManyContacts, bulkAddLeads, addFL, addTool } = useCrmContext()
  const [backups,     setBackups]     = useState([])
  const [selected,    setSelected]    = useState(null)   // index into backups
  const [step,        setStep]        = useState('list') // 'list' | 'confirm' | 'restoring' | 'done'
  const [restoreMsg,  setRestoreMsg]  = useState('')
  const [errs,        setErrs]        = useState([])

  useEffect(() => {
    const b = loadBackups()
    setBackups(b)
    if (b.length) setSelected(0)
  }, [])

  const chosen = selected !== null ? backups[selected] : null

  const doRestore = async () => {
    if (!chosen) return
    setStep('restoring')
    setErrs([])
    const problems = []

    try {
      // ── Contacts ───────────────────────────────────────────────────────────────
      if (chosen.contacts?.length) {
        setRestoreMsg(`Restoring ${chosen.contacts.length} contacts…`)
        // Strip IDs so Supabase assigns new ones; avoids conflict with any remaining rows
        const stripped = chosen.contacts.map(c => {
          const { id, dateAdded, ...rest } = c
          return rest
        })
        const err = await importManyContacts(stripped, true, `Restore from backup (${fmtDate(chosen.timestamp)})`)
        if (err) problems.push(`Contacts: ${err.message}`)
      }

      // ── Leads ──────────────────────────────────────────────────────────────────
      if (chosen.leads?.length) {
        setRestoreMsg(`Restoring ${chosen.leads.length} leads…`)
        const stripped = chosen.leads.map(l => {
          const { _id, id, ...rest } = l
          return rest
        })
        const err = await bulkAddLeads(stripped, `Restore from backup (${fmtDate(chosen.timestamp)})`)
        if (err) problems.push(`Leads: ${err.message}`)
      }

      // ── Freelancers ────────────────────────────────────────────────────────────
      if (chosen.freelancers?.length) {
        setRestoreMsg(`Restoring ${chosen.freelancers.length} freelancers…`)
        for (const f of chosen.freelancers) {
          const { _id, id, ...rest } = f
          const err = await addFL(rest)
          if (err) { problems.push(`Freelancer "${f.name}": ${err.message}`); break }
        }
      }

      // ── Tools ──────────────────────────────────────────────────────────────────
      if (chosen.tools?.length) {
        setRestoreMsg(`Restoring ${chosen.tools.length} tools…`)
        for (const t of chosen.tools) {
          const { _id, id, ...rest } = t
          const err = await addTool(rest)
          if (err) { problems.push(`Tool "${t.name}": ${err.message}`); break }
        }
      }
    } catch (e) {
      // A thrown network/runtime error here (e.g. connection drop mid-restore) would otherwise
      // leave the modal stuck on "Restoring… please do not close this window" forever.
      problems.push(`Restore stopped unexpectedly: ${e.message}. Some data may have been partially restored — check the affected tabs.`)
    }

    setErrs(problems)
    setStep('done')
    setRestoreMsg('')
  }

  const backdrop = { position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }
  const card = { background: 'rgba(6,11,20,0.99)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 20, boxShadow: '0 24px 64px rgba(0,0,0,0.8)', width: '100%', maxWidth: 520, maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }

  return (
    <div style={backdrop} onClick={onClose}>
      <div style={card} onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div style={{ borderBottom: '1px solid rgba(255,255,255,0.07)', padding: '18px 24px', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <h3 style={{ color: '#f1f5f9', fontWeight: 700, fontSize: 15, margin: 0 }}>Restore Data from Backup</h3>
              <p style={{ color: '#64748b', fontSize: 11, marginTop: 3 }}>
                Auto-snapshots taken each session · last {MAX_BACKUPS} kept
              </p>
            </div>
            <button onClick={onClose}
              style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 10, width: 32, height: 32, color: '#94a3b8', cursor: 'pointer', fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              ✕
            </button>
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: 24 }}>

          {/* ── No backups ── */}
          {backups.length === 0 && (
            <div style={{ textAlign: 'center', color: '#475569', padding: '32px 0' }}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>🗄️</div>
              <p style={{ fontWeight: 600, color: '#64748b' }}>No backups yet</p>
              <p style={{ fontSize: 12, marginTop: 6 }}>Backups are created automatically each time you open the dashboard. One will be available next session.</p>
            </div>
          )}

          {/* ── Backup list ── */}
          {step === 'list' && backups.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <p style={{ color: '#64748b', fontSize: 11, marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>
                Select a backup to restore
              </p>
              {backups.map((b, i) => {
                const isActive = selected === i
                return (
                  <button key={i} onClick={() => setSelected(i)}
                    style={{
                      background: isActive ? 'rgba(14,165,233,0.1)' : 'rgba(15,23,42,0.6)',
                      border: `1px solid ${isActive ? 'rgba(14,165,233,0.4)' : 'rgba(255,255,255,0.07)'}`,
                      borderRadius: 12, padding: '12px 16px', cursor: 'pointer', textAlign: 'left',
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
                    }}>
                    <div>
                      <p style={{ color: isActive ? '#38bdf8' : '#e2e8f0', fontWeight: 600, fontSize: 13, margin: 0 }}>
                        {i === 0 ? '⭐ Latest — ' : ''}{fmtDate(b.timestamp)}
                      </p>
                      <p style={{ color: '#64748b', fontSize: 11, marginTop: 3 }}>
                        {b.contacts?.length ?? 0} contacts · {b.leads?.length ?? 0} leads · {b.freelancers?.length ?? 0} freelancers · {b.tools?.length ?? 0} tools
                      </p>
                    </div>
                    {isActive && <span style={{ color: '#38bdf8', fontSize: 16, flexShrink: 0 }}>✓</span>}
                  </button>
                )
              })}
            </div>
          )}

          {/* ── Confirm step ── */}
          {step === 'confirm' && chosen && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 12, padding: '14px 16px' }}>
                <p style={{ color: '#fca5a5', fontWeight: 700, fontSize: 13, marginBottom: 8 }}>⚠️ This will replace ALL current data</p>
                <p style={{ color: '#94a3b8', fontSize: 12, lineHeight: 1.6 }}>
                  All existing contacts, leads, freelancers, and tools will be <strong style={{ color: '#f87171' }}>deleted</strong> and replaced with the data from this backup.
                  This cannot be undone.
                </p>
              </div>
              <div style={{ background: 'rgba(15,23,42,0.6)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 12, padding: '12px 16px' }}>
                <p style={{ color: '#94a3b8', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Backup from {fmtDate(chosen.timestamp)}</p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  {[
                    ['Contacts',    chosen.contacts?.length    ?? 0, '📇'],
                    ['Leads',       chosen.leads?.length       ?? 0, '📋'],
                    ['Freelancers', chosen.freelancers?.length ?? 0, '👥'],
                    ['Tools',       chosen.tools?.length       ?? 0, '🔧'],
                  ].map(([label, count, icon]) => (
                    <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 14 }}>{icon}</span>
                      <span style={{ color: '#cbd5e1', fontSize: 12 }}><strong>{count}</strong> {label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ── Restoring ── */}
          {step === 'restoring' && (
            <div style={{ textAlign: 'center', padding: '40px 0' }}>
              <div style={{ fontSize: 36, marginBottom: 16 }}>⏳</div>
              <p style={{ color: '#38bdf8', fontWeight: 600, fontSize: 14 }}>{restoreMsg || 'Restoring…'}</p>
              <p style={{ color: '#475569', fontSize: 11, marginTop: 6 }}>Please do not close this window</p>
            </div>
          )}

          {/* ── Done ── */}
          {step === 'done' && (
            <div style={{ textAlign: 'center', padding: '32px 0' }}>
              {errs.length === 0 ? (
                <>
                  <div style={{ fontSize: 40, marginBottom: 12 }}>✅</div>
                  <p style={{ color: '#34d399', fontWeight: 700, fontSize: 15 }}>Restore complete!</p>
                  <p style={{ color: '#64748b', fontSize: 12, marginTop: 6 }}>All data has been restored. Refresh the page to see the changes.</p>
                </>
              ) : (
                <>
                  <div style={{ fontSize: 40, marginBottom: 12 }}>⚠️</div>
                  <p style={{ color: '#fbbf24', fontWeight: 700, fontSize: 15 }}>Restore partially complete</p>
                  <div style={{ marginTop: 12, textAlign: 'left' }}>
                    {errs.map((e, i) => (
                      <p key={i} style={{ color: '#f87171', fontSize: 11, marginTop: 4 }}>• {e}</p>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ borderTop: '1px solid rgba(255,255,255,0.07)', padding: '14px 24px', flexShrink: 0, display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          {step === 'list' && (
            <>
              <button onClick={onClose}
                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 10, padding: '9px 20px', color: '#94a3b8', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                Cancel
              </button>
              <button onClick={() => setStep('confirm')} disabled={selected === null || !chosen}
                style={{
                  background: (selected !== null && chosen) ? 'linear-gradient(135deg,rgba(14,165,233,0.3),rgba(16,185,129,0.2))' : 'rgba(255,255,255,0.04)',
                  border: `1px solid ${(selected !== null && chosen) ? 'rgba(14,165,233,0.4)' : 'rgba(255,255,255,0.06)'}`,
                  borderRadius: 10, padding: '9px 20px',
                  color: (selected !== null && chosen) ? '#38bdf8' : '#475569',
                  fontSize: 13, fontWeight: 700, cursor: (selected !== null && chosen) ? 'pointer' : 'not-allowed',
                }}>
                Review Restore →
              </button>
            </>
          )}
          {step === 'confirm' && (
            <>
              <button onClick={() => setStep('list')}
                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 10, padding: '9px 20px', color: '#94a3b8', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                ← Back
              </button>
              <button onClick={doRestore}
                style={{ background: 'rgba(239,68,68,0.2)', border: '1px solid rgba(239,68,68,0.4)', borderRadius: 10, padding: '9px 24px', color: '#fca5a5', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                Yes, Restore This Backup
              </button>
            </>
          )}
          {step === 'done' && (
            <button onClick={() => { onClose(); window.location.reload() }}
              style={{ background: 'linear-gradient(135deg,rgba(14,165,233,0.3),rgba(16,185,129,0.2))', border: '1px solid rgba(14,165,233,0.4)', borderRadius: 10, padding: '9px 24px', color: '#38bdf8', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
              Refresh Page
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Shield button + modal entry ────────────────────────────────────────────────
export default function DataBackupRestore() {
  const [open, setOpen] = useState(false)
  useDataBackup()

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title="Data Backup & Restore"
        style={{
          width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(30,41,59,0.7)', border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: 12, color: '#64748b', cursor: 'pointer', fontSize: 16, flexShrink: 0,
          transition: 'color 0.2s',
        }}
        onMouseEnter={e => e.currentTarget.style.color = '#94a3b8'}
        onMouseLeave={e => e.currentTarget.style.color = '#64748b'}
      >
        🛡️
      </button>
      {open && <RestoreModal onClose={() => setOpen(false)} />}
    </>
  )
}

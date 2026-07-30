import React, { useState, useMemo } from 'react'
import { KPI_DEFINITIONS, formatKpiValue, getCurrentWeekKey } from '../lib/kpiDefinitions'
import { useCrmContext } from '../context/CrmContext'

const PULSE_KPIS = KPI_DEFINITIONS.filter(k => k.sourceType === 'pulse')
const SHEET_KPIS = KPI_DEFINITIONS.filter(k => k.sourceType === 'sheet')

const inputStyle = {
  background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(255,255,255,0.1)',
  color: '#e2e8f0', borderRadius: 10, outline: 'none', fontSize: 14,
  width: '100%', padding: '9px 12px', textAlign: 'right',
}

export default function WeeklyPulse({ sheetComputedValues = {}, onClose, onSaved }) {
  const weekKey = getCurrentWeekKey()
  const { weeklyPulse: lastPulse = {}, saveWeeklyPulse: savePulse, pulseLoggedAt: lastLoggedAt, savePulseLoggedAt: saveLoggedAt, kpiSnapshots: history, snapshotWeek } = useCrmContext()

  const [form, setForm] = useState(() => {
    const init = {}
    PULSE_KPIS.forEach(k => { init[k.key] = lastPulse?.[k.key] !== undefined ? String(lastPulse[k.key]) : '' })
    return init
  })
  const [saved, setSaved] = useState(false)

  const alreadyLogged = history.some(h => h.weekKey === weekKey)

  const setValue = (key, val) => {
    if (val !== '' && isNaN(Number(val))) return
    setForm(f => ({ ...f, [key]: val }))
  }

  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    if (saving) return
    // Validation: reply rate must be 0–100
    const replyRate = Number(form.replyRate)
    if (form.replyRate !== '' && (replyRate < 0 || replyRate > 100)) {
      alert('Reply Rate must be between 0 and 100.')
      return
    }

    // Warn on blanks
    const blankFields = PULSE_KPIS.filter(k => form[k.key] === '').map(k => k.label)
    if (blankFields.length > 0) {
      const ok = window.confirm(
        `${blankFields.length} field${blankFields.length > 1 ? 's' : ''} left blank:\n${blankFields.join(', ')}\n\nThese will be saved as 0. Continue?`
      )
      if (!ok) return
    }

    // Warn on overwrite
    if (alreadyLogged) {
      const ok = window.confirm(`You already logged ${weekKey}. Overwrite with new values?`)
      if (!ok) return
    }

    // Build pulse object
    const pulseData = {}
    PULSE_KPIS.forEach(k => { pulseData[k.key] = form[k.key] !== '' ? Number(form[k.key]) : 0 })

    // Save pulse + snapshot to Supabase
    const allValues = { ...sheetComputedValues, ...pulseData }
    const d = new Date()
    const pad = n => String(n).padStart(2, '0')
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
    const now = `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`
    setSaving(true)
    // Await and check each write — these used to fire-and-forget, so a failed save (e.g. a
    // dropped connection) still showed "✓ Saved" and closed, with the data silently lost.
    const [pulseErr, snapshotErr] = await Promise.all([
      savePulse(pulseData),
      snapshotWeek(weekKey, allValues),
    ])
    setSaving(false)
    if (pulseErr || snapshotErr) {
      alert(`Save failed: ${(pulseErr || snapshotErr).message}. Please try again.`)
      return
    }
    saveLoggedAt(now) // best-effort timestamp only, not worth blocking/failing the save over

    setSaved(true)
    setTimeout(() => { onSaved?.(); onClose() }, 900)
  }

  const glass = {
    background: 'linear-gradient(135deg,rgba(15,23,42,0.88) 0%,rgba(30,41,59,0.7) 100%)',
    border: '1px solid rgba(255,255,255,0.07)', borderRadius: 16,
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}>
      <div onClick={e => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl overflow-hidden"
        style={{ background: 'rgba(6,11,20,0.99)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 24px 64px rgba(0,0,0,0.8)' }}>

        {/* Header */}
        <div className="px-6 py-4 flex-shrink-0"
          style={{ background: 'linear-gradient(90deg,rgba(14,165,233,0.1),rgba(16,185,129,0.06))', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-white">Weekly Pulse</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {weekKey}
                {alreadyLogged && <span className="ml-2 text-amber-400 font-semibold">· Already logged this week</span>}
              </p>
            </div>
            <button onClick={onClose} className="text-slate-500 hover:text-white text-xl">✕</button>
          </div>
          {lastLoggedAt && (
            <p className="text-[10px] text-slate-600 mt-1.5">Last saved: {lastLoggedAt}</p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-thin p-6 space-y-6">

          {/* Sheet-derived KPIs (read-only) */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Auto from Sheet</p>
              <span className="text-[9px] px-2 py-0.5 rounded-full font-bold"
                style={{ background: 'rgba(16,185,129,0.12)', color: '#10b981', border: '1px solid rgba(16,185,129,0.2)' }}>
                Read-only · Updates on sheet refresh
              </span>
            </div>
            <div className="rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.07)' }}>
              {SHEET_KPIS.map((kpi, i) => (
                <div key={kpi.key}
                  className="flex items-center justify-between px-4 py-2.5"
                  style={{ borderBottom: i < SHEET_KPIS.length - 1 ? '1px solid rgba(255,255,255,0.05)' : 'none', background: 'rgba(16,185,129,0.04)' }}>
                  <div className="flex items-center gap-2.5">
                    <span className="text-sm">{kpi.icon}</span>
                    <div>
                      <p className="text-xs font-semibold text-slate-300">{kpi.label}</p>
                      <p className="text-[10px] text-slate-600">{kpi.description}</p>
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0 ml-4">
                    <p className="text-base font-bold text-emerald-400">
                      {formatKpiValue(kpi.unit, sheetComputedValues[kpi.key] ?? null)}
                    </p>
                    <p className="text-[9px] text-slate-600">auto-computed</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Pulse KPIs (manual entry) */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Manual Entry</p>
              <span className="text-[9px] px-2 py-0.5 rounded-full font-bold"
                style={{ background: 'rgba(14,165,233,0.12)', color: '#38bdf8', border: '1px solid rgba(14,165,233,0.2)' }}>
                Enter this week's numbers
              </span>
            </div>
            <div className="rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.07)' }}>
              {PULSE_KPIS.map((kpi, i) => (
                <div key={kpi.key}
                  className="flex items-center justify-between gap-4 px-4 py-3"
                  style={{ borderBottom: i < PULSE_KPIS.length - 1 ? '1px solid rgba(255,255,255,0.05)' : 'none' }}>
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className="text-sm flex-shrink-0">{kpi.icon}</span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-300 truncate">{kpi.label}</p>
                      <p className="text-[10px] text-slate-600 truncate">{kpi.description}</p>
                    </div>
                  </div>
                  <div className="flex-shrink-0 w-24">
                    <input
                      type="number"
                      min="0"
                      max={kpi.unit === 'percent' ? 100 : undefined}
                      step={kpi.unit === 'percent' ? 0.1 : 1}
                      value={form[kpi.key]}
                      onChange={e => setValue(kpi.key, e.target.value)}
                      placeholder="0"
                      style={inputStyle}
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[10px] text-slate-600 mt-2 text-right">
              Leave blank = will be saved as 0 with confirmation
            </p>
          </div>

        </div>

        {/* Footer */}
        <div className="px-6 py-4 flex-shrink-0 flex items-center gap-3"
          style={{ borderTop: '1px solid rgba(255,255,255,0.07)', background: 'rgba(6,11,20,0.5)' }}>
          <button onClick={onClose}
            className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-slate-400"
            style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
            Cancel
          </button>
          <button onClick={handleSave} disabled={saved || saving}
            className="flex-1 py-2.5 rounded-xl text-sm font-bold transition-all"
            style={{
              background: saved
                ? 'rgba(16,185,129,0.2)'
                : 'linear-gradient(135deg,rgba(14,165,233,0.3),rgba(16,185,129,0.2))',
              border: `1px solid ${saved ? 'rgba(16,185,129,0.4)' : 'rgba(14,165,233,0.4)'}`,
              color: saved ? '#10b981' : '#38bdf8',
              opacity: saving ? 0.6 : 1, cursor: saving ? 'not-allowed' : 'pointer',
            }}>
            {saved ? '✓ Saved & Snapshotted' : saving ? 'Saving…' : `Save ${weekKey}`}
          </button>
        </div>
      </div>
    </div>
  )
}

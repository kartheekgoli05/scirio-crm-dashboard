import React, { useState } from 'react'
import { KPI_DEFINITIONS, formatKpiValue } from '../lib/kpiDefinitions'
import { useCrmContext } from '../context/CrmContext'

const inputStyle = {
  background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(255,255,255,0.12)',
  color: '#e2e8f0', borderRadius: 10, outline: 'none', fontSize: 14,
  width: '100%', padding: '8px 12px', textAlign: 'right',
}

// Maps KPI_DEFINITIONS keys → kpiRows names (the old system used by the dashboard)
const KPI_DEF_TO_ROW_NAME = {
  newLeads:        'New Leads added',
  revenuePipeline: 'Revenue',
  dealsWon:        'Closed Deal',
  emailsSent:      'Emails Sent',
  meetingsBooked:  'Discovery calls',
  proposalsSent:   'Proposals sent',
}

export default function EditTargets({ resolvedKpis = [], leads = [], kpiRows = [], setKpiRows, onClose, onSaved }) {
  const { kpiTargets: savedTargets, saveKpiTargets: saveTargets, kpiTargetsDate: lastUpdated, saveKpiTargetsDate: saveLastUpdated } = useCrmContext()

  const [form, setForm] = useState(() => {
    const init = {}
    KPI_DEFINITIONS.forEach(k => {
      // Prefer kpiRows target for mapped KPIs so the form shows the live dashboard target
      const rowName = KPI_DEF_TO_ROW_NAME[k.key]
      const kpiRow  = rowName ? kpiRows.find(r => r.name === rowName) : null
      const rowTarget = kpiRow?.target
      const savedVal  = savedTargets?.[k.key]
      const initial   = rowTarget !== undefined ? rowTarget : (savedVal !== undefined ? savedVal : '')
      init[k.key] = initial !== '' && initial !== undefined ? String(initial) : ''
    })
    return init
  })

  const setValue = (key, val) => {
    if (val !== '' && isNaN(Number(val))) return
    setForm(f => ({ ...f, [key]: val }))
  }

  const handleSave = () => {
    const targets = {}
    KPI_DEFINITIONS.forEach(k => {
      if (form[k.key] !== '') targets[k.key] = Number(form[k.key])
    })
    const _td = new Date()
    const _TM = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
    const now = `${_td.getDate()} ${_TM[_td.getMonth()]} ${_td.getFullYear()}`
    saveTargets(targets)
    saveLastUpdated(now)

    // Sync matching targets into kpiRows so the KPI cards reflect the new targets
    if (setKpiRows && kpiRows.length > 0) {
      const updated = kpiRows.map(row => {
        const defKey = Object.entries(KPI_DEF_TO_ROW_NAME).find(([, name]) => name === row.name)?.[0]
        if (defKey !== undefined && targets[defKey] !== undefined) {
          return { ...row, target: targets[defKey] }
        }
        return row
      })
      setKpiRows(updated)
    }

    window.dispatchEvent(new Event('scirio:saved'))
    onSaved?.()
    onClose()
  }

  // Build lookup by name so kpiMap[kpiRow.name] works
  const kpiMap = Object.fromEntries((resolvedKpis || []).map(k => [k.name, k]))

  // Get the current actual for a KPI_DEFINITIONS entry
  const getActual = (kpi) => {
    const rowName = KPI_DEF_TO_ROW_NAME[kpi.key]
    if (rowName && kpiMap[rowName]) return kpiMap[rowName].formattedActual
    // For sheet KPIs without a kpiRows match, compute directly from leads
    if (kpi.compute && leads.length > 0) return formatKpiValue(kpi.unit, kpi.compute(leads))
    return null
  }

  const GROUP_LABELS = {
    sheet: 'Auto from Sheet',
    pulse: 'Manual (Weekly Pulse)',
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
          style={{ background: 'linear-gradient(90deg,rgba(245,158,11,0.08),transparent)', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-white">Edit KPI Targets</h3>
              <p className="text-xs text-slate-500 mt-0.5">Set weekly targets for all 11 KPIs · Review quarterly</p>
            </div>
            <button onClick={onClose} className="text-slate-500 hover:text-white text-xl">✕</button>
          </div>
          {lastUpdated && (
            <p className="text-[10px] text-slate-600 mt-1.5">
              Targets last updated: <span className="text-slate-400">{lastUpdated}</span>
              <span className="ml-3 text-amber-500/70">· Review quarterly</span>
            </p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-thin p-6 space-y-5">

          {['sheet', 'pulse'].map(srcType => (
            <div key={srcType}>
              <div className="flex items-center gap-2 mb-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">{GROUP_LABELS[srcType]}</p>
                <span className="text-[9px] px-2 py-0.5 rounded-full font-bold"
                  style={srcType === 'sheet'
                    ? { background: 'rgba(16,185,129,0.12)', color: '#10b981', border: '1px solid rgba(16,185,129,0.2)' }
                    : { background: 'rgba(14,165,233,0.12)', color: '#38bdf8', border: '1px solid rgba(14,165,233,0.2)' }}>
                  {srcType === 'sheet' ? 'Auto-computed' : 'Manual entry'}
                </span>
              </div>

              <div className="rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.07)' }}>
                {/* Column headers */}
                <div className="grid grid-cols-3 px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-slate-600"
                  style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', background: 'rgba(15,23,42,0.6)' }}>
                  <span>KPI</span>
                  <span className="text-right">Current</span>
                  <span className="text-right">Target</span>
                </div>

                {KPI_DEFINITIONS.filter(k => k.sourceType === srcType).map((kpi, i, arr) => {
                  const currentVal = getActual(kpi)
                  return (
                    <div key={kpi.key}
                      className="grid grid-cols-3 items-center gap-3 px-4 py-3"
                      style={{ borderBottom: i < arr.length - 1 ? '1px solid rgba(255,255,255,0.05)' : 'none' }}>
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm flex-shrink-0">{kpi.icon}</span>
                        <span className="text-xs font-semibold text-slate-300 truncate">{kpi.label}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-sm font-bold"
                          style={{ color: currentVal !== null ? '#38bdf8' : '#475569' }}>
                          {currentVal ?? '—'}
                        </span>
                      </div>
                      <div>
                        <input
                          type="number"
                          min="0"
                          max={kpi.unit === 'percent' ? 100 : undefined}
                          value={form[kpi.key]}
                          onChange={e => setValue(kpi.key, e.target.value)}
                          placeholder="Set target"
                          style={inputStyle}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}

          <div className="rounded-xl px-4 py-3 text-xs"
            style={{ background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.12)', color: '#92400e' }}>
            <span className="text-amber-400 font-semibold">💡 Tip: </span>
            <span className="text-slate-400">Leave a target blank to show "No Target" instead of a 0% progress bar. Targets should be reviewed and updated each quarter.</span>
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
          <button onClick={handleSave}
            className="flex-1 py-2.5 rounded-xl text-sm font-bold"
            style={{ background: 'linear-gradient(135deg,rgba(245,158,11,0.25),rgba(249,115,22,0.15))', border: '1px solid rgba(245,158,11,0.4)', color: '#fbbf24' }}>
            Save Targets
          </button>
        </div>
      </div>
    </div>
  )
}

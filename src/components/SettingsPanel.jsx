import React, { useState } from 'react'

const REFRESH_OPTIONS = [
  { label: 'Off',     value: 0  },
  { label: '5 min',  value: 5  },
  { label: '15 min', value: 15 },
  { label: '30 min', value: 30 },
]

const SHEET_TABS = [
  { tab: 'KPIs',        cols: 'KPI Name | Weekly Target | Actual' },
  { tab: 'Leads',       cols: 'Date Added | Company Name | Contact Name | Industry | Company Size | Source | Lead Status | Email Sent | LinkedIn Invite Sent | Email Replied | LinkedIn Accepted | Discovery Call | Qualified Opportunity | Proposal Sent | Pipeline Value | Deal Status' },
  { tab: 'Freelancers', cols: 'Freelancer Name | Leads Researched Target | Leads Researched Actual | Verified Emails Target | Verified Emails Actual | LinkedIn Profiles Target | LinkedIn Profiles Actual | Event Leads Target | Event Leads Actual | Personalization Notes Target | Personalization Notes Actual' },
  { tab: 'ToolsROI',    cols: 'Tool Name | Leads Generated | Replies | Meetings Booked | Opportunities | Revenue Generated | Monthly Cost' },
  { tab: 'KPIHistory',  cols: 'Week Start Date | KPI Name | Target | Actual  (append 11 rows every Monday)' },
]

export default function SettingsPanel({ sheetId, refreshMins, onSave, onClose }) {
  const [idValue,      setIdValue]      = useState(sheetId || '')
  const [refreshValue, setRefreshValue] = useState(refreshMins || 0)
  const [showStructure, setShowStructure] = useState(false)

  const handleSave = () => onSave({ sheetId: idValue.trim(), refreshMins: refreshValue })

  const glassBorder = { background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(255,255,255,0.08)' }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-md" />
      <div
        className="relative rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden"
        style={{
          background: 'linear-gradient(135deg, rgba(15,23,42,0.98) 0%, rgba(30,41,59,0.95) 100%)',
          border: '1px solid rgba(255,255,255,0.1)',
          boxShadow: '0 24px 64px rgba(0,0,0,0.7), 0 0 40px rgba(14,165,233,0.08)',
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Top accent */}
        <div className="absolute top-0 left-0 right-0 h-px" style={{
          background: 'linear-gradient(90deg, transparent, #0ea5e9 40%, #10b981 60%, transparent)',
        }} />

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center text-lg"
              style={{ background: 'rgba(14,165,233,0.15)', border: '1px solid rgba(14,165,233,0.25)' }}>
              ⚙️
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Dashboard Settings</h2>
              <p className="text-xs text-slate-500">Connect sheet · configure refresh</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-white transition-colors text-lg">✕</button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-5 max-h-[70vh] overflow-y-auto scrollbar-thin">

          {/* Sheet ID */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-widest text-slate-400">Google Sheet ID</label>
            <input
              type="text"
              value={idValue}
              onChange={e => setIdValue(e.target.value)}
              placeholder="1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms"
              className="w-full text-white placeholder-slate-600 rounded-xl px-4 py-2.5 text-sm focus:outline-none transition"
              style={{ ...glassBorder, caretColor: '#0ea5e9' }}
              onFocus={e => e.target.style.borderColor = 'rgba(14,165,233,0.5)'}
              onBlur={e => e.target.style.borderColor = 'rgba(255,255,255,0.08)'}
            />
            <p className="text-xs text-slate-600">
              From URL: <code className="text-sky-400">docs.google.com/spreadsheets/d/<strong>SHEET_ID</strong>/edit</code>
            </p>
          </div>

          {/* Auto-refresh */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-widest text-slate-400">Auto-Refresh Interval</label>
            <div className="grid grid-cols-4 gap-2">
              {REFRESH_OPTIONS.map(opt => (
                <button
                  key={opt.value}
                  onClick={() => setRefreshValue(opt.value)}
                  className="py-2 rounded-xl text-sm font-semibold transition-all"
                  style={{
                    background: refreshValue === opt.value
                      ? 'linear-gradient(135deg, rgba(14,165,233,0.25), rgba(16,185,129,0.15))'
                      : 'rgba(15,23,42,0.6)',
                    border: refreshValue === opt.value
                      ? '1px solid rgba(14,165,233,0.4)'
                      : '1px solid rgba(255,255,255,0.07)',
                    color: refreshValue === opt.value ? '#38bdf8' : '#64748b',
                    boxShadow: refreshValue === opt.value ? '0 0 12px rgba(14,165,233,0.15)' : 'none',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-600">
              {refreshValue > 0
                ? `Dashboard will re-fetch the sheet every ${refreshValue} minutes automatically.`
                : 'Data fetches once on load. Use the ↻ button in the header to refresh manually.'}
            </p>
          </div>

          {/* Sheet structure */}
          <div className="rounded-xl overflow-hidden" style={{ ...glassBorder }}>
            <button
              className="flex items-center justify-between w-full px-4 py-3 text-sm font-medium transition-colors"
              style={{ color: '#94a3b8' }}
              onClick={() => setShowStructure(s => !s)}
            >
              <span>📋 Required Sheet Structure</span>
              <span className="text-xs">{showStructure ? '▲ Hide' : '▼ Show'}</span>
            </button>
            {showStructure && (
              <div className="px-4 pb-4 space-y-3 text-xs text-slate-400" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <p className="pt-3 text-slate-500">Row 1 = headers. Sheet must be public (View only).</p>
                {SHEET_TABS.map(s => (
                  <div key={s.tab} className="border-l-2 pl-3 mt-2" style={{ borderColor: 'rgba(14,165,233,0.3)' }}>
                    <p className="font-bold mb-0.5" style={{ color: '#38bdf8' }}>Tab: {s.tab}</p>
                    <p className="leading-relaxed text-slate-500">{s.cols}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex gap-3 px-6 py-4" style={{ borderTop: '1px solid rgba(255,255,255,0.07)' }}>
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl text-sm font-medium transition-colors"
            style={{ background: 'rgba(30,41,59,0.8)', color: '#94a3b8', border: '1px solid rgba(255,255,255,0.07)' }}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white transition-all"
            style={{
              background: 'linear-gradient(135deg, #0ea5e9, #0284c7)',
              boxShadow: '0 0 20px rgba(14,165,233,0.3)',
            }}
          >
            Save & Connect
          </button>
        </div>
      </div>
    </div>
  )
}

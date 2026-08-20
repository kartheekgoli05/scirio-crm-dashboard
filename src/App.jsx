import React, { useState, useMemo, useEffect, useRef, useCallback, lazy, Suspense } from 'react'
import TabNav from './components/TabNav'
import KpiCard from './components/KpiCard'
import SalesFunnel from './components/FunnelChart'
import { ActualVsTargetChart, LeadSourceDonut, IndustryBarChart, LeadTrendChart, DealStatusChart, OutreachRateChart } from './components/Charts'
import DataBackupRestore from './components/DataBackupRestore'
import EditTargets from './components/EditTargets'
import WeeklyPulse from './components/WeeklyPulse'
import PerformanceComparison from './components/PerformanceComparison'
import PipelineIntelligence from './components/PipelineIntelligence'
import SettingsPanel from './components/SettingsPanel'
import SkeletonLoader from './components/SkeletonLoader'
import { useSheetData, buildKpiTrends } from './hooks/useSheetData'
import { SEVERITY_STYLES, formatKpiValue, formatKpiGap, isThisWeek, KPI_DEFINITIONS } from './lib/kpiDefinitions'
import { useCrmContext } from './context/CrmContext'
import { DEFAULT_KPI_LIST } from './lib/kpiDefaults'

// Each tab's component ships in its own chunk, fetched only when that tab is first opened —
// previously all 10 tabs were bundled into one ~1.5MB file every visitor had to download and
// parse up front, regardless of which tab (if any) they actually used.
const Contacts         = lazy(() => import('./components/Contacts'))
const LeadTable        = lazy(() => import('./components/LeadTable'))
const DealAnalytics    = lazy(() => import('./components/DealAnalytics'))
const TeamPerformance  = lazy(() => import('./components/TeamPerformance'))
const KpiTable         = lazy(() => import('./components/KpiTable'))
const FreelancerTable  = lazy(() => import('./components/FreelancerTable'))
const ToolsROI         = lazy(() => import('./components/ToolsROI'))
const Reports          = lazy(() => import('./components/Reports'))
const MeetingNotes     = lazy(() => import('./components/MeetingNotes'))
const LeadStatusUpdate = lazy(() => import('./components/LeadStatusUpdate'))

// ── Date helpers ─────────────────────────────────────────────────────────────
const _M = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
const fmtShortDate = (d) => { const dt = new Date(d); return `${dt.getDate()} ${_M[dt.getMonth()]}` }

// Converts ISO week key like '2026-W24' → 'YYYY-MM-DD' (Monday of that week)
function weekKeyToMonday(wk) {
  const [yr, wn] = wk.split('-W').map(Number)
  const jan4 = new Date(yr, 0, 4)
  const mon  = new Date(jan4)
  mon.setDate(jan4.getDate() - ((jan4.getDay() + 6) % 7) + (wn - 1) * 7)
  return mon.toISOString().slice(0, 10)
}

// Maps kpiSnapshots keys (from Weekly Pulse) → kpiHistory KPI names (used by KpiTable)
const SNAP_KEY_TO_NAME = {
  newLeads:       'New Leads added',
  emailsSent:     'Emails Sent',
  meetingsBooked: 'Discovery calls',
  proposalsSent:  'Proposals sent',
  dealsWon:       'Closed Deal',
  revenuePipeline:'Revenue',
}

// ── KPI icons + unit detection ────────────────────────────────────────────────
const KPI_ICON_MAP = {
  'New Leads added':        '🎯',
  'Qualified Leads':        '✅',
  'Emails Sent':            '📧',
  'LinkedIn invites sent':  '💼',
  'Email Reply Received':   '💬',
  'LinkedIn acceptance':    '🤝',
  'Discovery calls':        '📞',
  'Qualified opportunities':'⭐',
  'Proposals sent':         '📄',
  'Revenue':                '💰',
  'Closed Deal':            '🏆',
}
const getKpiUnit = (name) => {
  if (name === 'Revenue') return 'currency'
  return 'count'
}

// ── Formulas: auto-computed from merged leads ─────────────────────────────────
// Each formula returns the actual value for that KPI from the spreadsheet data.
export const KPI_FORMULAS = {
  'New Leads added': {
    compute: (leads) => leads.filter(l => isThisWeek(l.dateAdded)).length,
    formula: 'COUNT leads where Date Added = this week',
  },
  'Qualified Leads': {
    compute: (leads) => leads.filter(l => l.qualifiedOpp).length,
    formula: 'COUNT leads where Qualified Opp = ✓',
  },
  'Emails Sent': {
    compute: (leads) => leads.filter(l => l.emailSent).length,
    formula: 'COUNT leads where Email Sent = ✓',
  },
  'LinkedIn invites sent': {
    compute: (leads) => leads.filter(l => l.linkedinInvite).length,
    formula: 'COUNT leads where LinkedIn Invite = ✓',
  },
  'Email Reply Received': {
    compute: (leads) => leads.filter(l => l.emailReplied).length,
    formula: 'COUNT leads where Email Replied = ✓',
  },
  'LinkedIn acceptance': {
    compute: (leads) => leads.filter(l => l.linkedinAccepted).length,
    formula: 'COUNT leads where LinkedIn Accepted = ✓',
  },
  'Discovery calls': {
    compute: (leads) => leads.filter(l => l.discoveryCall).length,
    formula: 'COUNT leads where Discovery Call = ✓',
  },
  'Qualified opportunities': {
    compute: (leads) => leads.filter(l => l.qualifiedOpp).length,
    formula: 'COUNT leads where Qualified Opp = ✓',
  },
  'Proposals sent': {
    compute: (leads) => leads.filter(l => l.proposalSent).length,
    formula: 'COUNT leads where Proposal Sent = ✓',
  },
  'Revenue': {
    // Excludes by Deal Status AND by Stage — a lead moved to a dead/lost stage still counts
    // otherwise, since Deal Status defaults to 'Active' and isn't always updated in step with Stage.
    compute: (leads) => leads
      .filter(l => l.dealStatus !== 'Lost' && !['Closed Lost', 'Dead Lead'].includes(l.stage))
      .reduce((s, l) => s + (l.pipelineValue || 0), 0),
    formula: 'SUM Pipeline Value where Deal Status ≠ Lost and Stage ≠ Closed Lost / Dead Lead',
  },
  'Closed Deal': {
    compute: (leads) => leads.filter(l => l.dealStatus === 'Won' || l.stage === 'Closed Won').length,
    formula: 'COUNT leads where Deal Status = Won',
  },
}

// ── Core builder: actuals auto-computed from leads, targets from Supabase ─────
function buildResolvedKpis(mergedLeads, kpiHistory, kpiRows) {
  const rows   = kpiRows || DEFAULT_KPI_LIST
  const sorted = [...kpiHistory].sort((a, b) => a.weekStart.localeCompare(b.weekStart))

  // Build WoW lookup from history
  const lastWeekMap = {}
  if (sorted.length) {
    const weeks    = [...new Set(sorted.map(r => r.weekStart))]
    const lastWeek = weeks[weeks.length - 1]
    sorted.filter(r => r.weekStart === lastWeek).forEach(r => { lastWeekMap[r.name] = r.actual })
  }

  return rows.map(row => {
    const name    = row.name
    const unit    = getKpiUnit(name)
    const target  = row.target ?? 0

    // Use manually-entered actual when explicitly set in KPI Tracker; otherwise auto-compute from leads
    const formulaDef = KPI_FORMULAS[name]
    const computed   = formulaDef ? formulaDef.compute(mergedLeads) : 0
    const actual     = row.actual !== undefined ? row.actual : computed
    const formula    = formulaDef ? formulaDef.formula : 'No formula — connect spreadsheet'

    const pct      = target > 0 ? (actual / target) * 100 : null
    const gap      = target > 0 ? actual - target : null
    const severity = pct === null ? 'no-target' : pct >= 100 ? 'on-track' : pct >= 75 ? 'close' : pct >= 50 ? 'behind' : 'critical'

    const lastWeekActual = lastWeekMap[name] ?? null
    const wowDelta       = lastWeekActual !== null ? actual - lastWeekActual : null
    const sparkline      = sorted.filter(r => r.name === name).slice(-8).map(r => r.actual)

    return {
      ...row,
      key:    row.id,
      label:  name,
      icon:   KPI_ICON_MAP[name] || '📊',
      unit,
      actual, target, pct, gap, severity, wowDelta, sparkline, formula,
      formattedActual: formatKpiValue(unit, actual),
      formattedTarget: formatKpiValue(unit, target),
      formattedGap:    formatKpiGap(unit, gap),
    }
  })
}

const SHEET_STRUCTURE = `Tab 1 — KPIs: KPI Name | Weekly Target | Actual
Tab 2 — Leads: Date Added | Company Name | Contact Name | Industry | Company Size | Source | Lead Status | Email Sent | LinkedIn Invite Sent | Email Replied | LinkedIn Accepted | Discovery Call | Qualified Opportunity | Proposal Sent | Pipeline Value | Deal Status | Follow Up Date | Notes | Assigned To
Tab 3 — Freelancers: Freelancer Name | New Leads Target | New Leads Actual | Emails Sent Target | Emails Sent Actual | LinkedIn Invite Target | LinkedIn Invite Actual | Event Leads Target | Event Leads Actual | Followups Done Target | Followups Done Actual | Meeting Setup Target | Meeting Setup Actual
Tab 4 — ToolsROI: Tool Name | Leads Generated | Emails Sent | Email Replied | Invites Sent | Invite Replied | Meetings Booked | Proposal Sent | Revenue Generated | Monthly Cost
Tab 5 — KPIHistory: Week Start | KPI Name | Target | Actual`

/* ── Save Toast ── */
function SaveToast() {
  const [visible, setVisible] = useState(false)
  const timerRef = useRef(null)

  useEffect(() => {
    const handler = () => {
      setVisible(true)
      clearTimeout(timerRef.current)
      timerRef.current = setTimeout(() => setVisible(false), 2000)
    }
    window.addEventListener('crm:saved', handler)
    return () => { window.removeEventListener('crm:saved', handler); clearTimeout(timerRef.current) }
  }, [])

  return (
    <div
      className="fixed bottom-5 right-5 z-[100] flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all duration-300"
      style={{
        background: 'rgba(16,185,129,0.15)',
        border: '1px solid rgba(16,185,129,0.35)',
        color: '#34d399',
        backdropFilter: 'blur(16px)',
        boxShadow: '0 4px 24px rgba(0,0,0,0.5)',
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(8px)',
        pointerEvents: 'none',
      }}
    >
      ✓ Saved to Supabase
    </div>
  )
}

function InfoBanner({ onClose }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <div style={{ background: 'rgba(14,165,233,0.08)', borderBottom: '1px solid rgba(14,165,233,0.15)' }}
      className="text-sm">
      <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 py-2.5 flex items-start gap-3">
        <span className="text-sky-400 flex-shrink-0 mt-0.5 text-base">ℹ</span>
        <div className="flex-1 min-w-0">
          <span className="text-sky-200">
            <strong>Google Sheets integration:</strong> Click the ⚙ icon to connect your live data.{' '}
          </span>
          <button
            onClick={() => setExpanded(e => !e)}
            className="text-sky-400 underline hover:text-sky-300 transition-colors"
          >
            {expanded ? 'Hide structure ▲' : 'View required sheet structure ▼'}
          </button>
          {expanded && (
            <pre className="mt-3 text-xs text-slate-400 rounded-xl p-3 overflow-x-auto whitespace-pre-wrap leading-relaxed"
              style={{ background: 'rgba(6,11,20,0.6)', border: '1px solid rgba(255,255,255,0.06)' }}>
              {SHEET_STRUCTURE}
            </pre>
          )}
        </div>
        <button onClick={onClose} className="text-slate-500 hover:text-slate-300 flex-shrink-0 transition-colors">✕</button>
      </div>
    </div>
  )
}

/* ── Data-load error banner — makes "failed to load" visibly different from "genuinely empty" ── */
function DataErrorBanner({ errors }) {
  if (!errors.length) return null
  return (
    <div style={{ background: 'rgba(239,68,68,0.1)', borderBottom: '1px solid rgba(239,68,68,0.25)' }} className="text-sm">
      <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 py-2.5 flex items-start gap-3">
        <span className="text-red-400 flex-shrink-0 mt-0.5 text-base">⚠</span>
        <div className="flex-1 min-w-0 text-red-200">
          <strong>Couldn't load: {errors.map(e => e.label).join(', ')}.</strong>{' '}
          <span className="text-red-300/80">Showing the last data that loaded successfully — try refreshing.</span>
        </div>
      </div>
    </div>
  )
}

/* ── Reusable glass section card ── */
function SectionCard({ title, icon, children, className = '' }) {
  return (
    <div
      className={`relative overflow-hidden rounded-2xl ${className}`}
      style={{
        background: 'linear-gradient(135deg, rgba(15,23,42,0.82) 0%, rgba(30,41,59,0.62) 100%)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        border: '1px solid rgba(255,255,255,0.07)',
        boxShadow: '0 4px 24px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.07)',
      }}
    >
      {/* Teal top accent line */}
      <div className="absolute top-0 left-0 right-0 h-px" style={{
        background: 'linear-gradient(90deg, transparent, rgba(14,165,233,0.5) 40%, rgba(16,185,129,0.4) 60%, transparent)',
      }} />

      {title && (
        <div className="px-5 py-3.5 flex items-center gap-2"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          {icon && <span>{icon}</span>}
          <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
        </div>
      )}
      <div className="p-5">{children}</div>
    </div>
  )
}

/* ── KPI Alert Bell ── */
const isOverdueDate  = (d) => d && new Date(d) < new Date(new Date().toDateString())
const isDueTodayDate = (d) => d && new Date(d).toDateString() === new Date().toDateString()

function AlertBell({ kpis, leads }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    const handler = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const behind   = kpis.filter(k => k.actual < k.target)
  const critical = behind.filter(k => (k.actual / k.target) < 0.5)
  const overdue  = (leads || []).filter(l => isOverdueDate(l.followUpDate))
  const dueToday = (leads || []).filter(l => isDueTodayDate(l.followUpDate))

  const totalAlerts = behind.length + overdue.length + dueToday.length

  if (totalAlerts === 0) return (
    <div className="flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full"
      style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.2)', color: '#34d399' }}>
      ✓ All on track
    </div>
  )

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        className="relative flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full transition-all"
        style={{
          background: (critical.length || overdue.length) ? 'rgba(239,68,68,0.12)' : 'rgba(245,158,11,0.12)',
          border: `1px solid ${(critical.length || overdue.length) ? 'rgba(239,68,68,0.3)' : 'rgba(245,158,11,0.3)'}`,
          color: (critical.length || overdue.length) ? '#f87171' : '#fbbf24',
        }}
      >
        🔔
        <span className="font-bold">{totalAlerts}</span>
        <span className="hidden sm:inline">alerts</span>
      </button>

      {open && (
        <div
          className="absolute right-0 top-full mt-2 w-72 rounded-2xl overflow-hidden z-50"
          style={{
            background: 'rgba(6,11,20,0.97)',
            border: '1px solid rgba(255,255,255,0.1)',
            boxShadow: '0 16px 48px rgba(0,0,0,0.7), 0 0 24px rgba(14,165,233,0.08)',
            backdropFilter: 'blur(20px)',
          }}
        >
          <div className="px-4 py-3 text-xs font-bold uppercase tracking-widest"
            style={{ borderBottom: '1px solid rgba(255,255,255,0.07)', color: '#64748b' }}>
            {totalAlerts} alerts &nbsp;·&nbsp;
            {dueToday.length > 0 && <span className="text-amber-400">{dueToday.length} due today &nbsp;·&nbsp;</span>}
            {behind.length} KPIs behind &nbsp;·&nbsp;
            <span className="text-red-400">{overdue.length} overdue</span>
          </div>
          <div className="max-h-72 overflow-y-auto scrollbar-thin">
            {dueToday.length > 0 && (
              <>
                <div className="px-4 py-2 text-[10px] font-bold uppercase tracking-widest"
                  style={{ background: 'rgba(245,158,11,0.08)', borderBottom: '1px solid rgba(255,255,255,0.04)', color: '#fbbf24' }}>
                  🔔 Follow-ups Due Today
                </div>
                {dueToday.map((l, i) => (
                  <div key={i} className="flex items-start justify-between px-4 py-3 hover:bg-white/5 transition-colors"
                    style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', background: 'rgba(245,158,11,0.03)' }}>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-amber-300 truncate">Follow up for {l.company}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">{l.contact}</p>
                    </div>
                    <span className="text-[10px] font-bold text-amber-400 flex-shrink-0 ml-2 mt-0.5">Today</span>
                  </div>
                ))}
              </>
            )}
            {overdue.length > 0 && (
              <>
                <div className="px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-red-400/70"
                  style={{ background: 'rgba(239,68,68,0.06)', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                  Overdue Follow-ups
                </div>
                {overdue.map((l, i) => (
                  <div key={i} className="flex items-center justify-between px-4 py-2.5 hover:bg-white/5 transition-colors"
                    style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                    <div className="min-w-0">
                      <p className="text-xs text-slate-200 font-semibold truncate">{l.company}</p>
                      <p className="text-[10px] text-slate-500">{l.contact}</p>
                    </div>
                    <span className="text-[10px] font-bold text-red-400 flex-shrink-0 ml-2">
                      ⚠ {fmtShortDate(l.followUpDate)}
                    </span>
                  </div>
                ))}
              </>
            )}
            {behind.length > 0 && (
              <>
                <div className="px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-amber-400/70"
                  style={{ background: 'rgba(245,158,11,0.06)', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                  KPIs Behind Target
                </div>
                {behind.map(k => {
                  const pct = Math.round((k.actual / k.target) * 100)
                  const isCrit = pct < 50
                  return (
                    <div key={k.name} className="flex items-center justify-between px-4 py-2.5 hover:bg-white/5 transition-colors"
                      style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                      <span className="text-xs text-slate-300 truncate mr-3">{k.name}</span>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <div className="w-14 h-1 rounded-full overflow-hidden" style={{ background: 'rgba(15,23,42,0.8)' }}>
                          <div className="h-full rounded-full" style={{ width: `${pct}%`, background: isCrit ? '#ef4444' : '#f59e0b' }} />
                        </div>
                        <span className={`text-xs font-bold w-8 text-right ${isCrit ? 'text-red-400' : 'text-amber-400'}`}>{pct}%</span>
                      </div>
                    </div>
                  )
                })}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/* ── Section label ── */
const SectionLabel = ({ children }) => (
  <div className="flex items-center gap-3 mb-4">
    <span className="text-xs font-bold uppercase tracking-widest text-slate-500">{children}</span>
    <div className="flex-1 h-px" style={{ background: 'linear-gradient(90deg, rgba(14,165,233,0.3), transparent)' }} />
  </div>
)

function ExecutiveDashboard({ kpis, leads, kpiHistory, resolvedKpis }) {
  const { trends, lastWeekMap } = useMemo(
    () => buildKpiTrends(kpis, kpiHistory),
    [kpis, kpiHistory]
  )

  // Health summary from resolvedKpis
  const onTrackCount  = resolvedKpis.filter(k => k.severity === 'on-track').length
  const criticalCount = resolvedKpis.filter(k => k.severity === 'critical').length
  const withPct       = resolvedKpis.filter(k => k.pct !== null)
  const avgPct        = withPct.length ? Math.round(withPct.reduce((s, k) => s + k.pct, 0) / withPct.length) : null
  const pipelineKpi   = resolvedKpis.find(k => k.name === 'Revenue')
  const pipelineVal   = pipelineKpi?.actual != null ? `₹${(pipelineKpi.actual / 100000).toFixed(1)}L` : null

  return (
    <div className="space-y-8">

      {/* ── Weekly health summary bar ── */}
      <div className="relative overflow-hidden rounded-2xl px-5 py-4"
        style={{
          background: 'linear-gradient(135deg,rgba(15,23,42,0.88) 0%,rgba(30,41,59,0.7) 100%)',
          backdropFilter: 'blur(20px)', border: '1px solid rgba(255,255,255,0.07)',
          boxShadow: '0 4px 24px rgba(0,0,0,0.35)',
        }}>
        <div className="absolute top-0 left-0 right-0 h-px"
          style={{ background: 'linear-gradient(90deg,transparent,rgba(14,165,233,0.6) 40%,rgba(16,185,129,0.5) 60%,transparent)' }} />

        <div className="flex flex-wrap items-center gap-4 sm:gap-8">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-0.5">Overall Achievement</p>
            <p className="text-2xl font-bold" style={{
              color: avgPct === null ? '#475569' : avgPct >= 100 ? '#10b981' : avgPct >= 75 ? '#f59e0b' : '#f97316',
              textShadow: avgPct >= 100 ? '0 0 16px rgba(16,185,129,0.4)' : 'none',
            }}>{avgPct !== null ? `${avgPct}%` : '—'}</p>
          </div>

          <div className="flex-1 hidden sm:block min-w-[120px]">
            <div className="flex justify-between text-[10px] text-slate-500 mb-1.5">
              <span>Week progress</span><span className="font-semibold">{avgPct !== null ? `${avgPct}%` : '—'}</span>
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ background: 'rgba(15,23,42,0.8)' }}>
              {avgPct !== null && (
                <div className={`h-full rounded-full transition-all duration-700 ${avgPct >= 100 ? 'bar-glow-emerald' : avgPct >= 75 ? 'bar-glow-amber' : 'bar-glow-orange'}`}
                  style={{ width: `${Math.min(avgPct, 100)}%` }} />
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-3 sm:gap-5">
            <div className="text-center">
              <p className="text-xl font-bold text-emerald-400">{onTrackCount}</p>
              <p className="text-[10px] text-slate-500">On Track</p>
            </div>
            <div className="text-center">
              <p className="text-xl font-bold" style={{ color: resolvedKpis.length - onTrackCount - criticalCount > 0 ? '#f59e0b' : '#475569' }}>
                {resolvedKpis.length - onTrackCount - criticalCount}
              </p>
              <p className="text-[10px] text-slate-500">Behind</p>
            </div>
            <div className="text-center">
              <p className="text-xl font-bold text-red-400">{criticalCount}</p>
              <p className="text-[10px] text-slate-500">Critical</p>
            </div>
            {pipelineVal && (
              <div className="text-center pl-3 sm:pl-5" style={{ borderLeft: '1px solid rgba(255,255,255,0.08)' }}>
                <p className="text-xl font-bold" style={{ color: '#38bdf8' }}>{pipelineVal}</p>
                <p className="text-[10px] text-slate-500">Pipeline</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div>
        <SectionLabel>Weekly KPI Summary</SectionLabel>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6 gap-3">
          {resolvedKpis.map(kpi => (
            <KpiCard key={kpi.key} kpi={kpi} />
          ))}
        </div>
      </div>

      {/* Charts row */}
      <div>
        <SectionLabel>Pipeline Analysis</SectionLabel>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ErrorBoundary><SectionCard title="Sales Funnel" icon="🔻">
            <SalesFunnel kpis={kpis} />
          </SectionCard></ErrorBoundary>
          <ErrorBoundary><SectionCard title="Actual vs Target" icon="📊">
            <ActualVsTargetChart kpis={kpis} />
            <div className="flex gap-5 mt-2 justify-center">
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <span className="w-3 h-2 rounded-sm inline-block" style={{ background: '#475569' }} /> Target
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <span className="w-3 h-2 rounded-sm inline-block" style={{ background: '#0ea5e9' }} /> Actual
              </div>
            </div>
          </SectionCard></ErrorBoundary>
        </div>
      </div>

      {/* Lead intelligence */}
      <div>
        <SectionLabel>Lead Intelligence</SectionLabel>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ErrorBoundary><SectionCard title="Lead Source Breakdown" icon="🍩">
            <LeadSourceDonut leads={leads} />
          </SectionCard></ErrorBoundary>
          <ErrorBoundary><SectionCard title="Industry Segmentation" icon="🏭">
            <IndustryBarChart leads={leads} />
          </SectionCard></ErrorBoundary>
        </div>
      </div>

      {/* Lead acquisition trend */}
      <div>
        <SectionLabel>Lead Acquisition Over Time</SectionLabel>
        <ErrorBoundary><SectionCard title="Weekly Leads Added + Cumulative Pipeline" icon="📈">
          <LeadTrendChart leads={leads} />
          <div className="flex gap-5 mt-3 justify-center">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <span className="w-6 h-0.5 rounded inline-block" style={{ background: '#0ea5e9' }} />
              Weekly new leads
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <span className="w-6 border-t border-dashed border-emerald-500 inline-block" />
              Cumulative total
            </div>
          </div>
        </SectionCard></ErrorBoundary>
      </div>

      {/* Outreach + Deal tracking */}
      <div>
        <SectionLabel>Outreach &amp; Deal Tracking</SectionLabel>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ErrorBoundary><SectionCard title="Outreach Conversion Rates" icon="📬">
            <OutreachRateChart leads={leads} />
          </SectionCard></ErrorBoundary>
          <ErrorBoundary><SectionCard title="Deal Status Distribution" icon="🎯">
            <DealStatusChart leads={leads} />
          </SectionCard></ErrorBoundary>
        </div>
      </div>

      {/* Performance comparison */}
      <div>
        <SectionLabel>Performance Comparison</SectionLabel>
        <ErrorBoundary><PerformanceComparison leads={leads} /></ErrorBoundary>
      </div>

      {/* Pipeline & deal intelligence */}
      <div>
        <SectionLabel>Pipeline &amp; Deal Intelligence</SectionLabel>
        <ErrorBoundary><PipelineIntelligence leads={leads} /></ErrorBoundary>
      </div>
    </div>
  )
}

/* ── Table wrapper ── */
function TableSection({ title, hint, children }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-white">{title}</h2>
        {hint && <p className="text-xs text-slate-500 hidden sm:block">{hint}</p>}
      </div>
      {children}
    </div>
  )
}

class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null } }
  static getDerivedStateFromError(e) { return { error: e.message } }
  componentDidCatch(error) {
    // A browser tab left open since before a new deploy can try to lazy-load a tab's JS chunk
    // by its old, now-replaced hashed filename (Vite renames chunks on every build). That's not
    // a real error — the fix is just a fresh copy of the current build, so reload once instead
    // of showing a scary crash screen. Guarded so a genuinely broken chunk doesn't reload forever.
    const isStaleChunk = /fetch dynamically imported module|error loading dynamically imported module/i.test(error?.message || '')
    if (isStaleChunk && !sessionStorage.getItem('crm_stale_chunk_reload')) {
      sessionStorage.setItem('crm_stale_chunk_reload', '1')
      window.location.reload()
    }
  }
  render() {
    if (this.state.error) return (
      <div className="glass rounded-2xl p-8 text-center space-y-3">
        <p className="text-2xl">⚠️</p>
        <p className="text-red-400 font-semibold">Something went wrong</p>
        <p className="text-red-400/60 text-sm">{this.state.error}</p>
        <button onClick={() => this.setState({ error: null })} className="text-xs text-sky-400 underline">Retry</button>
      </div>
    )
    return this.props.children
  }
}

export default function App() {
  const [activeTab,    setActiveTab]    = useState(0)
  const [showSettings, setShowSettings] = useState(false)
  const [showBanner,   setShowBanner]   = useState(true)
  const [showTargets,  setShowTargets]  = useState(false)
  const [showPulse,    setShowPulse]    = useState(false)

  const {
    kpis, leads, freelancers, tools, kpiHistory,
    loading, error, lastRefreshed,
    sheetId, setSheetId,
    refreshMins, setRefreshMins,
    refresh,
  } = useSheetData()

  const { dbLeads, addLead, updateLead, deleteLead, bulkAddLeads, refetchLeads, getOverrideMerged, updateOverride, kpiRows, setKpiRows, kpiSnapshots, statusUpdates, upsertStatusUpdate, dataErrors } = useCrmContext()
  const handleTabChange = useCallback((tab) => {
    setActiveTab(tab)
    if (tab === 2) refetchLeads()
  }, [refetchLeads])
  // Sheet leads get Supabase overrides applied; DB leads are already canonical
  const mergedLeads = useMemo(
    () => [...leads.map(getOverrideMerged), ...dbLeads],
    [leads, dbLeads, getOverrideMerged]
  )

  // Merge sheet kpiHistory with Supabase kpiSnapshots so Weekly Pulse data feeds Dashboard
  const mergedKpiHistory = useMemo(() => {
    const snapRows = (kpiSnapshots || []).flatMap(snap => {
      if (!snap.weekKey) return []
      const weekStart = weekKeyToMonday(snap.weekKey)
      return Object.entries(SNAP_KEY_TO_NAME)
        .filter(([key]) => snap[key] !== undefined)
        .map(([key, name]) => ({ weekStart, name, actual: snap[key] }))
    })
    const base = {}
    ;(kpiHistory || []).forEach(r => { base[`${r.weekStart}::${r.name}`] = r })
    snapRows.forEach(r => { base[`${r.weekStart}::${r.name}`] = r })
    return Object.values(base)
  }, [kpiHistory, kpiSnapshots])

  const resolvedKpis = useMemo(
    () => buildResolvedKpis(mergedLeads, mergedKpiHistory, kpiRows),
    [mergedLeads, mergedKpiHistory, kpiRows]
  )

  const sheetComputedValues = useMemo(() => {
    const out = {}
    KPI_DEFINITIONS.filter(k => k.sourceType === 'sheet').forEach(kpi => {
      out[kpi.key] = kpi.compute(mergedLeads)
    })
    return out
  }, [mergedLeads])

  const lastRefreshedLabel = lastRefreshed
    ? lastRefreshed.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
    : null

  return (
    <div className="min-h-screen text-white font-sans">
      <SaveToast />

      {/* ── Header ── */}
      <header
        className="sticky top-0 z-30"
        style={{
          background: 'rgba(6,11,20,0.90)',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
          borderBottom: '1px solid rgba(255,255,255,0.07)',
          boxShadow: '0 4px 30px rgba(0,0,0,0.4)',
        }}
      >
        <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          {/* Logo + title */}
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 text-base"
              style={{
                background: 'linear-gradient(135deg, rgba(14,165,233,0.25), rgba(16,185,129,0.15))',
                border: '1px solid rgba(14,165,233,0.35)',
                boxShadow: '0 0 16px rgba(14,165,233,0.2)',
              }}
            >
              🔬
            </div>
            <div>
              <h1
                className="text-lg sm:text-xl font-bold text-white leading-tight"
                style={{
                  fontFamily: '"Playfair Display", serif',
                  textShadow: '0 0 30px rgba(14,165,233,0.2)',
                }}
              >
                Sales Analytics &amp; CRM Dashboard
              </h1>
              <p className="text-[11px] text-slate-500 hidden sm:block tracking-wide">
                Lead Pipeline · KPI Tracking · Team Performance
              </p>
            </div>
          </div>

          {/* Right — alerts, refresh, settings */}
          <div className="flex items-center gap-2">
            {/* Demo / error badge */}
            {error && (
              <span className="hidden sm:flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full"
                style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)', color: '#f87171' }}>
                ⚠ Sheet error
              </span>
            )}

            {/* KPI Alert Bell */}
            <AlertBell kpis={resolvedKpis} leads={mergedLeads} />

            {/* Last refreshed + manual refresh */}
            {lastRefreshedLabel && (
              <span className="hidden md:block text-xs text-slate-600">Updated {lastRefreshedLabel}</span>
            )}
            <button
              onClick={refresh}
              disabled={loading}
              className="w-9 h-9 flex items-center justify-center rounded-xl text-slate-400 hover:text-white transition-all"
              style={{ background: 'rgba(30,41,59,0.7)', border: '1px solid rgba(255,255,255,0.08)' }}
              title="Refresh data"
            >
              <span className={loading ? 'animate-spin' : ''} style={{ display: 'inline-block' }}>↻</span>
            </button>

            {/* Data Backup & Restore */}
            <DataBackupRestore />

            {/* Settings */}
            <button
              onClick={() => setShowSettings(true)}
              className="w-9 h-9 flex items-center justify-center rounded-xl text-slate-400 hover:text-white transition-all"
              style={{ background: 'rgba(30,41,59,0.7)', border: '1px solid rgba(255,255,255,0.08)' }}
              title="Settings"
            >
              ⚙
            </button>
          </div>
        </div>
      </header>

      {/* Data-load error banner */}
      <DataErrorBanner errors={dataErrors} />

      {/* Info Banner */}
      {showBanner && <InfoBanner onClose={() => setShowBanner(false)} />}

      {/* Tab Nav */}
      <TabNav active={activeTab} onChange={handleTabChange} />

      {/* Main content */}
      <main className="max-w-screen-2xl mx-auto px-4 sm:px-6 py-8">
        {loading ? (
          <SkeletonLoader />
        ) : (
          <ErrorBoundary key={activeTab}>
          <Suspense fallback={<SkeletonLoader />}>
            {activeTab === 0 && <ExecutiveDashboard kpis={resolvedKpis} leads={mergedLeads} kpiHistory={mergedKpiHistory} resolvedKpis={resolvedKpis} />}
            {activeTab === 1 && <Contacts />}
            {activeTab === 2 && (
              <LeadTable
                leads={leads}
                dbLeads={dbLeads}
                addLead={addLead}
                updateLead={updateLead}
                deleteLead={deleteLead}
                bulkAddLeads={bulkAddLeads}
                getOverrideMerged={getOverrideMerged}
                updateOverride={updateOverride}
              />
            )}
            {activeTab === 3 && <DealAnalytics leads={mergedLeads} />}
            {activeTab === 4 && <TeamPerformance leads={mergedLeads} />}
            {activeTab === 5 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-white">KPI Tracker</h2>
                    <p className="text-xs text-slate-500 mt-0.5">Click Name, Target or Actual to edit · All changes sync to Supabase</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setShowTargets(true)}
                      className="text-xs font-semibold px-3 py-2 rounded-xl transition-all hover:opacity-80"
                      style={{ background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.3)', color: '#fbbf24' }}>
                      🎯 Set Targets
                    </button>
                    <button onClick={() => setShowPulse(true)}
                      className="text-xs font-semibold px-3 py-2 rounded-xl transition-all hover:opacity-80"
                      style={{ background: 'rgba(14,165,233,0.12)', border: '1px solid rgba(14,165,233,0.3)', color: '#38bdf8' }}>
                      📊 Log Weekly Data
                    </button>
                  </div>
                </div>
                <KpiTable resolvedKpis={resolvedKpis} rows={kpiRows} setRows={setKpiRows} kpiHistory={mergedKpiHistory} />
              </div>
            )}
            {activeTab === 6 && <FreelancerTable freelancers={freelancers} />}
            {activeTab === 7 && <ToolsROI tools={tools} leads={mergedLeads} />}
            {activeTab === 8 && <Reports kpis={resolvedKpis} leads={mergedLeads} kpiHistory={kpiHistory} />}
            {activeTab === 9 && <MeetingNotes leads={mergedLeads} />}
            {activeTab === 10 && (
              <LeadStatusUpdate
                leads={mergedLeads}
                updateOverride={updateOverride}
                statusUpdates={statusUpdates}
                upsertStatusUpdate={upsertStatusUpdate}
              />
            )}
          </Suspense>
          </ErrorBoundary>
        )}
      </main>

      {/* Edit Targets */}
      {showTargets && (
        <EditTargets
          resolvedKpis={resolvedKpis}
          leads={mergedLeads}
          kpiRows={kpiRows}
          setKpiRows={setKpiRows}
          onClose={() => setShowTargets(false)}
          onSaved={() => setShowTargets(false)}
        />
      )}

      {/* Weekly Pulse */}
      {showPulse && (
        <WeeklyPulse
          sheetComputedValues={sheetComputedValues}
          onClose={() => setShowPulse(false)}
          onSaved={() => setShowPulse(false)}
        />
      )}

      {/* Settings */}
      {showSettings && (
        <SettingsPanel
          sheetId={sheetId}
          refreshMins={refreshMins}
          onSave={({ sheetId: id, refreshMins: mins }) => {
            setSheetId(id)
            setRefreshMins(mins)
            setShowSettings(false)
          }}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  )
}

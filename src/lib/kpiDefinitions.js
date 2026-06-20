// ── ISO week helpers ──────────────────────────────────────────────────────────
export function getISOWeekKey(date) {
  const d = new Date(date)
  if (isNaN(d)) return null
  // Thursday in current week decides the year
  const thu = new Date(d)
  thu.setDate(d.getDate() - ((d.getDay() + 6) % 7) + 3)
  const jan4 = new Date(thu.getFullYear(), 0, 4)
  const weekNum = 1 + Math.round((thu - jan4) / 604800000)
  return `${thu.getFullYear()}-W${String(weekNum).padStart(2, '0')}`
}

export const getCurrentWeekKey = () => getISOWeekKey(new Date())

export const isThisWeek = (dateStr) => {
  if (!dateStr) return false
  try { return getISOWeekKey(new Date(dateStr)) === getCurrentWeekKey() } catch { return false }
}

// ── KPI Definitions ───────────────────────────────────────────────────────────
// sourceType: 'sheet' = auto-computed from leads | 'pulse' = manual weekly entry

export const KPI_DEFINITIONS = [
  {
    key: 'newLeads',
    label: 'New Leads / Week',
    icon: '🎯',
    sourceType: 'sheet',
    compute: (leads) => leads.filter(l => isThisWeek(l.dateAdded)).length,
    unit: 'count',
    description: 'Leads added to the pipeline this week',
  },
  {
    key: 'revenuePipeline',
    label: 'Revenue Pipeline',
    icon: '💰',
    sourceType: 'sheet',
    compute: (leads) => leads.reduce((sum, l) => sum + (l.pipelineValue || 0), 0),
    unit: 'currency',
    description: 'Total value of all active + won pipeline',
  },
  {
    key: 'dealsWon',
    label: 'Deals Won',
    icon: '🏆',
    sourceType: 'sheet',
    compute: (leads) => leads.filter(l => l.dealStatus === 'Won').length,
    unit: 'count',
    description: 'Total closed-won deals',
  },
  {
    key: 'winRate',
    label: 'Win Rate %',
    icon: '📈',
    sourceType: 'sheet',
    compute: (leads) => {
      const closed = leads.filter(l => ['Won', 'Lost'].includes(l.dealStatus))
      if (!closed.length) return 0
      return Math.round((leads.filter(l => l.dealStatus === 'Won').length / closed.length) * 100)
    },
    unit: 'percent',
    description: 'Won / (Won + Lost) × 100',
  },
  {
    key: 'callsMade',
    label: 'Calls Made',
    icon: '📞',
    sourceType: 'pulse',
    unit: 'count',
    description: 'Discovery + follow-up calls this week',
  },
  {
    key: 'emailsSent',
    label: 'Emails Sent',
    icon: '📧',
    sourceType: 'pulse',
    unit: 'count',
    description: 'Outbound emails sent this week',
  },
  {
    key: 'replyRate',
    label: 'Reply Rate %',
    icon: '💬',
    sourceType: 'pulse',
    unit: 'percent',
    description: 'Email replies / emails sent × 100',
  },
  {
    key: 'linkedinConnections',
    label: 'LinkedIn Connects',
    icon: '💼',
    sourceType: 'pulse',
    unit: 'count',
    description: 'New LinkedIn connection requests accepted',
  },
  {
    key: 'linkedinMessages',
    label: 'LinkedIn Messages',
    icon: '✉️',
    sourceType: 'pulse',
    unit: 'count',
    description: 'LinkedIn messages sent this week',
  },
  {
    key: 'meetingsBooked',
    label: 'Meetings Booked',
    icon: '📅',
    sourceType: 'pulse',
    unit: 'count',
    description: 'Discovery / demo calls scheduled this week',
  },
  {
    key: 'proposalsSent',
    label: 'Proposals Sent',
    icon: '📄',
    sourceType: 'pulse',
    unit: 'count',
    description: 'Proposals sent to prospects this week',
  },
]

// ── Formatting ────────────────────────────────────────────────────────────────
export const formatKpiValue = (unit, value) => {
  if (value === null || value === undefined) return '—'
  if (unit === 'currency') return `₹${(value / 100000).toFixed(1)}L`
  if (unit === 'percent')  return `${Math.round(value)}%`
  return Number(value).toLocaleString('en-IN')
}

export const formatKpiGap = (unit, gap) => {
  if (gap === null) return null
  const abs  = Math.abs(gap)
  const sign = gap >= 0 ? '+' : '−'
  if (unit === 'currency') return `${sign}₹${(abs / 100000).toFixed(1)}L`
  if (unit === 'percent')  return `${sign}${Math.round(abs)}%`
  return `${sign}${Math.round(abs)}`
}

export const getSeverity = (pct) => {
  if (pct === null) return 'no-target'
  if (pct >= 100)   return 'on-track'
  if (pct >= 75)    return 'close'
  if (pct >= 50)    return 'behind'
  return 'critical'
}

export const SEVERITY_STYLES = {
  'on-track':  { color: '#10b981', badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25', barClass: 'bar-glow-emerald', accent: 'accent-top-teal',   label: 'On Track', icon: '✓', gapBg: 'rgba(16,185,129,0.08)',  gapBorder: 'rgba(16,185,129,0.2)'  },
  'close':     { color: '#f59e0b', badge: 'bg-amber-500/15 text-amber-400 border-amber-500/25',       barClass: 'bar-glow-amber',   accent: 'accent-top-amber',  label: 'Close',    icon: '↑', gapBg: 'rgba(245,158,11,0.08)',   gapBorder: 'rgba(245,158,11,0.2)'  },
  'behind':    { color: '#f97316', badge: 'bg-orange-500/15 text-orange-400 border-orange-500/25',     barClass: 'bar-glow-orange',  accent: 'accent-top-orange', label: 'Behind',   icon: '↓', gapBg: 'rgba(249,115,22,0.08)',   gapBorder: 'rgba(249,115,22,0.2)'  },
  'critical':  { color: '#ef4444', badge: 'bg-red-500/15 text-red-400 border-red-500/25',             barClass: 'bar-glow-red',     accent: 'accent-top-red',    label: 'Critical', icon: '⚠', gapBg: 'rgba(239,68,68,0.08)',    gapBorder: 'rgba(239,68,68,0.2)'   },
  'no-target': { color: '#64748b', badge: 'bg-slate-700/40 text-slate-400 border-slate-600/30',       barClass: 'bar-glow-amber',   accent: 'accent-top-amber',  label: 'No Target',icon: '○', gapBg: 'rgba(100,116,139,0.06)', gapBorder: 'rgba(100,116,139,0.15)' },
}

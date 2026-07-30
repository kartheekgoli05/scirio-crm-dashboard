import React, { useMemo, useState } from 'react'

const TERMINAL_STAGES   = new Set(['Closed Won', 'Closed Lost', 'Dead Lead'])
const TERMINAL_STATUSES = new Set(['Won', 'Lost'])

const STUCK_DAYS = {
  'Cold Email Outreach to be sent': 7,
  'Intro Email to be sent':         7,
  'Follow up needed':               10,
  'Ready to call':                  7,
  'Meeting Scheduled':              5,
  'Proposal Prep':                  5,
  'Proposal Sent / Discussion':     14,
  'Proposal Follow Up':             14,
  'Negotiation':                    7,
  'On Hold':                        60,
}

function daysSince(dateStr) {
  if (!dateStr) return 0
  return Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000))
}

function startOfWeek(d) {
  const dt = new Date(d), day = dt.getDay()
  dt.setDate(dt.getDate() + (day === 0 ? -6 : 1 - day))
  dt.setHours(0, 0, 0, 0); return dt
}

const fmtPipe = v => v >= 100000 ? `₹${(v/100000).toFixed(1)}L` : v > 0 ? `₹${(v/1000).toFixed(0)}K` : '—'

const glass = {
  background: 'linear-gradient(135deg,rgba(15,23,42,0.85) 0%,rgba(30,41,59,0.65) 100%)',
  backdropFilter: 'blur(20px)', border: '1px solid rgba(255,255,255,0.07)',
  boxShadow: '0 4px 24px rgba(0,0,0,0.35)',
}

const ROW_BORDER = { borderBottom: '1px solid rgba(255,255,255,0.04)' }

export default function PipelineIntelligence({ leads }) {
  const [stuckExpanded, setStuckExpanded] = useState(false)
  const [coldExpanded,  setColdExpanded]  = useState(false)

  // ── Stuck deals ─────────────────────────────────────────────────────────────
  const stuckDeals = useMemo(() => leads
    .filter(l => !TERMINAL_STAGES.has(l.stage) && !TERMINAL_STATUSES.has(l.dealStatus))
    .map(l => {
      const days = daysSince(l.dateAdded)
      const threshold = STUCK_DAYS[l.stage] || 14
      return { ...l, days, threshold, isStuck: days > threshold }
    })
    .filter(l => l.isStuck)
    .sort((a, b) => b.days - a.days)
  , [leads])

  // ── Cold leads ───────────────────────────────────────────────────────────────
  const coldLeads = useMemo(() => leads
    .filter(l =>
      l.emailSent && !l.emailReplied &&
      !TERMINAL_STAGES.has(l.stage) && !TERMINAL_STATUSES.has(l.dealStatus) &&
      daysSince(l.dateAdded) > 21
    )
    .sort((a, b) => daysSince(b.dateAdded) - daysSince(a.dateAdded))
  , [leads])

  // ── High-value opportunities ─────────────────────────────────────────────────
  const highValue = useMemo(() => {
    const active = leads.filter(l =>
      (l.pipelineValue || 0) > 0 &&
      !TERMINAL_STAGES.has(l.stage) && !TERMINAL_STATUSES.has(l.dealStatus)
    ).sort((a, b) => (b.pipelineValue || 0) - (a.pipelineValue || 0))
    if (!active.length) return []
    const cutoff = active[Math.max(0, Math.floor(active.length * 0.25) - 1)]?.pipelineValue || 0
    return active.filter(l => (l.pipelineValue || 0) >= cutoff).slice(0, 10)
  }, [leads])

  // ── Funnel drop-off analysis ─────────────────────────────────────────────────
  const funnelSteps = useMemo(() => {
    const total = leads.length
    const steps = [
      { label: 'Total Leads',   count: total },
      { label: 'Email Sent',    count: leads.filter(l => l.emailSent).length },
      { label: 'Reply Received',count: leads.filter(l => l.emailReplied).length },
      { label: 'Discovery Call',count: leads.filter(l => l.discoveryCall).length },
      { label: 'Proposal Sent', count: leads.filter(l => l.proposalSent).length },
      { label: 'Won',           count: leads.filter(l => l.dealStatus === 'Won' || l.stage === 'Closed Won').length },
    ]
    return steps.map((s, i) => ({
      ...s,
      prev:       i > 0 ? steps[i-1].count : null,
      dropOffPct: i > 0 && steps[i-1].count > 0 ? Math.round((1 - s.count / steps[i-1].count) * 100) : 0,
      overallPct: total > 0 ? Math.round(s.count / total * 100) : 0,
    }))
  }, [leads])

  // ── Proactive recommendations ────────────────────────────────────────────────
  const recommendations = useMemo(() => {
    const recs = []
    const now = new Date()
    const y = now.getFullYear(), m = now.getMonth()

    // Monthly revenue pace
    const daysInMonth = new Date(y, m+1, 0).getDate()
    const progress    = now.getDate() / daysInMonth
    if (progress > 0.1) {
      const thisMonth = leads.filter(l => { const d = new Date(l.dateAdded || 0); return d.getFullYear() === y && d.getMonth() === m })
      const lastMonth = leads.filter(l => { const d = new Date(l.dateAdded || 0); const pm = m === 0 ? 11 : m-1, py = m === 0 ? y-1 : y; return d.getFullYear() === py && d.getMonth() === pm })
      const currPipe  = thisMonth.reduce((s, l) => s + (l.pipelineValue || 0), 0)
      const lastPipe  = lastMonth.reduce((s, l) => s + (l.pipelineValue || 0), 0)
      if (lastPipe > 0) {
        const expected = lastPipe * progress
        const pacePct  = Math.round(currPipe / expected * 100)
        if (pacePct < 60) {
          recs.push({ type: 'warning', icon: '📉', title: `Revenue pace is ${100 - pacePct}% behind`, body: `At this point last month you had ₹${(expected/100000).toFixed(1)}L in pipeline. This month you're at ₹${(currPipe/100000).toFixed(1)}L.` })
        }
      }
    }

    // Proposal stage stuck
    const proposalStuck = stuckDeals.filter(l => l.stage === 'Proposal Sent / Discussion' || l.stage === 'Proposal Follow Up')
    if (proposalStuck.length > 0) {
      recs.push({
        type: 'warning', icon: '⏳',
        title: `${proposalStuck.length} deal${proposalStuck.length > 1 ? 's' : ''} stuck in Proposal stage`,
        body: `${proposalStuck.slice(0, 3).map(l => l.company).join(', ')}${proposalStuck.length > 3 ? ` + ${proposalStuck.length - 3} more` : ''} — outstanding for over 14 days without a decision.`,
      })
    }

    // Funnel big drop-offs
    funnelSteps.slice(1).forEach((step, i) => {
      if (step.dropOffPct >= 70 && step.prev > 3) {
        const prevLabel = funnelSteps[i].label
        recs.push({
          type: 'info', icon: '🔻',
          title: `Conversion from ${prevLabel} → ${step.label} has dropped ${step.dropOffPct}%`,
          body: `Only ${step.count} of ${step.prev} leads (${100 - step.dropOffPct}%) make it to ${step.label}. This is your biggest funnel bottleneck.`,
        })
      }
    })

    // Cold leads volume
    if (coldLeads.length >= 3) {
      recs.push({
        type: 'info', icon: '🧊',
        title: `${coldLeads.length} leads have gone cold`,
        body: `Emailed but no reply in 21+ days: ${coldLeads.slice(0, 3).map(l => l.company).join(', ')}${coldLeads.length > 3 ? ` and ${coldLeads.length - 3} more` : ''}. Try a different channel.`,
      })
    }

    // High-value not progressing
    const hvNoCall = highValue.filter(l => !l.discoveryCall && daysSince(l.dateAdded) > 14)
    if (hvNoCall.length > 0) {
      recs.push({
        type: 'opportunity', icon: '⭐',
        title: `${hvNoCall.length} high-value lead${hvNoCall.length > 1 ? 's' : ''} need immediate attention`,
        body: `${fmtPipe(hvNoCall.reduce((s, l) => s + (l.pipelineValue || 0), 0))} pipeline with no discovery call yet. Top: ${hvNoCall[0].company}${hvNoCall.length > 1 ? ` + ${hvNoCall.length - 1} more` : ''}.`,
      })
    }

    // Weekly call conversion drop
    const thisMonday = startOfWeek(now)
    const lastMonday = new Date(thisMonday.getTime() - 7 * 86400000)
    const thisWeek   = leads.filter(l => l.dateAdded && new Date(l.dateAdded) >= thisMonday)
    const lastWeek   = leads.filter(l => { const d = new Date(l.dateAdded || 0); return d >= lastMonday && d < thisMonday })
    if (thisWeek.length > 0 && lastWeek.length > 0) {
      const thisRate = Math.round(thisWeek.filter(l => l.discoveryCall).length / thisWeek.length * 100)
      const lastRate = Math.round(lastWeek.filter(l => l.discoveryCall).length / lastWeek.length * 100)
      if (lastRate > 0 && lastRate - thisRate >= 20) {
        recs.push({
          type: 'warning', icon: '📞',
          title: `Lead → Call conversion dropped ${lastRate - thisRate}% this week`,
          body: `This week: ${thisRate}% vs last week: ${lastRate}%. Only ${thisWeek.filter(l => l.discoveryCall).length} of ${thisWeek.length} new leads reached discovery call.`,
        })
      }
    }

    return recs
  }, [leads, stuckDeals, coldLeads, highValue, funnelSteps])

  const REC_STYLE = {
    warning:     { bg: 'rgba(239,68,68,0.07)',   border: 'rgba(239,68,68,0.22)',   title: '#fca5a5' },
    info:        { bg: 'rgba(14,165,233,0.06)',  border: 'rgba(14,165,233,0.2)',   title: '#7dd3fc' },
    opportunity: { bg: 'rgba(16,185,129,0.07)',  border: 'rgba(16,185,129,0.2)',   title: '#6ee7b7' },
  }

  return (
    <div className="space-y-5">

      {/* ── Recommendations ──────────────────────────────────────────────────── */}
      {recommendations.length === 0 ? (
        <div className="flex items-center gap-2.5 rounded-2xl px-4 py-3"
          style={{ background: 'rgba(16,185,129,0.06)', border: '1px solid rgba(16,185,129,0.15)' }}>
          <span>✅</span>
          <p className="text-sm text-emerald-400 font-semibold">Pipeline is healthy — no critical alerts</p>
        </div>
      ) : (
        <div className="space-y-2">
          {recommendations.map((r, i) => {
            const s = REC_STYLE[r.type]
            return (
              <div key={i} className="flex items-start gap-3 rounded-2xl px-4 py-3"
                style={{ background: s.bg, border: `1px solid ${s.border}` }}>
                <span className="text-lg flex-shrink-0 mt-0.5">{r.icon}</span>
                <div>
                  <p className="text-sm font-bold" style={{ color: s.title }}>{r.title}</p>
                  <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{r.body}</p>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ── Funnel drop-off analysis ──────────────────────────────────────────── */}
      <div className="relative overflow-hidden rounded-2xl" style={glass}>
        <div className="absolute top-0 left-0 right-0 h-px"
          style={{ background: 'linear-gradient(90deg,transparent,rgba(14,165,233,0.5) 40%,rgba(16,185,129,0.4) 60%,transparent)' }} />
        <div className="px-5 py-3.5" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <h4 className="text-sm font-semibold text-slate-200">Funnel Drop-off Analysis</h4>
          <p className="text-[10px] text-slate-500 mt-0.5">Red bars = stages losing more than 50% of leads</p>
        </div>
        <div className="p-5 space-y-4">
          {funnelSteps.slice(1).map((step, i) => {
            const isBig = step.dropOffPct >= 50
            return (
              <div key={step.label}>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-300 font-medium">{funnelSteps[i].label} → {step.label}</span>
                  <div className="flex items-center gap-4">
                    <span className="text-slate-500 tabular-nums">{step.count} / {step.prev}</span>
                    <span className="font-bold tabular-nums w-20 text-right" style={{ color: isBig ? '#f87171' : '#34d399' }}>
                      {isBig ? '▼' : '▲'} {step.dropOffPct}% drop
                    </span>
                    <span className="text-slate-500 tabular-nums w-16 text-right">{step.overallPct}% overall</span>
                  </div>
                </div>
                <div className="h-2 rounded-full overflow-hidden" style={{ background: 'rgba(15,23,42,0.7)' }}>
                  <div className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${step.overallPct}%`,
                      background: isBig
                        ? 'linear-gradient(90deg,#b91c1c,#ef4444)'
                        : 'linear-gradient(90deg,#059669,#10b981)',
                    }} />
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* ── Stuck deals + High-value side by side ─────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

        {/* Stuck deals */}
        <div className="relative overflow-hidden rounded-2xl" style={glass}>
          <div className="absolute top-0 left-0 right-0 h-px"
            style={{ background: 'linear-gradient(90deg,transparent,rgba(249,115,22,0.5) 40%,rgba(239,68,68,0.4) 60%,transparent)' }} />
          <div className="px-5 py-3.5 flex items-center justify-between" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            <div>
              <h4 className="text-sm font-semibold text-slate-200">Stuck in Stage</h4>
              <p className="text-[10px] text-slate-500 mt-0.5">Active leads exceeding per-stage time limit</p>
            </div>
            <span className="text-xs font-bold px-2 py-0.5 rounded-full"
              style={{ background: stuckDeals.length > 0 ? 'rgba(249,115,22,0.15)' : 'rgba(16,185,129,0.1)', color: stuckDeals.length > 0 ? '#fdba74' : '#34d399', border: `1px solid ${stuckDeals.length > 0 ? 'rgba(249,115,22,0.3)' : 'rgba(16,185,129,0.2)'}` }}>
              {stuckDeals.length} stuck
            </span>
          </div>
          {stuckDeals.length === 0 ? (
            <div className="p-6 text-center text-slate-500 text-xs">No stuck deals — pipeline is moving well</div>
          ) : (
            <>
              {(stuckExpanded ? stuckDeals : stuckDeals.slice(0, 6)).map((l, i) => (
                <div key={l._id || l.company} style={{ ...ROW_BORDER, ...(i === 0 ? {} : {}) }}
                  className="px-5 py-3 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{l.company}</p>
                    <p className="text-[10px] text-slate-500 mt-0.5 truncate">{l.stage}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-xs font-bold text-orange-400">{l.days}d</p>
                    {(l.pipelineValue || 0) > 0 && <p className="text-[10px] text-sky-400">{fmtPipe(l.pipelineValue)}</p>}
                  </div>
                </div>
              ))}
              {stuckDeals.length > 6 && (
                <button onClick={() => setStuckExpanded(e => !e)}
                  className="w-full py-2.5 text-xs text-slate-500 hover:text-slate-300 transition-colors"
                  style={ROW_BORDER}>
                  {stuckExpanded ? '▲ Show less' : `▼ Show ${stuckDeals.length - 6} more`}
                </button>
              )}
            </>
          )}
        </div>

        {/* High-value opps */}
        <div className="relative overflow-hidden rounded-2xl" style={glass}>
          <div className="absolute top-0 left-0 right-0 h-px"
            style={{ background: 'linear-gradient(90deg,transparent,rgba(16,185,129,0.5) 40%,rgba(14,165,233,0.4) 60%,transparent)' }} />
          <div className="px-5 py-3.5 flex items-center justify-between" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            <div>
              <h4 className="text-sm font-semibold text-slate-200">High-Value Opportunities</h4>
              <p className="text-[10px] text-slate-500 mt-0.5">Top 25% by pipeline value — prioritise these</p>
            </div>
            <span className="text-xs font-bold px-2 py-0.5 rounded-full"
              style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.2)', color: '#34d399' }}>
              ⭐ Top {highValue.length}
            </span>
          </div>
          {highValue.length === 0 ? (
            <div className="p-6 text-center text-slate-500 text-xs">No pipeline values set on active leads</div>
          ) : (
            highValue.slice(0, 6).map((l, i) => (
              <div key={l._id || l.company} style={ROW_BORDER} className="px-5 py-3 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{l.company}</p>
                  <p className="text-[10px] text-slate-500 mt-0.5 truncate">{l.stage}</p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-xs font-bold text-emerald-400">{fmtPipe(l.pipelineValue)}</p>
                  {!l.discoveryCall && <p className="text-[10px] text-amber-400">⚠ No call yet</p>}
                  {l.discoveryCall && !l.proposalSent && <p className="text-[10px] text-sky-400">Need proposal</p>}
                </div>
              </div>
            ))
          )}
        </div>

      </div>

      {/* ── Cold leads ─────────────────────────────────────────────────────────── */}
      {coldLeads.length > 0 && (
        <div className="relative overflow-hidden rounded-2xl" style={glass}>
          <div className="absolute top-0 left-0 right-0 h-px"
            style={{ background: 'linear-gradient(90deg,transparent,rgba(100,116,139,0.4) 50%,transparent)' }} />
          <div className="px-5 py-3.5 flex items-center justify-between" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            <div>
              <h4 className="text-sm font-semibold text-slate-200">Gone Cold</h4>
              <p className="text-[10px] text-slate-500 mt-0.5">Emailed but no reply in 21+ days</p>
            </div>
            <span className="text-xs font-bold px-2 py-0.5 rounded-full"
              style={{ background: 'rgba(100,116,139,0.15)', border: '1px solid rgba(100,116,139,0.3)', color: '#94a3b8' }}>
              {coldLeads.length} leads
            </span>
          </div>
          <div>
            {(coldExpanded ? coldLeads : coldLeads.slice(0, 5)).map((l, i) => (
              <div key={l._id || l.company} style={ROW_BORDER} className="px-5 py-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{l.company}</p>
                  <p className="text-[10px] text-slate-500 mt-0.5 truncate">{l.contact || l.stage}</p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-xs font-bold text-slate-400">{daysSince(l.dateAdded)}d silent</p>
                  {(l.pipelineValue || 0) > 0 && <p className="text-[10px] text-sky-400">{fmtPipe(l.pipelineValue)}</p>}
                </div>
              </div>
            ))}
            {coldLeads.length > 5 && (
              <button onClick={() => setColdExpanded(e => !e)}
                className="w-full py-2.5 text-xs text-slate-500 hover:text-slate-300 transition-colors"
                style={ROW_BORDER}>
                {coldExpanded ? '▲ Show less' : `▼ Show ${coldLeads.length - 5} more`}
              </button>
            )}
          </div>
        </div>
      )}

    </div>
  )
}

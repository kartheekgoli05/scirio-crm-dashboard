import React, { useState, useMemo } from 'react'

const M = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

// ── Date helpers ──────────────────────────────────────────────────────────────
// Weeks run Wednesday → Tuesday (anchor day 3), not the calendar-standard Monday start.
function startOfWeek(d) {
  const dt = new Date(d), day = dt.getDay()
  const offset = (day - 3 + 7) % 7   // days since the most recent Wednesday
  dt.setDate(dt.getDate() - offset)
  dt.setHours(0, 0, 0, 0); return dt
}
function endOfDay(d) {
  const dt = new Date(d); dt.setHours(23, 59, 59, 999); return dt
}
function addDays(d, n) { return new Date(d.getTime() + n * 86400000) }

function weekRangesInMonth(year, month) {
  const ranges = [], first = new Date(year, month, 1), last = new Date(year, month + 1, 0)
  let cur = startOfWeek(first), wn = 1
  while (cur <= last) {
    const wEnd = endOfDay(addDays(cur, 6))
    const rStart = cur < first ? new Date(first) : new Date(cur)
    const rEnd   = wEnd > last  ? endOfDay(new Date(last)) : wEnd
    ranges.push({
      label: `W${wn} (${rStart.getDate()} ${M[rStart.getMonth()]}–${rEnd.getDate()} ${M[rEnd.getMonth()]})`,
      start: rStart, end: rEnd,
    })
    cur = addDays(cur, 7); wn++
  }
  return ranges
}

function monthRangesInQuarter(year, q) {
  return [0,1,2].map(i => {
    const mo = q * 3 + i
    return { label: `${M[mo]} ${year}`, start: new Date(year, mo, 1), end: endOfDay(new Date(year, mo + 1, 0)) }
  })
}

function quarterRangesInHalf(year, h) {
  return (h === 0 ? [0,1] : [2,3]).map(q => ({
    label: `Q${q+1} ${year}`,
    start: new Date(year, q*3, 1), end: endOfDay(new Date(year, q*3+3, 0)),
  }))
}

function halfRangesInYear(year) {
  return [
    { label: `H1 ${year}`, start: new Date(year, 0, 1), end: endOfDay(new Date(year, 5, 30)) },
    { label: `H2 ${year}`, start: new Date(year, 6, 1), end: endOfDay(new Date(year, 11, 31)) },
  ]
}

function periodBounds(type, now) {
  const y = now.getFullYear(), m = now.getMonth()
  const q = Math.floor(m / 3), h = m < 6 ? 0 : 1

  if (type === 'Weekly') {
    const curMon = startOfWeek(now), curSun = endOfDay(addDays(curMon, 6))
    const prevMon = addDays(curMon, -7)
    return {
      current:  { start: curMon, end: curSun, label: 'This Week' },
      previous: { start: prevMon, end: endOfDay(addDays(prevMon, 6)), label: 'Last Week' },
      breakdown: null,
    }
  }
  if (type === 'Monthly') {
    const pm = m === 0 ? 11 : m - 1, py = m === 0 ? y - 1 : y
    return {
      current:  { start: new Date(y, m, 1), end: endOfDay(new Date(y, m+1, 0)), label: `${M[m]} ${y}` },
      previous: { start: new Date(py, pm, 1), end: endOfDay(new Date(py, pm+1, 0)), label: `${M[pm]} ${py}` },
      breakdown: { label: 'Weekly breakdown within', ranges: weekRangesInMonth(y, m) },
    }
  }
  if (type === 'Quarterly') {
    const pq = q === 0 ? 3 : q-1, py = q === 0 ? y-1 : y
    return {
      current:  { start: new Date(y, q*3, 1), end: endOfDay(new Date(y, q*3+3, 0)), label: `Q${q+1} ${y}` },
      previous: { start: new Date(py, pq*3, 1), end: endOfDay(new Date(py, pq*3+3, 0)), label: `Q${pq+1} ${py}` },
      breakdown: { label: 'Monthly breakdown within', ranges: monthRangesInQuarter(y, q) },
    }
  }
  if (type === 'Half-Yearly') {
    const ph = h === 0 ? 1 : 0, py = h === 0 ? y-1 : y
    const curStart  = h === 0 ? new Date(y, 0, 1) : new Date(y, 6, 1)
    const curEnd    = h === 0 ? endOfDay(new Date(y, 5, 30)) : endOfDay(new Date(y, 11, 31))
    const prevStart = ph === 0 ? new Date(py, 0, 1) : new Date(py, 6, 1)
    const prevEnd   = ph === 0 ? endOfDay(new Date(py, 5, 30)) : endOfDay(new Date(py, 11, 31))
    return {
      current:  { start: curStart, end: curEnd, label: `H${h+1} ${y}` },
      previous: { start: prevStart, end: prevEnd, label: `H${ph+1} ${py}` },
      breakdown: { label: 'Quarterly breakdown within', ranges: quarterRangesInHalf(y, h) },
    }
  }
  // Yearly
  return {
    current:  { start: new Date(y, 0, 1), end: endOfDay(new Date(y, 11, 31)), label: `${y}` },
    previous: { start: new Date(y-1, 0, 1), end: endOfDay(new Date(y-1, 11, 31)), label: `${y-1}` },
    breakdown: { label: 'Half-yearly breakdown within', ranges: halfRangesInYear(y) },
  }
}

// ── Metrics ───────────────────────────────────────────────────────────────────
function inRange(dateStr, start, end) {
  if (!dateStr) return false
  const d = new Date(dateStr)
  return d >= start && d <= end
}

function computeMetrics(leads, start, end) {
  const sl = leads.filter(l => inRange(l.dateAdded, start, end))
  const emailSent    = sl.filter(l => l.emailSent).length
  const emailReplied = sl.filter(l => l.emailReplied).length
  const linkedinSent = sl.filter(l => l.linkedinInvite).length
  const won          = sl.filter(l => l.dealStatus === 'Won' || l.stage === 'Closed Won').length
  return {
    leads:     sl.length,
    emails:    emailSent,
    linkedin:  linkedinSent,
    replies:   emailReplied,
    calls:     sl.filter(l => l.discoveryCall).length,
    proposals: sl.filter(l => l.proposalSent).length,
    won,
    pipeline:  sl.reduce((s, l) => s + (l.pipelineValue || 0), 0),
    replyRate: emailSent > 0 ? Math.round(emailReplied / emailSent * 100) : 0,
    convRate:  sl.length > 0 ? Math.round(won / sl.length * 100) : 0,
  }
}

// ── Delta + verdict ───────────────────────────────────────────────────────────
function deltaInfo(curr, prev) {
  const abs = curr - prev
  const pct = prev > 0 ? Math.round(abs / prev * 100) : (curr > 0 ? 100 : 0)
  const v = Math.abs(pct) >= 60
    ? 'anomalous'
    : pct > 15 ? 'improving'
    : pct >  3 ? 'slight growth'
    : pct >= -3 ? 'flat'
    : 'declining'
  return { abs, pct, verdict: v }
}

const V = {
  'improving':     { color: '#34d399', bg: 'rgba(16,185,129,0.12)',  b: 'rgba(16,185,129,0.28)'  },
  'slight growth': { color: '#6ee7b7', bg: 'rgba(16,185,129,0.07)',  b: 'rgba(16,185,129,0.18)'  },
  'flat':          { color: '#94a3b8', bg: 'rgba(148,163,184,0.08)', b: 'rgba(148,163,184,0.2)'  },
  'declining':     { color: '#f87171', bg: 'rgba(239,68,68,0.1)',    b: 'rgba(239,68,68,0.25)'   },
  'anomalous':     { color: '#fbbf24', bg: 'rgba(245,158,11,0.12)',  b: 'rgba(245,158,11,0.3)'   },
}

const fmtPipe = v => v >= 100000 ? `₹${(v/100000).toFixed(1)}L` : v > 0 ? `₹${(v/1000).toFixed(0)}K` : '₹0'

const METRICS = [
  { key: 'leads',     label: 'New Leads',   fmt: v => v,        pipeKey: false },
  { key: 'emails',    label: 'Emails Sent', fmt: v => v,        pipeKey: false },
  { key: 'linkedin',  label: 'LinkedIn Sent', fmt: v => v,      pipeKey: false },
  { key: 'replies',   label: 'Replies',     fmt: v => v,        pipeKey: false },
  { key: 'calls',     label: 'Disc. Calls', fmt: v => v,        pipeKey: false },
  { key: 'proposals', label: 'Proposals',   fmt: v => v,        pipeKey: false },
  { key: 'won',       label: 'Won',         fmt: v => v,        pipeKey: false },
  { key: 'pipeline',  label: 'Pipeline',    fmt: fmtPipe,       pipeKey: true  },
  { key: 'replyRate', label: 'Reply Rate',  fmt: v => `${v}%`,  pipeKey: false },
  { key: 'convRate',  label: 'Conv. Rate',  fmt: v => `${v}%`,  pipeKey: false },
]

const glass = {
  background: 'linear-gradient(135deg,rgba(15,23,42,0.85) 0%,rgba(30,41,59,0.65) 100%)',
  backdropFilter: 'blur(20px)', border: '1px solid rgba(255,255,255,0.07)',
  boxShadow: '0 4px 24px rgba(0,0,0,0.35)',
}

export default function PerformanceComparison({ leads }) {
  const [period, setPeriod] = useState('Monthly')
  const now = useMemo(() => new Date(), [])

  const bounds = useMemo(() => periodBounds(period, now), [period, now])
  const curr   = useMemo(() => computeMetrics(leads, bounds.current.start, bounds.current.end),  [leads, bounds])
  const prev   = useMemo(() => computeMetrics(leads, bounds.previous.start, bounds.previous.end),[leads, bounds])

  const breakdownRows = useMemo(() => {
    if (!bounds.breakdown) return null
    return bounds.breakdown.ranges.map(r => ({
      label: r.label,
      m: computeMetrics(leads, r.start, r.end),
    }))
  }, [leads, bounds])

  return (
    <div className="space-y-4">

      {/* Period selector */}
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Compare</span>
        <div className="flex gap-1.5 flex-wrap">
          {['Weekly','Monthly','Quarterly','Half-Yearly','Yearly'].map(p => (
            <button key={p} onClick={() => setPeriod(p)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold transition-all"
              style={{
                background: period === p ? 'rgba(14,165,233,0.18)' : 'rgba(255,255,255,0.04)',
                border: `1px solid ${period === p ? 'rgba(14,165,233,0.38)' : 'rgba(255,255,255,0.08)'}`,
                color: period === p ? '#38bdf8' : '#64748b',
              }}>
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* Period labels */}
      <div className="grid grid-cols-2 gap-3">
        {[
          { meta: bounds.current,  accent: '#38bdf8', label: 'Current',  border: 'rgba(14,165,233,0.25)', m: curr },
          { meta: bounds.previous, accent: '#64748b', label: 'Previous', border: 'rgba(100,116,139,0.2)', m: prev },
        ].map(({ meta, accent, label, border, m }) => (
          <div key={label} className="rounded-2xl p-4" style={{ ...glass, borderColor: border }}>
            <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: accent }}>{label}</p>
            <p className="text-sm font-bold text-white">{meta.label}</p>
            <div className="flex gap-4 mt-2">
              <div><p className="text-lg font-bold" style={{ color: accent }}>{m.leads}</p><p className="text-[10px] text-slate-500">leads</p></div>
              <div><p className="text-lg font-bold" style={{ color: accent }}>{fmtPipe(m.pipeline)}</p><p className="text-[10px] text-slate-500">pipeline</p></div>
              <div><p className="text-lg font-bold" style={{ color: accent }}>{m.won}</p><p className="text-[10px] text-slate-500">won</p></div>
            </div>
          </div>
        ))}
      </div>

      {/* Comparison table */}
      <div className="relative overflow-hidden rounded-2xl" style={glass}>
        <div className="absolute top-0 left-0 right-0 h-px"
          style={{ background: 'linear-gradient(90deg,transparent,rgba(14,165,233,0.5) 40%,rgba(16,185,129,0.4) 60%,transparent)' }} />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', background: 'rgba(15,23,42,0.5)' }}>
                {['Metric', bounds.current.label, bounds.previous.label, 'Change', 'Verdict'].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-widest"
                    style={{ color: h === bounds.current.label ? '#38bdf8' : '#475569' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {METRICS.map((metric, i) => {
                const c = curr[metric.key], p = prev[metric.key]
                const { abs, pct, verdict } = deltaInfo(c, p)
                const vs = V[verdict]
                const absLabel = metric.pipeKey
                  ? `${abs >= 0 ? '+' : ''}${fmtPipe(Math.abs(abs))}`
                  : `${abs >= 0 ? '+' : ''}${abs}`
                return (
                  <tr key={metric.key} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', background: i % 2 ? 'rgba(255,255,255,0.015)' : 'transparent' }}>
                    <td className="px-4 py-3 font-semibold text-slate-300">{metric.label}</td>
                    <td className="px-4 py-3 text-right font-bold text-white tabular-nums">{metric.fmt(c)}</td>
                    <td className="px-4 py-3 text-right text-slate-500 tabular-nums">{metric.fmt(p)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-xs">
                      <span style={{ color: abs >= 0 ? '#34d399' : '#f87171' }}>
                        {absLabel} ({pct >= 0 ? '+' : ''}{pct}%)
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-start">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold capitalize whitespace-nowrap"
                          style={{ background: vs.bg, border: `1px solid ${vs.b}`, color: vs.color }}>
                          {verdict}
                        </span>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sub-period breakdown */}
      {breakdownRows && breakdownRows.length > 0 && (
        <div className="relative overflow-hidden rounded-2xl" style={glass}>
          <div className="absolute top-0 left-0 right-0 h-px"
            style={{ background: 'linear-gradient(90deg,transparent,rgba(16,185,129,0.4) 50%,transparent)' }} />
          <div className="px-5 py-3.5" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            <h4 className="text-sm font-semibold text-slate-200">{bounds.breakdown.label} {bounds.current.label}</h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', background: 'rgba(15,23,42,0.5)' }}>
                  {['Period','Leads','Emails','LinkedIn','Replies','Calls','Proposals','Won','Pipeline'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-widest text-slate-500">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {breakdownRows.map(({ label, m }, i) => (
                  <tr key={label} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', background: i % 2 ? 'rgba(255,255,255,0.015)' : 'transparent' }}>
                    <td className="px-4 py-3 font-semibold text-slate-200 whitespace-nowrap">{label}</td>
                    <td className="px-4 py-3 text-right font-bold text-white tabular-nums">{m.leads}</td>
                    <td className="px-4 py-3 text-right text-slate-400 tabular-nums">{m.emails}</td>
                    <td className="px-4 py-3 text-right text-slate-400 tabular-nums">{m.linkedin}</td>
                    <td className="px-4 py-3 text-right text-slate-400 tabular-nums">{m.replies}</td>
                    <td className="px-4 py-3 text-right text-slate-400 tabular-nums">{m.calls}</td>
                    <td className="px-4 py-3 text-right text-slate-400 tabular-nums">{m.proposals}</td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-400 tabular-nums">{m.won}</td>
                    <td className="px-4 py-3 text-right font-bold text-sky-400 tabular-nums">{fmtPipe(m.pipeline)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

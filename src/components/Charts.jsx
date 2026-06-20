import React, { useMemo } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
  LineChart, Line, Area, AreaChart, ReferenceLine,
} from 'recharts'

const SHORT_NAMES = {
  'New Leads added':       'New Leads',
  'Qualified Leads':       'Qualified',
  'Emails Sent':           'Emails',
  'LinkedIn invites sent': 'LI Invites',
  'Email Reply Received':  'Email RPR',
  'LinkedIn acceptance':   'LI Accept',
  'Discovery calls':       'Disc. Calls',
  'Qualified opportunities':'Qual. Opps',
  'Proposals sent':        'Proposals',
  'Revenue':               'Revenue',
  'Closed Deal':           'Closed',
}

/* ── Shared tooltip shell ── */
const TooltipBox = ({ children }) => (
  <div style={{
    background: 'rgba(15,23,42,0.95)',
    border: '1px solid rgba(14,165,233,0.25)',
    borderRadius: 12,
    padding: '10px 14px',
    boxShadow: '0 8px 32px rgba(0,0,0,0.5), 0 0 16px rgba(14,165,233,0.1)',
    fontSize: 12,
    backdropFilter: 'blur(12px)',
  }}>
    {children}
  </div>
)

const BAR_TOOLTIP = ({ active, payload }) => {
  if (!active || !payload?.length) return null
  const d = payload[0]?.payload
  if (!d) return null
  return (
    <TooltipBox>
      <p style={{ fontWeight: 700, color: '#f1f5f9', marginBottom: 6 }}>{d.fullName}</p>
      <p style={{ color: '#94a3b8' }}>
        Target: <span style={{ color: '#cbd5e1' }}>{d.rawTarget?.toLocaleString('en-IN')}</span>
      </p>
      <p style={{ color: '#0ea5e9' }}>
        Actual: <span style={{ color: '#fff' }}>{d.rawActual?.toLocaleString('en-IN')}</span>
      </p>
      <p style={{ color: '#94a3b8', marginTop: 4 }}>
        Progress:{' '}
        <span style={{ color: d.actual >= 100 ? '#10b981' : '#f59e0b', fontWeight: 700 }}>
          {d.actual}%
        </span>
      </p>
    </TooltipBox>
  )
}

const PIE_TOOLTIP = ({ active, payload }) => {
  if (!active || !payload?.length) return null
  const d = payload[0]
  return (
    <TooltipBox>
      <p style={{ fontWeight: 700, color: '#f1f5f9' }}>{d.name}</p>
      <p style={{ color: d.payload?.fill || '#0ea5e9', marginTop: 3 }}>
        {d.payload?.count ?? d.value} leads &nbsp;
        <span style={{ color: '#94a3b8' }}>({d.value}%)</span>
      </p>
    </TooltipBox>
  )
}

const IND_TOOLTIP = ({ active, payload }) => {
  if (!active || !payload?.length) return null
  return (
    <TooltipBox>
      <p style={{ fontWeight: 700, color: '#f1f5f9' }}>{payload[0]?.payload?.name}</p>
      <p style={{ color: '#0ea5e9', marginTop: 3 }}>{payload[0].value} leads</p>
    </TooltipBox>
  )
}

/* ── Actual vs Target bar chart ── */
export function ActualVsTargetChart({ kpis }) {
  const data = kpis.map(k => ({
    name:      SHORT_NAMES[k.name] || k.name,
    fullName:  k.name,
    target:    100,
    actual:    Math.round((k.actual / k.target) * 100),
    rawTarget: k.target,
    rawActual: k.actual,
  }))

  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 44 }} barGap={3} barCategoryGap="28%">
        <defs>
          <linearGradient id="targetGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor="#475569" stopOpacity={0.9} />
            <stop offset="100%" stopColor="#334155" stopOpacity={0.6} />
          </linearGradient>
          <linearGradient id="actualGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor="#38bdf8" stopOpacity={1} />
            <stop offset="100%" stopColor="#0284c7" stopOpacity={0.85} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
        <XAxis
          dataKey="name"
          tick={{ fill: '#64748b', fontSize: 9.5 }}
          angle={-40}
          textAnchor="end"
          interval={0}
          axisLine={{ stroke: 'rgba(255,255,255,0.06)' }}
          tickLine={false}
        />
        <YAxis
          domain={[0, 130]}
          tick={{ fill: '#64748b', fontSize: 10 }}
          tickFormatter={v => `${v}%`}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip content={<BAR_TOOLTIP />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
        <Bar dataKey="target" fill="url(#targetGrad)" name="Target" radius={[3, 3, 0, 0]} maxBarSize={14} />
        <Bar dataKey="actual" fill="url(#actualGrad)" name="Actual" radius={[3, 3, 0, 0]} maxBarSize={14} />
      </BarChart>
    </ResponsiveContainer>
  )
}

/* ── Donut colors ── */
const DONUT_COLORS = ['#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#f43f5e']

const buildSourceData = (leads) => {
  if (!leads?.length) return []
  const counts = {}
  leads.forEach(l => { counts[l.source] = (counts[l.source] || 0) + 1 })
  const total = leads.length
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({ name, value: Math.round((count / total) * 100), count }))
}

const buildIndustryData = (leads) => {
  if (!leads?.length) return []
  const counts = {}
  leads.forEach(l => { counts[l.industry] = (counts[l.industry] || 0) + 1 })
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({ name, count }))
}

/* ── Lead Source Donut ── */
export function LeadSourceDonut({ leads }) {
  const data  = buildSourceData(leads)
  const total = leads?.length ?? 0

  return (
    <div className="relative">
      <ResponsiveContainer width="100%" height={270}>
        <PieChart>
          <defs>
            {DONUT_COLORS.map((color, i) => (
              <radialGradient key={i} id={`slice${i}`} cx="50%" cy="50%" r="50%">
                <stop offset="0%"   stopColor={color} stopOpacity={1}   />
                <stop offset="100%" stopColor={color} stopOpacity={0.75} />
              </radialGradient>
            ))}
          </defs>
          <Pie
            data={data}
            cx="50%"
            cy="44%"
            innerRadius={68}
            outerRadius={108}
            paddingAngle={3}
            dataKey="value"
            labelLine={false}
            strokeWidth={0}
          >
            {data.map((entry, i) => (
              <Cell
                key={i}
                fill={`url(#slice${i})`}
                stroke={DONUT_COLORS[i % DONUT_COLORS.length]}
                strokeWidth={1}
                strokeOpacity={0.4}
              />
            ))}
          </Pie>
          <Tooltip content={<PIE_TOOLTIP />} />
          <Legend
            iconType="circle"
            iconSize={8}
            formatter={v => <span style={{ color: '#94a3b8', fontSize: 12 }}>{v}</span>}
          />
        </PieChart>
      </ResponsiveContainer>

      {/* Center overlay */}
      <div
        className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none"
        style={{ paddingBottom: 55 }}
      >
        <span style={{
          fontSize: 28, fontWeight: 800, color: '#f1f5f9', lineHeight: 1,
          textShadow: '0 0 20px rgba(14,165,233,0.5)',
        }}>
          {total}
        </span>
        <span style={{ fontSize: 11, color: '#64748b', marginTop: 4, letterSpacing: '0.05em' }}>
          TOTAL LEADS
        </span>
      </div>
    </div>
  )
}

/* ── Industry horizontal bar ── */
export function IndustryBarChart({ leads }) {
  const data = buildIndustryData(leads)

  return (
    <ResponsiveContainer width="100%" height={270}>
      <BarChart
        data={data}
        layout="vertical"
        margin={{ top: 4, right: 32, left: 8, bottom: 4 }}
      >
        <defs>
          <linearGradient id="indGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%"   stopColor="#0ea5e9" stopOpacity={1}   />
            <stop offset="100%" stopColor="#10b981" stopOpacity={0.85} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" horizontal={false} />
        <XAxis
          type="number"
          tick={{ fill: '#64748b', fontSize: 11 }}
          allowDecimals={false}
          axisLine={{ stroke: 'rgba(255,255,255,0.06)' }}
          tickLine={false}
        />
        <YAxis
          type="category"
          dataKey="name"
          tick={{ fill: '#94a3b8', fontSize: 11 }}
          width={122}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip content={<IND_TOOLTIP />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
        <Bar
          dataKey="count"
          fill="url(#indGrad)"
          radius={[0, 6, 6, 0]}
          maxBarSize={22}
          label={{ position: 'right', fill: '#64748b', fontSize: 11 }}
        />
      </BarChart>
    </ResponsiveContainer>
  )
}

/* ── Lead Acquisition Over Time ── */
const getWeekStart = (dateStr) => {
  const d = new Date(dateStr)
  if (isNaN(d)) return null
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  return d.toISOString().slice(0, 10)
}

const LEAD_TOOLTIP = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div style={{
      background: 'rgba(15,23,42,0.95)',
      border: '1px solid rgba(14,165,233,0.25)',
      borderRadius: 12,
      padding: '10px 14px',
      boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
      fontSize: 12,
      backdropFilter: 'blur(12px)',
    }}>
      <p style={{ color: '#94a3b8', marginBottom: 4 }}>Week of {label}</p>
      <p style={{ color: '#0ea5e9', fontWeight: 700 }}>{payload[0].value} leads added</p>
      {payload[1] && (
        <p style={{ color: '#10b981', marginTop: 2 }}>Cumulative: {payload[1].value}</p>
      )}
    </div>
  )
}

/* ── Deal Status Distribution ── */
const DEAL_STATUS_COLORS = {
  'Won':         '#10b981',
  'Closed Won':  '#10b981',
  'Active':      '#0ea5e9',
  'Qualified':   '#8b5cf6',
  'Proposal':    '#f59e0b',
  'Lost':        '#ef4444',
  'Closed Lost': '#ef4444',
  'Dead Lead':   '#64748b',
}
const STATUS_ORDER = ['Won','Closed Won','Qualified','Proposal','Active','Lost','Closed Lost','Dead Lead']

export function DealStatusChart({ leads }) {
  const data = useMemo(() => {
    if (!leads?.length) return []
    const counts = {}
    const pipeline = {}
    leads.forEach(l => {
      const s = l.dealStatus || 'Active'
      counts[s]   = (counts[s]   || 0) + 1
      pipeline[s] = (pipeline[s] || 0) + (l.pipelineValue || 0)
    })
    return STATUS_ORDER
      .filter(s => counts[s])
      .map(s => ({
        name:     s,
        count:    counts[s],
        pipeline: Math.round((pipeline[s] || 0) / 100000 * 10) / 10,
        fill:     DEAL_STATUS_COLORS[s] || '#64748b',
      }))
  }, [leads])

  if (!data.length) return <div className="text-center py-8 text-slate-600 text-sm">No deal data yet</div>

  const total = data.reduce((s, d) => s + d.count, 0)

  return (
    <div className="flex flex-col gap-4">
      <ResponsiveContainer width="100%" height={180}>
        <PieChart>
          <Pie data={data} cx="50%" cy="50%" innerRadius={52} outerRadius={80}
            paddingAngle={3} dataKey="count" strokeWidth={0}>
            {data.map((d, i) => <Cell key={i} fill={d.fill} fillOpacity={0.85} />)}
          </Pie>
          <Tooltip content={({ active, payload }) => {
            if (!active || !payload?.length) return null
            const d = payload[0].payload
            return (
              <TooltipBox>
                <p style={{ fontWeight: 700, color: d.fill }}>{d.name}</p>
                <p style={{ color: '#cbd5e1', marginTop: 3 }}>{d.count} leads · {Math.round(d.count/total*100)}%</p>
                {d.pipeline > 0 && <p style={{ color: '#38bdf8', marginTop: 2 }}>₹{d.pipeline}L pipeline</p>}
              </TooltipBox>
            )
          }} />
        </PieChart>
      </ResponsiveContainer>
      <div className="grid grid-cols-2 gap-1.5">
        {data.map(d => (
          <div key={d.name} className="flex items-center gap-2 px-2 py-1 rounded-lg"
            style={{ background: `${d.fill}10`, border: `1px solid ${d.fill}25` }}>
            <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: d.fill }} />
            <span className="text-xs text-slate-400 truncate">{d.name}</span>
            <span className="text-xs font-bold ml-auto" style={{ color: d.fill }}>{d.count}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ── Outreach Conversion Rates ── */
export function OutreachRateChart({ leads }) {
  const stats = useMemo(() => {
    if (!leads?.length) return null
    const total     = leads.length
    const pct       = (n) => total > 0 ? Math.round((n / total) * 100) : 0
    const emailSent = leads.filter(l => l.emailSent).length
    const emailReply= leads.filter(l => l.emailReplied).length
    const liSent    = leads.filter(l => l.linkedinInvite).length
    const liAccept  = leads.filter(l => l.linkedinAccepted).length
    const discovery = leads.filter(l => l.discoveryCall).length
    const proposal  = leads.filter(l => l.proposalSent).length
    const won       = leads.filter(l => ['Won','Closed Won'].includes(l.dealStatus)).length

    return [
      { label: 'Email Sent',        value: pct(emailSent),  raw: emailSent,  color: '#0ea5e9', greenAt: 60 },
      { label: 'Email Reply',        value: emailSent > 0 ? Math.round(emailReply/emailSent*100) : 0, raw: emailReply, color: '#38bdf8', greenAt: 20 },
      { label: 'LinkedIn Invite',    value: pct(liSent),    raw: liSent,     color: '#8b5cf6', greenAt: 50 },
      { label: 'LinkedIn Accept',    value: liSent > 0 ? Math.round(liAccept/liSent*100) : 0, raw: liAccept, color: '#a78bfa', greenAt: 20 },
      { label: 'Discovery Call',     value: pct(discovery), raw: discovery,  color: '#f59e0b', greenAt: 20 },
      { label: 'Proposal Sent',      value: pct(proposal),  raw: proposal,   color: '#fb923c', greenAt: 15 },
      { label: 'Closed Won',         value: pct(won),       raw: won,        color: '#10b981', greenAt: 10 },
    ]
  }, [leads])

  if (!stats) return <div className="text-center py-8 text-slate-600 text-sm">No lead data yet</div>

  return (
    <div className="space-y-2.5">
      {stats.map(s => {
        const isGood = s.value >= s.greenAt
        return (
          <div key={s.label} className="flex items-center gap-3">
            <span className="text-xs text-slate-500 w-28 shrink-0">{s.label}</span>
            <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full rounded-full transition-all duration-700"
                style={{ width: `${Math.min(s.value, 100)}%`, background: isGood ? s.color : s.value > 0 ? '#f59e0b' : '#374151',
                  boxShadow: isGood ? `0 0 6px ${s.color}80` : 'none' }} />
            </div>
            <div className="flex items-center gap-1.5 w-16 justify-end">
              <span className="text-xs font-bold tabular-nums" style={{ color: isGood ? s.color : s.value > 0 ? '#fbbf24' : '#475569' }}>
                {s.value}%
              </span>
              <span className="text-[10px] text-slate-600">({s.raw})</span>
            </div>
          </div>
        )
      })}
      <p className="text-[10px] text-slate-600 pt-1">% of total leads · email/LinkedIn reply % relative to sent</p>
    </div>
  )
}

export function LeadTrendChart({ leads }) {
  if (!leads?.length) return null

  // Group by calendar week
  const weekMap = {}
  leads.forEach(l => {
    if (!l.dateAdded) return
    const wk = getWeekStart(l.dateAdded)
    if (!wk) return
    weekMap[wk] = (weekMap[wk] || 0) + 1
  })

  let cumulative = 0
  const data = Object.entries(weekMap)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([week, count]) => {
      cumulative += count
      const d = new Date(week)
      const _CM = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
      const label = `${d.getDate()} ${_CM[d.getMonth()]}`
      return { week: label, count, cumulative }
    })

  if (data.length < 2) return null

  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 4 }}>
        <defs>
          <linearGradient id="leadAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor="#0ea5e9" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#0ea5e9" stopOpacity={0.01} />
          </linearGradient>
          <linearGradient id="cumulAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor="#10b981" stopOpacity={0.2} />
            <stop offset="100%" stopColor="#10b981" stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
        <XAxis
          dataKey="week"
          tick={{ fill: '#64748b', fontSize: 11 }}
          axisLine={{ stroke: 'rgba(255,255,255,0.06)' }}
          tickLine={false}
        />
        <YAxis
          tick={{ fill: '#64748b', fontSize: 10 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip content={<LEAD_TOOLTIP />} cursor={{ stroke: 'rgba(14,165,233,0.2)', strokeWidth: 1 }} />
        <Area
          type="monotone"
          dataKey="count"
          stroke="#0ea5e9"
          strokeWidth={2}
          fill="url(#leadAreaGrad)"
          dot={{ fill: '#0ea5e9', r: 3, strokeWidth: 0 }}
          activeDot={{ r: 5, fill: '#0ea5e9', filter: 'drop-shadow(0 0 6px #0ea5e9)' }}
          name="Weekly leads"
        />
        <Area
          type="monotone"
          dataKey="cumulative"
          stroke="#10b981"
          strokeWidth={1.5}
          strokeDasharray="4 3"
          fill="url(#cumulAreaGrad)"
          dot={false}
          name="Cumulative"
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

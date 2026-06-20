import React, { useMemo, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts'

const fmt = v => v ? `₹${(v / 100000).toFixed(1)}L` : '₹0'
const pct = (n, d) => d > 0 ? Math.round((n / d) * 100) : 0

const ACTIVITIES = [
  { key: 'emailSent',        label: 'Email'     },
  { key: 'linkedinInvite',   label: 'LI Invite' },
  { key: 'emailReplied',     label: 'Reply'     },
  { key: 'linkedinAccepted', label: 'LI Accept' },
  { key: 'discoveryCall',    label: 'Discovery' },
  { key: 'qualifiedOpp',     label: 'Qualified' },
  { key: 'proposalSent',     label: 'Proposal'  },
]

const COLORS = ['#0ea5e9', '#10b981', '#a855f7', '#f59e0b', '#ec4899', '#ef4444', '#06b6d4']

const glass = {
  background: 'linear-gradient(135deg, rgba(15,23,42,0.85) 0%, rgba(30,41,59,0.65) 100%)',
  backdropFilter: 'blur(20px)', border: '1px solid rgba(255,255,255,0.07)',
  boxShadow: '0 4px 24px rgba(0,0,0,0.35)',
}

const SectionLabel = ({ children }) => (
  <div className="flex items-center gap-3 mb-4">
    <span className="text-xs font-bold uppercase tracking-widest text-slate-500">{children}</span>
    <div className="flex-1 h-px" style={{ background: 'linear-gradient(90deg, rgba(14,165,233,0.3), transparent)' }} />
  </div>
)

const ChartTip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: 'rgba(6,11,20,0.97)', border: '1px solid rgba(14,165,233,0.25)', borderRadius: 12, padding: '10px 14px', fontSize: 12, backdropFilter: 'blur(12px)' }}>
      <p style={{ color: '#94a3b8', marginBottom: 4 }}>{label}</p>
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color }}>{p.name}: <span style={{ fontWeight: 700, color: '#fff' }}>₹{p.value}L</span></p>
      ))}
    </div>
  )
}

export default function TeamPerformance({ leads }) {
  const ml = leads
  const [sortBy, setSortBy] = useState('pipeline')

  const reps = useMemo(() => {
    const map = {}
    ml.forEach(l => {
      const name = l.assignedTo || 'Unassigned'
      if (!map[name]) map[name] = []
      map[name].push(l)
    })
    return Object.entries(map).map(([name, repLeads], i) => {
      const won      = repLeads.filter(l => l.dealStatus === 'Won')
      const lost     = repLeads.filter(l => l.dealStatus === 'Lost')
      const active   = repLeads.filter(l => l.dealStatus === 'Active')
      const pipeline = repLeads.reduce((s, l) => s + (l.pipelineValue || 0), 0)
      const wonPipeline = won.reduce((s, l) => s + (l.pipelineValue || 0), 0)
      const winRate  = pct(won.length, won.length + lost.length)
      const totalActs = repLeads.reduce((s, l) => s + ACTIVITIES.filter(a => l[a.key]).length, 0)
      const avgActivities = repLeads.length ? Math.round(totalActs / repLeads.length) : 0
      const color = COLORS[i % COLORS.length]
      return { name, leads: repLeads.length, won: won.length, lost: lost.length, active: active.length, pipeline, wonPipeline, winRate, avgActivities, color }
    })
  }, [ml])

  const sorted = useMemo(() => {
    return [...reps].sort((a, b) => {
      if (sortBy === 'pipeline') return b.pipeline - a.pipeline
      if (sortBy === 'leads')    return b.leads - a.leads
      if (sortBy === 'won')      return b.won - a.won
      if (sortBy === 'winRate')  return b.winRate - a.winRate
      return 0
    })
  }, [reps, sortBy])

  const chartData = sorted.map(r => ({
    name: r.name.split(' ')[0],
    pipeline: parseFloat((r.pipeline / 100000).toFixed(1)),
    won: parseFloat((r.wonPipeline / 100000).toFixed(1)),
  }))

  const activityRows = sorted.map(rep => {
    const repLeads = ml.filter(l => l.assignedTo === rep.name)
    const row = { name: rep.name }
    ACTIVITIES.forEach(a => {
      row[a.key] = pct(repLeads.filter(l => l[a.key]).length, repLeads.length)
    })
    return row
  })

  const SortBtn = ({ k, label }) => (
    <button onClick={() => setSortBy(k)}
      className="text-xs font-semibold px-2.5 py-1 rounded-lg transition-all"
      style={{
        background: sortBy === k ? 'rgba(14,165,233,0.2)' : 'rgba(255,255,255,0.04)',
        color: sortBy === k ? '#38bdf8' : '#64748b',
        border: `1px solid ${sortBy === k ? 'rgba(14,165,233,0.35)' : 'rgba(255,255,255,0.06)'}`,
      }}>{label}</button>
  )

  const rateColor = r => r >= 60 ? '#10b981' : r >= 30 ? '#f59e0b' : '#ef4444'
  const heatColor = v => v >= 80 ? { bg: 'rgba(16,185,129,0.18)', text: '#10b981' }
    : v >= 50 ? { bg: 'rgba(245,158,11,0.14)', text: '#f59e0b' }
    : v > 0   ? { bg: 'rgba(239,68,68,0.10)',  text: '#ef4444'  }
    : { bg: 'transparent', text: '#334155' }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-bold text-white">Team Performance</h2>
        <p className="text-xs text-slate-500 mt-0.5">{ml.length} leads · {reps.length} team members</p>
      </div>

      {/* Rep Cards */}
      <div>
        <SectionLabel>Rep Overview</SectionLabel>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {sorted.map(rep => (
            <div key={rep.name} className="relative overflow-hidden rounded-2xl p-4" style={glass}>
              <div className="absolute top-0 left-0 right-0 h-px" style={{
                background: `linear-gradient(90deg,transparent,${rep.color}88 40%,${rep.color}55 60%,transparent)`,
              }} />
              <div className="w-9 h-9 rounded-xl flex items-center justify-center font-bold mb-3 text-sm"
                style={{ background: `${rep.color}22`, border: `1px solid ${rep.color}44`, color: rep.color }}>
                {rep.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
              </div>
              <p className="text-xs font-bold text-white truncate">{rep.name.split(' ')[0]}</p>
              <p className="text-[10px] text-slate-500 truncate mb-3">{rep.name.split(' ').slice(1).join(' ')}</p>
              <div className="space-y-1.5">
                {[
                  { label: 'Leads',    value: rep.leads,          color: '#f1f5f9' },
                  { label: 'Pipeline', value: fmt(rep.pipeline),  color: '#38bdf8' },
                  { label: 'Win Rate', value: (rep.won > 0 || rep.lost > 0) ? `${rep.winRate}%` : '—', color: rep.winRate >= 50 ? '#10b981' : '#f59e0b' },
                  { label: 'Won/Lost', value: null, won: rep.won, lost: rep.lost },
                ].map(item => (
                  <div key={item.label} className="flex justify-between text-[10px]">
                    <span className="text-slate-500">{item.label}</span>
                    {item.value !== null
                      ? <span className="font-bold" style={{ color: item.color }}>{item.value}</span>
                      : <span className="font-bold">
                          <span style={{ color: '#10b981' }}>{item.won}</span>
                          <span className="text-slate-600"> / </span>
                          <span style={{ color: '#ef4444' }}>{item.lost}</span>
                        </span>
                    }
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Pipeline Chart */}
      <div>
        <SectionLabel>Pipeline by Rep (₹L)</SectionLabel>
        <div className="relative overflow-hidden rounded-2xl" style={glass}>
          <div className="absolute top-0 left-0 right-0 h-px" style={{
            background: 'linear-gradient(90deg,transparent,rgba(14,165,233,0.5) 40%,rgba(16,185,129,0.4) 60%,transparent)',
          }} />
          <div className="px-5 py-3.5" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            <h3 className="text-sm font-semibold text-slate-200">Total vs Won Pipeline</h3>
          </div>
          <div className="p-5">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={chartData} margin={{ top: 4, right: 8, left: -10, bottom: 4 }} barGap={2} barCategoryGap="35%">
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} unit="L" />
                <Tooltip content={<ChartTip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                <Legend formatter={v => <span style={{ color: '#94a3b8', fontSize: 11 }}>{v}</span>} iconType="circle" iconSize={8} />
                <Bar dataKey="pipeline" name="Total Pipeline" fill="rgba(14,165,233,0.55)"  radius={[3, 3, 0, 0]} maxBarSize={32} />
                <Bar dataKey="won"      name="Won Pipeline"   fill="rgba(16,185,129,0.8)"   radius={[3, 3, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Leaderboard */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <SectionLabel>Leaderboard</SectionLabel>
          <div className="flex items-center gap-1.5 mb-4">
            <span className="text-[10px] text-slate-600 mr-1">Sort:</span>
            {[['pipeline','Pipeline'],['leads','Leads'],['won','Won'],['winRate','Win Rate']].map(([k, l]) => (
              <SortBtn key={k} k={k} label={l} />
            ))}
          </div>
        </div>
        <div className="relative overflow-hidden rounded-2xl" style={glass}>
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full text-sm whitespace-nowrap">
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', background: 'rgba(15,23,42,0.5)' }}>
                  {['#', 'Rep', 'Leads', 'Pipeline', 'Won', 'Lost', 'Active', 'Win Rate', 'Avg Steps'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-widest text-slate-500">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorted.map((rep, i) => (
                  <tr key={rep.name} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)' }}>
                    <td className="px-4 py-3">
                      <span className="text-xs font-bold px-1.5 py-0.5 rounded-lg"
                        style={{ background: `${rep.color}22`, color: rep.color }}>#{i + 1}</span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-white">{rep.name}</td>
                    <td className="px-4 py-3 text-slate-300 tabular-nums">{rep.leads}</td>
                    <td className="px-4 py-3 font-semibold tabular-nums" style={{ color: '#38bdf8' }}>{fmt(rep.pipeline)}</td>
                    <td className="px-4 py-3 font-semibold text-emerald-400 tabular-nums">{rep.won}</td>
                    <td className="px-4 py-3 font-semibold text-red-400 tabular-nums">{rep.lost}</td>
                    <td className="px-4 py-3 text-slate-300 tabular-nums">{rep.active}</td>
                    <td className="px-4 py-3">
                      {rep.won > 0 || rep.lost > 0 ? (
                        <div className="flex items-center gap-2">
                          <div className="w-14 h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(15,23,42,0.7)' }}>
                            <div className="h-full rounded-full" style={{ width: `${rep.winRate}%`, background: rateColor(rep.winRate) }} />
                          </div>
                          <span className="text-xs font-bold" style={{ color: rateColor(rep.winRate) }}>{rep.winRate}%</span>
                        </div>
                      ) : <span className="text-slate-600 text-xs">—</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <div className="w-14 h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(15,23,42,0.7)' }}>
                          <div className="h-full rounded-full" style={{
                            width: `${(rep.avgActivities / 7) * 100}%`,
                            background: '#0ea5e9',
                          }} />
                        </div>
                        <span className="text-xs text-slate-400">{rep.avgActivities}/7</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Activity Heatmap */}
      <div>
        <SectionLabel>Activity Completion Rate by Rep (%)</SectionLabel>
        <div className="relative overflow-hidden rounded-2xl" style={glass}>
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full text-sm whitespace-nowrap">
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', background: 'rgba(15,23,42,0.5)' }}>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-widest text-slate-500 sticky left-0"
                    style={{ background: 'rgba(6,11,20,0.95)', minWidth: 160 }}>Rep</th>
                  {ACTIVITIES.map(a => (
                    <th key={a.key} className="px-3 py-3 text-center text-[10px] font-bold uppercase tracking-widest text-slate-500">{a.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {activityRows.map((row, i) => (
                  <tr key={row.name} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)' }}>
                    <td className="px-4 py-3 font-semibold text-white sticky left-0"
                      style={{ background: i % 2 === 0 ? 'rgba(6,11,20,0.9)' : 'rgba(10,16,28,0.9)' }}>
                      {row.name}
                    </td>
                    {ACTIVITIES.map(a => {
                      const v = row[a.key]
                      const { bg, text } = heatColor(v)
                      return (
                        <td key={a.key} className="px-3 py-3 text-center" style={{ background: bg }}>
                          <span className="text-xs font-bold tabular-nums" style={{ color: text }}>{v}%</span>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[10px] text-slate-600 text-center py-2">
            <span style={{ color: '#10b981' }}>■</span> ≥80%
            <span className="mx-2" style={{ color: '#f59e0b' }}>■</span> 50–79%
            <span className="mx-2" style={{ color: '#ef4444' }}>■</span> &lt;50%
          </p>
        </div>
      </div>
    </div>
  )
}

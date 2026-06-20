import React from 'react'

const fmt = v => v ? `₹${(v / 100000).toFixed(1)}L` : '₹0'
const pct = (n, d) => d > 0 ? Math.round((n / d) * 100) : 0

const ACTIVITIES = [
  { key: 'emailSent',        label: 'Email Sent'        },
  { key: 'linkedinInvite',   label: 'LinkedIn Invite'   },
  { key: 'emailReplied',     label: 'Email Replied'     },
  { key: 'linkedinAccepted', label: 'LinkedIn Accepted' },
  { key: 'discoveryCall',    label: 'Discovery Call'    },
  { key: 'qualifiedOpp',     label: 'Qualified Opp'     },
  { key: 'proposalSent',     label: 'Proposal Sent'     },
]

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

function StatCard({ label, value, sub, color = '#38bdf8' }) {
  return (
    <div className="relative overflow-hidden rounded-2xl p-5" style={glass}>
      <div className="absolute top-0 left-0 right-0 h-px" style={{
        background: `linear-gradient(90deg, transparent, ${color}88 40%, ${color}55 60%, transparent)`,
      }} />
      <p className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: color + 'aa' }}>{label}</p>
      <p className="text-3xl font-bold" style={{ color, textShadow: `0 0 20px ${color}44` }}>{value}</p>
      {sub && <p className="text-xs text-slate-500 mt-1">{sub}</p>}
    </div>
  )
}

function SectionCard({ title, subtitle, children }) {
  return (
    <div className="relative overflow-hidden rounded-2xl" style={glass}>
      <div className="absolute top-0 left-0 right-0 h-px" style={{
        background: 'linear-gradient(90deg,transparent,rgba(14,165,233,0.5) 40%,rgba(16,185,129,0.4) 60%,transparent)',
      }} />
      <div className="px-5 py-3.5" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      <div className="p-5">{children}</div>
    </div>
  )
}

export default function DealAnalytics({ leads }) {
  const ml = leads

  const won     = ml.filter(l => l.dealStatus === 'Won')
  const lost    = ml.filter(l => l.dealStatus === 'Lost')
  const active  = ml.filter(l => l.dealStatus === 'Active')
  const stalled = ml.filter(l => l.dealStatus === 'Stalled')

  const totalPipeline = ml.reduce((s, l) => s + (l.pipelineValue || 0), 0)
  const wonPipeline   = won.reduce((s, l) => s + (l.pipelineValue || 0), 0)
  const lostPipeline  = lost.reduce((s, l) => s + (l.pipelineValue || 0), 0)
  const winRate       = pct(won.length, won.length + lost.length)
  const avgWinSize    = won.length ? Math.round(wonPipeline / won.length) : 0

  const funnelData = [
    { name: 'Total Leads', count: ml.length, pct: 100 },
    ...ACTIVITIES.map(a => {
      const count = ml.filter(l => l[a.key]).length
      return { name: a.label, count, pct: pct(count, ml.length) }
    }),
  ]

  const sources = [...new Set(ml.map(l => l.source).filter(Boolean))]
  const sourceData = sources.map(src => {
    const sl  = ml.filter(l => l.source === src)
    const sw  = sl.filter(l => l.dealStatus === 'Won')
    const slo = sl.filter(l => l.dealStatus === 'Lost')
    return {
      source: src, total: sl.length, won: sw.length, lost: slo.length,
      winRate: pct(sw.length, sw.length + slo.length),
      pipeline: sl.reduce((s, l) => s + (l.pipelineValue || 0), 0),
    }
  }).sort((a, b) => b.pipeline - a.pipeline)

  const industries = [...new Set(ml.map(l => l.industry).filter(Boolean))]
  const industryData = industries.map(ind => {
    const il  = ml.filter(l => l.industry === ind)
    const iw  = il.filter(l => l.dealStatus === 'Won')
    const ilo = il.filter(l => l.dealStatus === 'Lost')
    return {
      industry: ind, total: il.length, won: iw.length,
      winRate: pct(iw.length, iw.length + ilo.length),
      pipeline: il.reduce((s, l) => s + (l.pipelineValue || 0), 0),
    }
  }).sort((a, b) => b.pipeline - a.pipeline)

  const statusDist = [
    { name: 'Active',  value: active.length,  pipeline: active.reduce((s, l)  => s + (l.pipelineValue || 0), 0), color: '#0ea5e9' },
    { name: 'Won',     value: won.length,     pipeline: wonPipeline,                                              color: '#10b981' },
    { name: 'Stalled', value: stalled.length, pipeline: stalled.reduce((s, l) => s + (l.pipelineValue || 0), 0), color: '#f59e0b' },
    { name: 'Lost',    value: lost.length,    pipeline: lostPipeline,                                             color: '#ef4444' },
  ]

  const rateColor = r => r >= 70 ? '#10b981' : r >= 40 ? '#f59e0b' : '#ef4444'

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-bold text-white">Deal Analytics</h2>
        <p className="text-xs text-slate-500 mt-0.5">{ml.length} total leads · win / loss analysis</p>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Win Rate"          value={`${winRate}%`}     sub={`${won.length} won · ${lost.length} lost`} color="#10b981" />
        <StatCard label="Total Pipeline"    value={fmt(totalPipeline)} sub={`across ${ml.length} deals`}              color="#0ea5e9" />
        <StatCard label="Avg Won Deal Size" value={fmt(avgWinSize)}    sub={`${won.length} closed deals`}             color="#a855f7" />
        <StatCard label="Lost Pipeline"     value={fmt(lostPipeline)}  sub={`${lost.length} lost deals`}              color="#ef4444" />
      </div>

      {/* Funnel + Status */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Outreach Conversion Funnel" subtitle={`% of ${ml.length} leads completing each step`}>
          <div className="space-y-3">
            {funnelData.map((step, i) => (
              <div key={step.name} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-medium">{step.name}</span>
                  <div className="flex items-center gap-2.5">
                    <span className="text-slate-500 tabular-nums">{step.count}</span>
                    <span className="font-bold w-9 text-right tabular-nums" style={{ color: rateColor(step.pct) }}>{step.pct}%</span>
                  </div>
                </div>
                <div className="h-2 rounded-full overflow-hidden" style={{ background: 'rgba(15,23,42,0.7)' }}>
                  <div className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${step.pct}%`,
                      background: step.pct >= 70
                        ? 'linear-gradient(90deg,#059669,#10b981)'
                        : step.pct >= 40
                        ? 'linear-gradient(90deg,#d97706,#f59e0b)'
                        : 'linear-gradient(90deg,#b91c1c,#ef4444)',
                    }} />
                </div>
                {i < funnelData.length - 1 && i > 0 && (
                  <p className="text-[10px] text-slate-600 text-right">
                    drop-off: {funnelData[i - 1].count - step.count} leads ({100 - pct(step.count, funnelData[i - 1].count)}%)
                  </p>
                )}
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard title="Deal Status Breakdown" subtitle="Pipeline value and count by status">
          <div className="space-y-4">
            {statusDist.map(s => (
              <div key={s.name} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: s.color }} />
                    <span className="text-slate-300 font-medium">{s.name}</span>
                    <span className="text-slate-600">({s.value})</span>
                  </div>
                  <span className="font-bold tabular-nums" style={{ color: s.color }}>{fmt(s.pipeline)}</span>
                </div>
                <div className="h-2 rounded-full overflow-hidden" style={{ background: 'rgba(15,23,42,0.7)' }}>
                  <div className="h-full rounded-full" style={{
                    width: `${pct(s.pipeline, totalPipeline)}%`,
                    background: s.color,
                    boxShadow: `0 0 8px ${s.color}66`,
                  }} />
                </div>
              </div>
            ))}

            <div className="pt-2 grid grid-cols-2 gap-2">
              {statusDist.map(s => (
                <div key={s.name} className="rounded-xl px-3 py-2.5 text-center"
                  style={{ background: `${s.color}11`, border: `1px solid ${s.color}28` }}>
                  <p className="text-lg font-bold" style={{ color: s.color }}>{s.value}</p>
                  <p className="text-[10px] text-slate-500">{s.name}</p>
                </div>
              ))}
            </div>
          </div>
        </SectionCard>
      </div>

      {/* Source performance */}
      <div>
        <SectionLabel>Lead Source Performance</SectionLabel>
        <div className="relative overflow-hidden rounded-2xl" style={glass}>
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full text-sm whitespace-nowrap">
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', background: 'rgba(15,23,42,0.5)' }}>
                  {['Source', 'Total Leads', 'Won', 'Lost', 'Win Rate', 'Pipeline'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-widest text-slate-500">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sourceData.map((s, i) => (
                  <tr key={s.source} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)' }}>
                    <td className="px-4 py-3 font-semibold text-white">{s.source}</td>
                    <td className="px-4 py-3 text-slate-300 tabular-nums">{s.total}</td>
                    <td className="px-4 py-3 font-semibold text-emerald-400 tabular-nums">{s.won}</td>
                    <td className="px-4 py-3 font-semibold text-red-400 tabular-nums">{s.lost}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(15,23,42,0.7)' }}>
                          <div className="h-full rounded-full" style={{ width: `${s.winRate}%`, background: rateColor(s.winRate) }} />
                        </div>
                        <span className="text-xs font-bold tabular-nums" style={{ color: rateColor(s.winRate) }}>{s.winRate}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums" style={{ color: '#38bdf8' }}>{fmt(s.pipeline)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Industry breakdown */}
      <div>
        <SectionLabel>Industry Breakdown</SectionLabel>
        <div className="relative overflow-hidden rounded-2xl" style={glass}>
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full text-sm whitespace-nowrap">
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', background: 'rgba(15,23,42,0.5)' }}>
                  {['Industry', 'Leads', 'Won', 'Win Rate', 'Total Pipeline'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-widest text-slate-500">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {industryData.map((s, i) => (
                  <tr key={s.industry} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)' }}>
                    <td className="px-4 py-3 font-semibold text-white">{s.industry}</td>
                    <td className="px-4 py-3 text-slate-300 tabular-nums">{s.total}</td>
                    <td className="px-4 py-3 font-semibold text-emerald-400 tabular-nums">{s.won}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(15,23,42,0.7)' }}>
                          <div className="h-full rounded-full" style={{ width: `${s.winRate}%`, background: rateColor(s.winRate) }} />
                        </div>
                        <span className="text-xs font-bold tabular-nums" style={{ color: rateColor(s.winRate) }}>{s.winRate}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums" style={{ color: '#38bdf8' }}>{fmt(s.pipeline)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}

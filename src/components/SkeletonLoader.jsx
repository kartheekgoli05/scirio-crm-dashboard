import React from 'react'

const Pulse = ({ className, style }) => (
  <div className={`animate-pulse bg-slate-700/60 rounded-lg ${className}`} style={style} />
)

export default function SkeletonLoader() {
  return (
    <div className="space-y-6 p-6 max-w-screen-2xl mx-auto">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
        {Array.from({ length: 11 }).map((_, i) => (
          <div key={i} className="bg-slate-800 border border-slate-700 rounded-xl p-4 space-y-3">
            <Pulse className="h-3 w-2/3" />
            <Pulse className="h-8 w-1/2" />
            <Pulse className="h-2 w-full" />
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-5 space-y-3">
          <Pulse className="h-4 w-1/3" />
          <div className="space-y-2 mt-4">
            {[100, 75, 55, 40, 20].map((w, i) => (
              <Pulse key={i} className="h-9 rounded-lg" style={{ width: `${w}%`, margin: '0 auto' }} />
            ))}
          </div>
        </div>
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-5 space-y-3">
          <Pulse className="h-4 w-1/3" />
          <Pulse className="h-52 w-full mt-2" />
        </div>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
          <Pulse className="h-4 w-1/3 mb-4" />
          <Pulse className="h-52 w-full rounded-full" />
        </div>
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
          <Pulse className="h-4 w-1/3 mb-4" />
          <div className="space-y-3">
            {[80, 65, 45, 45, 30, 15].map((w, i) => (
              <div key={i} className="flex items-center gap-3">
                <Pulse className="h-3 w-24" />
                <Pulse className="h-5 rounded" style={{ width: `${w}%` }} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

import React from 'react'

const STAGES = [
  { key: 'New Leads added',      label: 'New Leads',      color: '#0ea5e9', glow: 'rgba(14,165,233,0.45)'  },
  { key: 'Qualified Leads',      label: 'Qualified',      color: '#0284c7', glow: 'rgba(2,132,199,0.45)'   },
  { key: 'Discovery calls',      label: 'Discovery Calls',color: '#0369a1', glow: 'rgba(3,105,161,0.45)'   },
  { key: 'Proposals sent',       label: 'Proposals Sent', color: '#f59e0b', glow: 'rgba(245,158,11,0.45)'  },
  { key: 'Closed Deal',          label: 'Closed Deals',   color: '#10b981', glow: 'rgba(16,185,129,0.45)'  },
]

export default function SalesFunnel({ kpis }) {
  const kpiMap = Object.fromEntries(kpis.map(k => [k.name, k]))

  const stages = STAGES.map(s => ({
    ...s,
    value: kpiMap[s.key]?.actual ?? 0,
  }))

  const maxVal = stages[0].value || 1

  return (
    <div className="flex flex-col gap-2 py-2 w-full">
      {stages.map((stage, i) => {
        const widthPct    = Math.max(22, Math.round((stage.value / maxVal) * 100))
        const prevVal     = stages[i - 1]?.value
        const conversion  = i > 0 && prevVal > 0
          ? Math.round((stage.value / prevVal) * 100)
          : null

        return (
          <div key={stage.label} className="w-full flex flex-col items-center">
            {/* Conversion arrow */}
            {conversion !== null && (
              <div className="flex items-center gap-2 py-0.5">
                <span style={{ color: 'rgba(100,116,139,0.6)', fontSize: 10 }}>│</span>
                <span
                  className="text-xs font-semibold px-2 py-0.5 rounded-full"
                  style={{
                    color: conversion >= 50 ? '#10b981' : '#f59e0b',
                    background: conversion >= 50
                      ? 'rgba(16,185,129,0.12)'
                      : 'rgba(245,158,11,0.12)',
                    border: `1px solid ${conversion >= 50 ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)'}`,
                    fontSize: 10,
                  }}
                >
                  ↓ {conversion}% conversion
                </span>
              </div>
            )}

            {/* Stage bar */}
            <div
              className="relative flex items-center justify-between overflow-hidden group"
              style={{
                width: `${widthPct}%`,
                minWidth: 160,
                height: 44,
                borderRadius: 10,
                background: `linear-gradient(135deg, ${stage.color}ee, ${stage.color}99)`,
                boxShadow: `0 0 18px ${stage.glow}, inset 0 1px 0 rgba(255,255,255,0.15)`,
                border: `1px solid ${stage.color}55`,
                padding: '0 16px',
                transition: 'transform 0.2s ease, box-shadow 0.2s ease',
                cursor: 'default',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.transform = 'scaleX(1.02)'
                e.currentTarget.style.boxShadow = `0 0 28px ${stage.glow}, inset 0 1px 0 rgba(255,255,255,0.2)`
              }}
              onMouseLeave={e => {
                e.currentTarget.style.transform = 'scaleX(1)'
                e.currentTarget.style.boxShadow = `0 0 18px ${stage.glow}, inset 0 1px 0 rgba(255,255,255,0.15)`
              }}
            >
              {/* Shine overlay */}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background: 'linear-gradient(180deg, rgba(255,255,255,0.12) 0%, transparent 60%)',
                  borderRadius: 10,
                }}
              />
              <span className="relative text-white text-sm font-semibold truncate">{stage.label}</span>
              <span className="relative text-white text-base font-bold ml-3 flex-shrink-0">{stage.value}</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

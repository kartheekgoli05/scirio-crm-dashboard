import React from 'react'

const TABS = [
  { label: 'Dashboard',           icon: '🏠' },  // 0
  { label: 'Contacts',            icon: '📇' },  // 1
  { label: 'Lead Pipeline',       icon: '📋' },  // 2
  { label: 'Deal Analytics',      icon: '🎯' },  // 3
  { label: 'Team Performance',    icon: '🏆' },  // 4
  { label: 'KPI Tracker',         icon: '📊' },  // 5
  { label: 'Freelancers',         icon: '👥' },  // 6
  { label: 'Tools ROI',           icon: '🔧' },  // 7
  { label: 'Reports',             icon: '📆' },  // 8
  { label: 'Meeting Records',     icon: '🎙️' },  // 9
  { label: 'Lead Status',         icon: '📅' },  // 10
]

export default function TabNav({ active, onChange }) {
  return (
    <div
      className="sticky top-[61px] z-20 border-b"
      style={{
        background: 'rgba(6,11,20,0.88)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        borderColor: 'rgba(255,255,255,0.06)',
      }}
    >
      <div className="max-w-screen-2xl mx-auto px-4 sm:px-6">
        <div className="flex overflow-x-auto scrollbar-thin gap-1 py-1">
          {TABS.map((tab, i) => {
            const isActive = active === i
            return (
              <button
                key={tab.label}
                onClick={() => onChange(i)}
                className="relative flex-shrink-0 flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 whitespace-nowrap"
                style={{
                  color: isActive ? '#f1f5f9' : '#64748b',
                  background: isActive
                    ? 'linear-gradient(135deg, rgba(14,165,233,0.18) 0%, rgba(16,185,129,0.10) 100%)'
                    : 'transparent',
                  border: isActive
                    ? '1px solid rgba(14,165,233,0.25)'
                    : '1px solid transparent',
                  boxShadow: isActive
                    ? '0 0 16px rgba(14,165,233,0.12), inset 0 1px 0 rgba(255,255,255,0.07)'
                    : 'none',
                }}
                onMouseEnter={e => {
                  if (!isActive) e.currentTarget.style.color = '#cbd5e1'
                }}
                onMouseLeave={e => {
                  if (!isActive) e.currentTarget.style.color = '#64748b'
                }}
              >
                <span className="text-sm">{tab.icon}</span>
                <span>{tab.label}</span>
                {isActive && (
                  <span
                    className="absolute bottom-0 left-3 right-3 h-px rounded-full"
                    style={{
                      background: 'linear-gradient(90deg, transparent, #0ea5e9, #10b981, transparent)',
                      boxShadow: '0 0 6px rgba(14,165,233,0.8)',
                    }}
                  />
                )}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

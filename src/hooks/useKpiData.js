import { useMemo } from 'react'
import {
  KPI_DEFINITIONS, getCurrentWeekKey, getISOWeekKey,
  formatKpiValue, formatKpiGap, getSeverity,
} from '../lib/kpiDefinitions'

const LS_TARGETS = 'scirio_kpi_targets'
const LS_PULSE   = 'scirio_weekly_pulse'
const LS_HISTORY = 'scirio_kpi_history'

function readLS(key) {
  try { return JSON.parse(localStorage.getItem(key)) } catch { return null }
}

function getLastWeekActual(history, kpiKey) {
  const current = getCurrentWeekKey()
  const sorted  = [...history].sort((a, b) => b.weekKey.localeCompare(a.weekKey))
  const prev    = sorted.find(h => h.weekKey !== current)
  return prev ? (prev[kpiKey] ?? null) : null
}

function getLast8Weeks(history, kpiKey) {
  const sorted = [...history].sort((a, b) => a.weekKey.localeCompare(b.weekKey))
  return sorted.slice(-8).map(h => h[kpiKey] ?? 0)
}


// Main hook — resolves all 11 KPIs from the correct source
export function useKpiData(rawLeads) {
  const mergedLeads = useMemo(() => rawLeads, [rawLeads])

  const resolvedKpis = useMemo(() => {
    const targets = readLS(LS_TARGETS) || {}
    const pulse   = readLS(LS_PULSE)   || {}
    const history = readLS(LS_HISTORY) || []

    return KPI_DEFINITIONS.map(kpi => {
      const actual = kpi.sourceType === 'sheet'
        ? kpi.compute(mergedLeads)
        : (pulse[kpi.key] !== undefined ? Number(pulse[kpi.key]) : null)

      const target = targets[kpi.key] !== undefined ? Number(targets[kpi.key]) : null
      const pct    = (actual !== null && target) ? (actual / target) * 100 : null
      const gap    = (actual !== null && target !== null) ? actual - target : null

      const severity      = getSeverity(pct)
      const lastWeekActual = getLastWeekActual(history, kpi.key)
      const wowDelta       = (actual !== null && lastWeekActual !== null)
        ? actual - lastWeekActual
        : null
      const sparkline = getLast8Weeks(history, kpi.key)

      return {
        ...kpi,
        actual, target, pct,
        gap, severity, wowDelta, sparkline,
        formattedActual: formatKpiValue(kpi.unit, actual),
        formattedTarget: formatKpiValue(kpi.unit, target),
        formattedGap:    formatKpiGap(kpi.unit, gap),
      }
    })
  }, [mergedLeads])

  // Sheet-computed values for snapshotting (keyed by kpi.key)
  const sheetComputedValues = useMemo(() => {
    const out = {}
    KPI_DEFINITIONS.filter(k => k.sourceType === 'sheet').forEach(kpi => {
      out[kpi.key] = kpi.compute(mergedLeads)
    })
    return out
  }, [mergedLeads])

  return { resolvedKpis, mergedLeads, sheetComputedValues }
}

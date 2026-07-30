import { useState, useEffect, useCallback } from 'react'

const LS_SHEET_KEY   = 'scirio_sheet_id'
const LS_REFRESH_KEY = 'scirio_refresh_mins'

const parseBool = (v) => v === true || v === 'TRUE' || v === 'true' || v === 'Yes' || v === 1

const parseGSheetDate = (v) => {
  if (!v) return null
  if (typeof v === 'string' && v.startsWith('Date(')) {
    const parts = v.slice(5, -1).split(',').map(Number)
    return new Date(parts[0], parts[1], parts[2]).toISOString().slice(0, 10)
  }
  return String(v)
}

const parseKpis = (rows) => {
  const data = rows.slice(1).map(r => ({
    name:   String(r[0] || ''), target: parseFloat(r[1]) || 0, actual: parseFloat(r[2]) || 0,
  })).filter(r => r.name)
  return data.length ? data : null
}

const parseLeads = (rows) => {
  const data = rows.slice(1).map(r => ({
    dateAdded: parseGSheetDate(r[0]), company: String(r[1] || ''), contact: String(r[2] || ''),
    industry: String(r[3] || ''), size: String(r[4] || ''), source: String(r[5] || ''),
    status: String(r[6] || ''),
    emailSent: parseBool(r[7]), linkedinInvite: parseBool(r[8]),
    emailReplied: parseBool(r[9]), linkedinAccepted: parseBool(r[10]),
    discoveryCall: parseBool(r[11]), qualifiedOpp: parseBool(r[12]), proposalSent: parseBool(r[13]),
    pipelineValue: parseFloat(r[14]) || 0, dealStatus: String(r[15] || ''),
    followUpDate: parseGSheetDate(r[16]) || null, notes: String(r[17] || ''), assignedTo: String(r[18] || ''),
  })).filter(r => r.company)
  return data.length ? data : null
}

const parseFreelancers = (rows) => {
  const data = rows.slice(1).map(r => ({
    name:           String(r[0] || ''),
    newLeads:       { target: parseFloat(r[1])  || 0, actual: parseFloat(r[2])  || 0 },
    emailSent:      { target: parseFloat(r[3])  || 0, actual: parseFloat(r[4])  || 0 },
    linkedinInvite: { target: parseFloat(r[5])  || 0, actual: parseFloat(r[6])  || 0 },
    eventLeads:     { target: parseFloat(r[7])  || 0, actual: parseFloat(r[8])  || 0 },
    followupsDone:  { target: parseFloat(r[9])  || 0, actual: parseFloat(r[10]) || 0 },
    meetingSetup:   { target: parseFloat(r[11]) || 0, actual: parseFloat(r[12]) || 0 },
  })).filter(r => r.name)
  return data.length ? data : null
}

const parseTools = (rows) => {
  const data = rows.slice(1).map(r => ({
    name:             String(r[0] || ''),
    leadsGenerated:   parseFloat(r[1]) || 0,
    emailsSent:       parseFloat(r[2]) || 0,
    emailReplied:     parseFloat(r[3]) || 0,
    inviteSent:       parseFloat(r[4]) || 0,
    inviteReplied:    parseFloat(r[5]) || 0,
    meetingsBooked:   parseFloat(r[6]) || 0,
    proposalSent:     parseFloat(r[7]) || 0,
    revenueGenerated: parseFloat(r[8]) || 0,
    monthlyCost:      parseFloat(r[9]) || 0,
    costLabel: r[9] == 0 ? '₹0 (free tier)' : `₹${Number(r[9]).toLocaleString('en-IN')}/mo`,
  })).filter(r => r.name)
  return data.length ? data : null
}

const parseKpiHistory = (rows) => {
  const data = rows.slice(1).map(r => ({
    weekStart: parseGSheetDate(r[0]) || String(r[0] || ''),
    name: String(r[1] || ''), target: parseFloat(r[2]) || 0, actual: parseFloat(r[3]) || 0,
  })).filter(r => r.name && r.weekStart)
  return data.length ? data : null
}

const fetchSheet = async (sheetId, sheetName) => {
  const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetName)}`
  // Google's endpoint has no SLA here — an unbounded fetch can hang indefinitely, and since
  // `loading` gates the entire dashboard (not just sheet-driven widgets), a hang here freezes
  // every tab for the whole session, not just the sheet integration.
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15000)
  let res
  try {
    res = await fetch(url, { signal: controller.signal })
  } catch (e) {
    if (e.name === 'AbortError') throw new Error(`Timed out loading sheet "${sheetName}" (15s)`)
    throw e
  } finally {
    clearTimeout(timeout)
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const text = await res.text()
  // Google wraps the JSON in a `google.visualization.Query.setResponse(...)` JSONP callback —
  // strip it by finding the outer parens rather than a hardcoded offset, which breaks silently
  // if Google ever changes the wrapper's exact prefix length.
  const start = text.indexOf('(')
  const end   = text.lastIndexOf(')')
  if (start === -1 || end === -1) throw new Error(`Unexpected response format for sheet "${sheetName}"`)
  const json = JSON.parse(text.slice(start + 1, end))
  if (!json?.table?.rows) throw new Error(`Sheet "${sheetName}" returned no table data — check the sheet name and sharing settings`)
  return json.table.rows.map(row => row.c.map(cell => (cell ? cell.v : null)))
}

export function buildKpiTrends(kpis, kpiHistory) {
  const sorted     = [...kpiHistory].sort((a, b) => a.weekStart.localeCompare(b.weekStart))
  const weeks      = [...new Set(sorted.map(r => r.weekStart))]
  const lastHistWeek = weeks[weeks.length - 1]
  const lastWeekMap  = {}
  sorted.filter(r => r.weekStart === lastHistWeek).forEach(r => { lastWeekMap[r.name] = r.actual })
  const trends = {}
  kpis.forEach(kpi => {
    const histVals = weeks
      .map(w => sorted.find(r => r.weekStart === w && r.name === kpi.name)?.actual)
      .filter(v => v != null)
    trends[kpi.name] = [...histVals, kpi.actual]
  })
  return { trends, lastWeekMap, weeks: [...weeks, 'current'] }
}

export function useSheetData() {
  const [sheetId,        setSheetIdState]       = useState(() => localStorage.getItem(LS_SHEET_KEY)   || '')
  const [refreshMins,    setRefreshMinsState]    = useState(() => parseInt(localStorage.getItem(LS_REFRESH_KEY) || '0'))
  const [fetchKey,       setFetchKey]            = useState(0)
  const [kpis,           setKpis]                = useState([])
  const [leads,          setLeads]               = useState([])
  const [freelancers,    setFreelancers]          = useState([])
  const [tools,          setTools]               = useState([])
  const [kpiHistory,     setKpiHistory]           = useState([])
  const [loading,        setLoading]             = useState(false)
  const [error,          setError]               = useState(null)
  const [lastRefreshed,  setLastRefreshed]        = useState(null)

  const setSheetId = useCallback((id) => {
    const t = id.trim(); localStorage.setItem(LS_SHEET_KEY, t); setSheetIdState(t)
  }, [])

  const setRefreshMins = useCallback((mins) => {
    localStorage.setItem(LS_REFRESH_KEY, mins); setRefreshMinsState(mins)
  }, [])

  const refresh = useCallback(() => setFetchKey(k => k + 1), [])

  // Auto-refresh interval
  useEffect(() => {
    if (!sheetId || !refreshMins) return
    const id = setInterval(refresh, refreshMins * 60 * 1000)
    return () => clearInterval(id)
  }, [sheetId, refreshMins, refresh])

  // Main fetch
  useEffect(() => {
    if (!sheetId) {
      setKpis([]); setLeads([]); setFreelancers([])
      setTools([]); setKpiHistory([])
      return
    }
    let cancelled = false
    const fetchAll = async () => {
      setLoading(true); setError(null)
      try {
        const [kpiRows, leadRows, flRows, toolRows, histRows] = await Promise.all([
          fetchSheet(sheetId, 'KPIs'),
          fetchSheet(sheetId, 'Leads'),
          fetchSheet(sheetId, 'Freelancers'),
          fetchSheet(sheetId, 'ToolsROI'),
          fetchSheet(sheetId, 'KPIHistory').catch(() => null),
        ])
        if (cancelled) return
        setKpis(parseKpis(kpiRows)             ?? [])
        setLeads(parseLeads(leadRows)           ?? [])
        setFreelancers(parseFreelancers(flRows) ?? [])
        setTools(parseTools(toolRows)           ?? [])
        setKpiHistory(histRows ? (parseKpiHistory(histRows) ?? []) : [])

        setLastRefreshed(new Date())
      } catch (err) {
        if (cancelled) return
        console.warn('Sheet fetch failed:', err.message)
        setError(err.message)
        setKpis([]); setLeads([]); setFreelancers([])
        setTools([]); setKpiHistory([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    fetchAll()
    return () => { cancelled = true }
  }, [sheetId, fetchKey])

  return {
    kpis, leads, freelancers, tools, kpiHistory,
    loading, error, lastRefreshed,
    sheetId, setSheetId,
    refreshMins, setRefreshMins,
    refresh,
  }
}

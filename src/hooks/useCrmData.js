import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { supabase } from '../lib/supabase'
import { notifySaved } from '../lib/saveNotify'

// Some network-failure patterns (e.g. a request that dies mid-flight) never resolve or reject
// through the Supabase client at all, leaving a fetch call permanently pending — which would
// leave the UI stuck on stale/loading data forever with no way to surface an error. Race every
// initial-load fetch against a timeout so it always eventually settles one way or the other.
function withTimeout(promise, ms = 15000) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`Request timed out after ${ms / 1000}s`)), ms)),
  ])
}

// ── Lead override mappers ─────────────────────────────────────────────────────

function rowToOverride(r) {
  const o = {}
  if (r.stage             != null) o.stage            = r.stage
  if (r.follow_up_date    != null) o.followUpDate     = r.follow_up_date
  if (r.notes             != null) o.notes            = r.notes
  if (r.assigned_to       != null) o.assignedTo       = r.assigned_to
  if (r.deal_status       != null) o.dealStatus       = r.deal_status
  if (r.pipeline_value    != null) o.pipelineValue    = Number(r.pipeline_value)
  if (r.email             != null) o.email            = r.email
  if (r.phone             != null) o.phone            = r.phone
  if (r.email_sent        != null) o.emailSent        = r.email_sent
  if (r.linkedin_invite   != null) o.linkedinInvite   = r.linkedin_invite
  if (r.email_replied     != null) o.emailReplied     = r.email_replied
  if (r.linkedin_accepted != null) o.linkedinAccepted = r.linkedin_accepted
  if (r.discovery_call    != null) o.discoveryCall    = r.discovery_call
  if (r.qualified_opp     != null) o.qualifiedOpp     = r.qualified_opp
  if (r.proposal_sent     != null) o.proposalSent     = r.proposal_sent
  return o
}

function overridePatchToRow(lead_key, patch) {
  const row = { lead_key, updated_at: new Date().toISOString() }
  if ('stage'            in patch) row.stage             = patch.stage
  if ('followUpDate'     in patch) row.follow_up_date    = patch.followUpDate || null
  if ('notes'            in patch) row.notes             = patch.notes
  if ('assignedTo'       in patch) row.assigned_to       = patch.assignedTo
  if ('dealStatus'       in patch) row.deal_status       = patch.dealStatus
  if ('pipelineValue'    in patch) row.pipeline_value    = patch.pipelineValue
  if ('email'            in patch) row.email             = patch.email
  if ('phone'            in patch) row.phone             = patch.phone
  if ('emailSent'        in patch) row.email_sent        = patch.emailSent
  if ('linkedinInvite'   in patch) row.linkedin_invite   = patch.linkedinInvite
  if ('emailReplied'     in patch) row.email_replied     = patch.emailReplied
  if ('linkedinAccepted' in patch) row.linkedin_accepted = patch.linkedinAccepted
  if ('discoveryCall'    in patch) row.discovery_call    = patch.discoveryCall
  if ('qualifiedOpp'     in patch) row.qualified_opp     = patch.qualifiedOpp
  if ('proposalSent'     in patch) row.proposal_sent     = patch.proposalSent
  return row
}

// ── useSupabaseLeadOverrides ──────────────────────────────────────────────────
// Stores edits made to Google Sheet leads (sheet rows are read-only; overrides sit on top).

export function useSupabaseLeadOverrides() {
  const [overridesMap, setOverridesMap] = useState({})   // { 'Company||Contact': {field: value} }
  const [loading, setLoading] = useState(true)

  const fetchAll = useCallback(async () => {
    const { data } = await supabase.from('crm_lead_overrides').select('*')
    const m = {}
    for (const r of data || []) m[r.lead_key] = rowToOverride(r)
    setOverridesMap(m)
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchAll()
    // This table grows to roughly one row per edited lead (hundreds over time) — patch the
    // one changed key instead of re-selecting and rebuilding the whole map on every edit.
    const sub = supabase.channel('crm_lead_overrides')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'crm_lead_overrides' }, payload => {
        setOverridesMap(prev => ({ ...prev, [payload.new.lead_key]: rowToOverride(payload.new) }))
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'crm_lead_overrides' }, payload => {
        setOverridesMap(prev => ({ ...prev, [payload.new.lead_key]: rowToOverride(payload.new) }))
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'crm_lead_overrides' }, payload => {
        setOverridesMap(prev => { const next = { ...prev }; delete next[payload.old.lead_key]; return next })
      })
      .subscribe()
    return () => supabase.removeChannel(sub)
  }, [fetchAll])

  const getMerged = useCallback((lead) => {
    const key = `${lead.company}||${lead.contact}`
    const ov  = overridesMap[key] || {}
    return {
      ...lead,
      stage:            'stage'            in ov ? ov.stage            : (lead.stage || lead.status || ''),
      followUpDate:     'followUpDate'     in ov ? ov.followUpDate     : (lead.followUpDate || ''),
      notes:            'notes'            in ov ? ov.notes            : (lead.notes || ''),
      assignedTo:       'assignedTo'       in ov ? ov.assignedTo       : (lead.assignedTo || ''),
      dealStatus:       'dealStatus'       in ov ? ov.dealStatus       : (lead.dealStatus || 'Active'),
      pipelineValue:    'pipelineValue'    in ov ? ov.pipelineValue    : (lead.pipelineValue ?? 0),
      email:            'email'            in ov ? ov.email            : (lead.email || ''),
      phone:            'phone'            in ov ? ov.phone            : (lead.phone || ''),
      emailSent:        'emailSent'        in ov ? ov.emailSent        : (lead.emailSent ?? false),
      linkedinInvite:   'linkedinInvite'   in ov ? ov.linkedinInvite   : (lead.linkedinInvite ?? false),
      emailReplied:     'emailReplied'     in ov ? ov.emailReplied     : (lead.emailReplied ?? false),
      linkedinAccepted: 'linkedinAccepted' in ov ? ov.linkedinAccepted : (lead.linkedinAccepted ?? false),
      discoveryCall:    'discoveryCall'    in ov ? ov.discoveryCall    : (lead.discoveryCall ?? false),
      qualifiedOpp:     'qualifiedOpp'     in ov ? ov.qualifiedOpp     : (lead.qualifiedOpp ?? false),
      proposalSent:     'proposalSent'     in ov ? ov.proposalSent     : (lead.proposalSent ?? false),
      _edited:          Object.keys(ov).length > 0,
    }
  }, [overridesMap])

  const update = useCallback(async (lead, fields) => {
    const lead_key = `${lead.company}||${lead.contact}`
    const row = overridePatchToRow(lead_key, fields)
    const { error } = await supabase.from('crm_lead_overrides').upsert(row, { onConflict: 'lead_key' })
    if (!error) { setOverridesMap(prev => ({ ...prev, [lead_key]: { ...(prev[lead_key] || {}), ...fields } })); notifySaved() }
  }, [])

  return { getMerged, update, overridesMap, loading }
}

// ── useSupabaseKpiHistory ─────────────────────────────────────────────────────
// Weekly KPI snapshots — one row per week with all KPI values in a JSON blob.

export function useSupabaseKpiHistory() {
  const [history, setHistory] = useState([])   // [{weekKey, kpiKey: value, ...}]
  const [loading, setLoading] = useState(true)

  const fetchAll = useCallback(async () => {
    const { data } = await supabase.from('crm_kpi_history').select('*').order('week_key')
    setHistory((data || []).map(r => ({ weekKey: r.week_key, ...r.data })))
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchAll()
    const sub = supabase.channel('crm_kpi_history')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'crm_kpi_history' }, fetchAll)
      .subscribe()
    return () => supabase.removeChannel(sub)
  }, [fetchAll])

  const snapshotWeek = useCallback(async (weekKey, allKpiValues) => {
    const { error } = await supabase.from('crm_kpi_history').upsert(
      { week_key: weekKey, data: allKpiValues, updated_at: new Date().toISOString() },
      { onConflict: 'week_key' }
    )
    // Only reflect the write locally once it's actually confirmed — otherwise a failed save
    // would still look successful in the UI (and vanish on next reload) with no error surfaced.
    if (error) return error
    setHistory(prev => {
      const entry = { weekKey, ...allKpiValues }
      const idx = prev.findIndex(h => h.weekKey === weekKey)
      return idx >= 0 ? prev.map((h, i) => i === idx ? entry : h) : [...prev, entry]
    })
    return null
  }, [])

  return { history, snapshotWeek, loading }
}

// ── useSupabaseSetting ────────────────────────────────────────────────────────
// Generic shared key-value store. Used for: 'kpi_rows', 'kpi_targets', 'weekly_pulse'.

export function useSupabaseSetting(key, defaultValue) {
  const [value, setValueState] = useState(defaultValue)
  const [loading, setLoading]  = useState(true)

  const fetchValue = useCallback(async () => {
    const { data } = await supabase
      .from('crm_settings').select('value').eq('key', key).maybeSingle()
    setValueState(data?.value ?? defaultValue)
    setLoading(false)
  }, [key])

  useEffect(() => {
    fetchValue()
    const sub = supabase.channel(`crm_settings_${key}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'crm_settings', filter: `key=eq.${key}` }, fetchValue)
      .subscribe()
    return () => supabase.removeChannel(sub)
  }, [fetchValue, key])

  const setValue = useCallback(async (newValue) => {
    let previous
    setValueState(prev => { previous = prev; return newValue })
    const { error } = await supabase.from('crm_settings').upsert(
      { key, value: newValue, updated_at: new Date().toISOString() },
      { onConflict: 'key' }
    )
    if (error) {
      // Revert the optimistic update — otherwise a failed save still looks like it succeeded
      setValueState(previous)
    } else {
      notifySaved()
    }
    return error
  }, [key])

  return { value, setValue, loading }
}

// ── camelCase ↔ snake_case mappers ────────────────────────────────────────────

function rowToLead(r) {
  return {
    _id:              r.id,
    _source:          'db',
    dateAdded:        r.date_added,
    company:          r.company,
    contactFirstName: r.contact_first_name || '',
    contactLastName:  r.contact_last_name  || '',
    contact:          r.contact       || '',
    email:            r.email         || '',
    phone:            r.phone         || '',
    industry:         r.industry      || '',
    size:             r.size          || '',
    source:           r.source        || '',
    stage:            r.stage         || '',
    pipelineValue:    r.pipeline_value ?? 0,
    dealStatus:       r.deal_status   || 'Active',
    assignedTo:       r.assigned_to   || '',
    notes:            r.notes         || '',
    followUpDate:     r.follow_up_date || '',
    emailSent:        r.email_sent        ?? false,
    linkedinInvite:   r.linkedin_invite   ?? false,
    emailReplied:     r.email_replied     ?? false,
    linkedinAccepted: r.linkedin_accepted ?? false,
    discoveryCall:    r.discovery_call    ?? false,
    qualifiedOpp:     r.qualified_opp     ?? false,
    proposalSent:     r.proposal_sent     ?? false,
  }
}

function leadToRow(l) {
  return {
    date_added:        l.dateAdded     || new Date().toISOString().slice(0, 10),
    company:           l.company,
    contact_first_name: l.contactFirstName || null,
    contact_last_name:  l.contactLastName  || null,
    contact:           l.contact       || null,
    email:             l.email         || null,
    phone:             l.phone         || null,
    industry:          l.industry      || null,
    size:              l.size          || null,
    source:            l.source        || null,
    stage:             l.stage         || null,
    pipeline_value:    l.pipelineValue  ?? 0,
    deal_status:       l.dealStatus    || 'Active',
    assigned_to:       l.assignedTo    || null,
    notes:             l.notes         || null,
    follow_up_date:    l.followUpDate  || null,
    email_sent:        l.emailSent        ?? false,
    linkedin_invite:   l.linkedinInvite   ?? false,
    email_replied:     l.emailReplied     ?? false,
    linkedin_accepted: l.linkedinAccepted ?? false,
    discovery_call:    l.discoveryCall    ?? false,
    qualified_opp:     l.qualifiedOpp     ?? false,
    proposal_sent:     l.proposalSent     ?? false,
  }
}

function patchToLeadRow(patch) {
  const map = {
    dateAdded:        'date_added',
    company:          'company',
    contactFirstName: 'contact_first_name',
    contactLastName:  'contact_last_name',
    contact:          'contact',
    email:            'email',
    phone:            'phone',
    industry:         'industry',
    size:             'size',
    source:           'source',
    stage:            'stage',
    pipelineValue:    'pipeline_value',
    dealStatus:       'deal_status',
    assignedTo:       'assigned_to',
    notes:            'notes',
    followUpDate:     'follow_up_date',
    emailSent:        'email_sent',
    linkedinInvite:   'linkedin_invite',
    emailReplied:     'email_replied',
    linkedinAccepted: 'linkedin_accepted',
    discoveryCall:    'discovery_call',
    qualifiedOpp:     'qualified_opp',
    proposalSent:     'proposal_sent',
  }
  const row = {}
  for (const [k, v] of Object.entries(patch)) {
    if (map[k]) row[map[k]] = v
  }
  return row
}

// ── useSupabaseLeads ──────────────────────────────────────────────────────────

export function useSupabaseLeads() {
  const [leads, setLeads]   = useState([])
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState(null)

  const fetchLeads = useCallback(async () => {
    // Keep the last-known-good leads on screen if this fetch fails, rather than replacing
    // them with an empty state that's indistinguishable from "there really are no leads."
    try {
      const { data, error } = await withTimeout(supabase
        .from('crm_leads')
        .select('*')
        .order('created_at', { ascending: false }))
      setFetchError(error ? error.message : null)
      if (!error) setLeads((data || []).map(rowToLead))
    } catch (e) {
      setFetchError(e.message)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchLeads()
    // Patch state incrementally per row instead of refetching all leads on every change —
    // a full refetch here re-downloads and re-renders the whole table for every connected
    // client on any single team member's edit, which is what made the dashboard feel frozen.
    const sub = supabase
      .channel('crm_leads')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'crm_leads' }, payload => {
        setLeads(prev => prev.some(l => l._id === payload.new.id) ? prev : [rowToLead(payload.new), ...prev])
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'crm_leads' }, payload => {
        setLeads(prev => prev.map(l => l._id === payload.new.id ? rowToLead(payload.new) : l))
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'crm_leads' }, payload => {
        setLeads(prev => prev.filter(l => l._id !== payload.old.id))
      })
      .subscribe()
    return () => supabase.removeChannel(sub)
  }, [fetchLeads])

  const addLead = useCallback(async (lead) => {
    const { data, error } = await supabase
      .from('crm_leads')
      .insert([leadToRow(lead)])
      .select()
      .single()
    // Guard against the realtime INSERT broadcast for this same row winning the race and
    // arriving before this response does — without it, the row would be added twice.
    if (!error && data) { setLeads(prev => prev.some(l => l._id === data.id) ? prev : [rowToLead(data), ...prev]); notifySaved() }
    return error
  }, [])

  const updateLead = useCallback(async (id, patch) => {
    // Optimistic: update UI immediately
    let snapshot = null
    setLeads(prev => {
      snapshot = prev.find(l => l._id === id) || null
      return prev.map(l => l._id === id ? { ...l, ...patch } : l)
    })
    const { error } = await supabase
      .from('crm_leads')
      .update(patchToLeadRow(patch))
      .eq('id', id)
    if (error) {
      // Revert to snapshot on failure
      if (snapshot) setLeads(prev => prev.map(l => l._id === id ? snapshot : l))
    } else {
      notifySaved()
    }
    return error
  }, [])

  const deleteLead = useCallback(async (id) => {
    const { error } = await supabase.from('crm_leads').delete().eq('id', id)
    if (!error) { setLeads(prev => prev.filter(l => l._id !== id)); notifySaved() }
    return error
  }, [])

  const bulkAddLeads = useCallback(async (leadList) => {
    const rows = leadList.map(leadToRow)
    const { data, error } = await supabase.from('crm_leads').insert(rows).select()
    if (!error && data) { setLeads(prev => [...(data || []).map(rowToLead), ...prev]); notifySaved() }
    return { error, ids: (data || []).map(d => d.id) }
  }, [])

  const bulkDeleteLeads = useCallback(async (ids) => {
    const { error } = await supabase.from('crm_leads').delete().in('id', ids)
    if (!error) { setLeads(prev => prev.filter(l => !ids.includes(l._id))); notifySaved() }
    return error
  }, [])

  return { leads, loading, fetchError, addLead, updateLead, deleteLead, bulkAddLeads, bulkDeleteLeads, refetch: fetchLeads }
}

// ── Freelancer mappers ────────────────────────────────────────────────────────

function rowToFL(r) {
  return {
    _id:          r.id,
    name:         r.name,
    newLeads:       { actual: r.new_leads_actual       ?? 0, target: r.new_leads_target       ?? 0 },
    emailSent:      { actual: r.email_sent_actual      ?? 0, target: r.email_sent_target      ?? 0 },
    linkedinInvite: { actual: r.linkedin_invite_actual ?? 0, target: r.linkedin_invite_target ?? 0 },
    eventLeads:     { actual: r.event_leads_actual     ?? 0, target: r.event_leads_target     ?? 0 },
    followupsDone:  { actual: r.followups_done_actual  ?? 0, target: r.followups_done_target  ?? 0 },
    meetingSetup:   { actual: r.meeting_setup_actual   ?? 0, target: r.meeting_setup_target   ?? 0 },
  }
}

function flToRow(f) {
  return {
    name:                    f.name,
    new_leads_actual:        f.newLeads?.actual       ?? 0,
    new_leads_target:        f.newLeads?.target       ?? 0,
    email_sent_actual:       f.emailSent?.actual      ?? 0,
    email_sent_target:       f.emailSent?.target      ?? 0,
    linkedin_invite_actual:  f.linkedinInvite?.actual ?? 0,
    linkedin_invite_target:  f.linkedinInvite?.target ?? 0,
    event_leads_actual:      f.eventLeads?.actual     ?? 0,
    event_leads_target:      f.eventLeads?.target     ?? 0,
    followups_done_actual:   f.followupsDone?.actual  ?? 0,
    followups_done_target:   f.followupsDone?.target  ?? 0,
    meeting_setup_actual:    f.meetingSetup?.actual   ?? 0,
    meeting_setup_target:    f.meetingSetup?.target   ?? 0,
  }
}

function flPatchToRow(patch) {
  const row = {}
  if (patch.name !== undefined)           row.name = patch.name
  if (patch.newLeads !== undefined)       { row.new_leads_actual       = patch.newLeads.actual;       row.new_leads_target       = patch.newLeads.target       }
  if (patch.emailSent !== undefined)      { row.email_sent_actual      = patch.emailSent.actual;      row.email_sent_target      = patch.emailSent.target      }
  if (patch.linkedinInvite !== undefined) { row.linkedin_invite_actual = patch.linkedinInvite.actual; row.linkedin_invite_target = patch.linkedinInvite.target }
  if (patch.eventLeads !== undefined)     { row.event_leads_actual     = patch.eventLeads.actual;     row.event_leads_target     = patch.eventLeads.target     }
  if (patch.followupsDone !== undefined)  { row.followups_done_actual  = patch.followupsDone.actual;  row.followups_done_target  = patch.followupsDone.target  }
  if (patch.meetingSetup !== undefined)   { row.meeting_setup_actual   = patch.meetingSetup.actual;   row.meeting_setup_target   = patch.meetingSetup.target   }
  return row
}

// ── useSupabaseFreelancers ────────────────────────────────────────────────────

export function useSupabaseFreelancers() {
  const [list, setList]       = useState([])
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState(null)

  const fetchList = useCallback(async () => {
    try {
      const { data, error } = await withTimeout(supabase
        .from('crm_freelancers')
        .select('*')
        .order('created_at', { ascending: true }))
      setFetchError(error ? error.message : null)
      if (!error) setList((data || []).map(rowToFL))
    } catch (e) {
      setFetchError(e.message)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchList()
    const sub = supabase
      .channel('crm_freelancers')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'crm_freelancers' }, payload => {
        setList(prev => prev.some(f => f._id === payload.new.id) ? prev : [...prev, rowToFL(payload.new)])
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'crm_freelancers' }, payload => {
        setList(prev => prev.map(f => f._id === payload.new.id ? rowToFL(payload.new) : f))
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'crm_freelancers' }, payload => {
        setList(prev => prev.filter(f => f._id !== payload.old.id))
      })
      .subscribe()
    return () => supabase.removeChannel(sub)
  }, [fetchList])

  const addFL = useCallback(async (f) => {
    const { data, error } = await supabase
      .from('crm_freelancers')
      .insert([flToRow(f)])
      .select()
      .single()
    if (!error && data) { setList(prev => prev.some(f => f._id === data.id) ? prev : [...prev, rowToFL(data)]); notifySaved() }
    return error
  }, [])

  const updateFL = useCallback(async (id, patch) => {
    let snapshot = null
    setList(prev => {
      snapshot = prev.find(f => f._id === id) || null
      return prev.map(f => f._id === id ? { ...f, ...patch } : f)
    })
    const { error } = await supabase
      .from('crm_freelancers')
      .update(flPatchToRow(patch))
      .eq('id', id)
    if (error) {
      if (snapshot) setList(prev => prev.map(f => f._id === id ? snapshot : f))
    } else {
      notifySaved()
    }
    return error
  }, [])

  const removeFL = useCallback(async (id) => {
    if (!window.confirm('Remove this freelancer?')) return
    const { error } = await supabase.from('crm_freelancers').delete().eq('id', id)
    if (!error) { setList(prev => prev.filter(f => f._id !== id)); notifySaved() }
    return error
  }, [])

  return { list, loading, fetchError, addFL, updateFL, removeFL }
}

// ── Tools mappers ─────────────────────────────────────────────────────────────

function rowToTool(r) {
  return {
    _id:                     r.id,
    _local:                  false,
    name:                    r.name,
    leadsGenerated:          r.leads_generated          ?? 0,
    emailsSent:              r.emails_sent              ?? 0,
    emailReplied:            r.email_replied            ?? 0,
    inviteSent:              r.invite_sent              ?? 0,
    inviteReplied:           r.invite_replied           ?? 0,
    meetingsBooked:          r.meetings_booked          ?? 0,
    proposalSent:            r.proposal_sent            ?? 0,
    revenueGenerated:        r.revenue_generated        ?? 0,
    monthlyCost:             r.monthly_cost             ?? 0,
    countsTowardTotalLeads:  r.counts_toward_total_leads ?? true,
  }
}

function toolToRow(t) {
  return {
    name:                       t.name,
    leads_generated:            t.leadsGenerated          ?? 0,
    emails_sent:                t.emailsSent              ?? 0,
    email_replied:              t.emailReplied            ?? 0,
    invite_sent:                t.inviteSent              ?? 0,
    invite_replied:             t.inviteReplied           ?? 0,
    meetings_booked:            t.meetingsBooked          ?? 0,
    proposal_sent:              t.proposalSent            ?? 0,
    revenue_generated:          t.revenueGenerated        ?? 0,
    monthly_cost:               t.monthlyCost             ?? 0,
    counts_toward_total_leads:  t.countsTowardTotalLeads  ?? true,
  }
}

function toolPatchToRow(patch) {
  const map = {
    name:                    'name',
    leadsGenerated:          'leads_generated',
    emailsSent:              'emails_sent',
    emailReplied:            'email_replied',
    inviteSent:              'invite_sent',
    inviteReplied:           'invite_replied',
    meetingsBooked:          'meetings_booked',
    proposalSent:            'proposal_sent',
    revenueGenerated:        'revenue_generated',
    monthlyCost:             'monthly_cost',
    countsTowardTotalLeads:  'counts_toward_total_leads',
  }
  const row = {}
  for (const [k, v] of Object.entries(patch)) {
    if (map[k]) row[map[k]] = v
  }
  return row
}

// ── useSupabaseTools ──────────────────────────────────────────────────────────

export function useSupabaseTools() {
  const [tools, setTools]     = useState([])
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState(null)

  const fetchTools = useCallback(async () => {
    try {
      const { data, error } = await withTimeout(supabase
        .from('crm_tools')
        .select('*')
        .order('created_at', { ascending: true }))
      setFetchError(error ? error.message : null)
      if (!error) setTools((data || []).map(rowToTool))
    } catch (e) {
      setFetchError(e.message)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchTools()
    const sub = supabase
      .channel('crm_tools')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'crm_tools' }, payload => {
        setTools(prev => prev.some(t => t._id === payload.new.id) ? prev : [...prev, rowToTool(payload.new)])
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'crm_tools' }, payload => {
        setTools(prev => prev.map(t => t._id === payload.new.id ? rowToTool(payload.new) : t))
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'crm_tools' }, payload => {
        setTools(prev => prev.filter(t => t._id !== payload.old.id))
      })
      .subscribe()
    return () => supabase.removeChannel(sub)
  }, [fetchTools])

  const addTool = useCallback(async (t) => {
    const { data, error } = await supabase
      .from('crm_tools')
      .insert([toolToRow(t)])
      .select()
      .single()
    if (!error && data) { setTools(prev => prev.some(t => t._id === data.id) ? prev : [...prev, rowToTool(data)]); notifySaved() }
    return error
  }, [])

  const updateTool = useCallback(async (id, patch) => {
    let snapshot = null
    setTools(prev => {
      snapshot = prev.find(t => t._id === id) || null
      return prev.map(t => t._id === id ? { ...t, ...patch } : t)
    })
    const { error } = await supabase
      .from('crm_tools')
      .update(toolPatchToRow(patch))
      .eq('id', id)
    if (error) {
      if (snapshot) setTools(prev => prev.map(t => t._id === id ? snapshot : t))
    } else {
      notifySaved()
    }
    return error
  }, [])

  const removeTool = useCallback(async (id) => {
    if (!window.confirm('Remove this tool?')) return
    const { error } = await supabase.from('crm_tools').delete().eq('id', id)
    if (!error) { setTools(prev => prev.filter(t => t._id !== id)); notifySaved() }
    return error
  }, [])

  return { tools, loading, fetchError, addTool, updateTool, removeTool }
}

// ── useSupabaseMeetingNotes ───────────────────────────────────────────────────
export function useSupabaseMeetingNotes() {
  const [meetings, setMeetings] = useState([])
  const [fetchError, setFetchError] = useState(null)

  const fetchMeetings = useCallback(async () => {
    try {
      const { data, error } = await withTimeout(supabase
        .from('crm_meeting_notes')
        .select('*')
        .order('updated_at', { ascending: false }))
      setFetchError(error ? error.message : null)
      if (!error) setMeetings(data || [])
    } catch (e) {
      setFetchError(e.message)
    }
  }, [])

  useEffect(() => {
    fetchMeetings()
    const sub = supabase
      .channel('crm_meeting_notes')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'crm_meeting_notes' }, payload => {
        setMeetings(prev => prev.some(m => m.id === payload.new.id) ? prev : [payload.new, ...prev])
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'crm_meeting_notes' }, payload => {
        setMeetings(prev => prev.map(m => m.id === payload.new.id ? payload.new : m))
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'crm_meeting_notes' }, payload => {
        setMeetings(prev => prev.filter(m => m.id !== payload.old.id))
      })
      .subscribe()
    return () => supabase.removeChannel(sub)
  }, [fetchMeetings])

  const addMeeting = useCallback(async (record) => {
    // Optimistic: show record immediately with a temp id
    const tempId = `temp_${Date.now()}`
    const tempRow = {
      id: tempId, company: record.company, contact: record.contact || '',
      meeting_links: record.meeting_links || [], notes: record.notes || '',
      created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    }
    setMeetings(prev => [tempRow, ...prev])

    const { data, error } = await supabase
      .from('crm_meeting_notes')
      .insert([{ company: record.company, contact: record.contact, meeting_links: record.meeting_links || [], notes: record.notes || '' }])
      .select().single()
    if (!error && data) {
      // If the realtime INSERT broadcast for this row already landed (and added it) while this
      // request was in flight, drop the temp row instead of also keeping this duplicate copy.
      setMeetings(prev => {
        const withoutTemp = prev.filter(m => m.id !== tempId)
        return withoutTemp.some(m => m.id === data.id) ? withoutTemp : [data, ...withoutTemp]
      })
      notifySaved()
    } else {
      setMeetings(prev => prev.filter(m => m.id !== tempId))
    }
    return error
  }, [])

  const updateMeeting = useCallback(async (id, patch) => {
    let snapshot = null
    setMeetings(prev => {
      snapshot = prev.find(m => m.id === id) || null
      return prev.map(m => m.id === id ? { ...m, ...patch } : m)
    })
    const { error } = await supabase
      .from('crm_meeting_notes')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', id)
    if (error) {
      if (snapshot) setMeetings(prev => prev.map(m => m.id === id ? snapshot : m))
    } else {
      notifySaved()
    }
    return error
  }, [])

  const removeMeeting = useCallback(async (id) => {
    if (!window.confirm('Delete this meeting record?')) return
    const { error } = await supabase.from('crm_meeting_notes').delete().eq('id', id)
    if (!error) { setMeetings(prev => prev.filter(m => m.id !== id)); notifySaved() }
  }, [])

  return { meetings, fetchError, addMeeting, updateMeeting, removeMeeting }
}

// ── useSupabaseFreelancerRecordings ───────────────────────────────────────────
// Meeting recordings directory scoped to freelancers (separate from client-scoped crm_meeting_notes).

export function useSupabaseFreelancerRecordings() {
  const [records, setRecords] = useState([])
  const [fetchError, setFetchError] = useState(null)

  const fetchRecords = useCallback(async () => {
    try {
      const { data, error } = await withTimeout(supabase
        .from('crm_freelancer_recordings')
        .select('*')
        .order('updated_at', { ascending: false }))
      setFetchError(error ? error.message : null)
      if (!error) setRecords(data || [])
    } catch (e) {
      setFetchError(e.message)
    }
  }, [])

  useEffect(() => {
    fetchRecords()
    const sub = supabase
      .channel('crm_freelancer_recordings')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'crm_freelancer_recordings' }, payload => {
        setRecords(prev => prev.some(r => r.id === payload.new.id) ? prev : [payload.new, ...prev])
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'crm_freelancer_recordings' }, payload => {
        setRecords(prev => prev.map(r => r.id === payload.new.id ? payload.new : r))
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'crm_freelancer_recordings' }, payload => {
        setRecords(prev => prev.filter(r => r.id !== payload.old.id))
      })
      .subscribe()
    return () => supabase.removeChannel(sub)
  }, [fetchRecords])

  const addRecording = useCallback(async (record) => {
    const tempId = `temp_${Date.now()}`
    const tempRow = {
      id: tempId, freelancer_name: record.freelancer_name,
      recording_links: record.recording_links || [], notes: record.notes || '',
      created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    }
    setRecords(prev => [tempRow, ...prev])

    const { data, error } = await supabase
      .from('crm_freelancer_recordings')
      .insert([{ freelancer_name: record.freelancer_name, recording_links: record.recording_links || [], notes: record.notes || '' }])
      .select().single()
    if (!error && data) {
      setRecords(prev => {
        const withoutTemp = prev.filter(r => r.id !== tempId)
        return withoutTemp.some(r => r.id === data.id) ? withoutTemp : [data, ...withoutTemp]
      })
      notifySaved()
    } else {
      setRecords(prev => prev.filter(r => r.id !== tempId))
    }
    return error
  }, [])

  const updateRecording = useCallback(async (id, patch) => {
    let snapshot = null
    setRecords(prev => {
      snapshot = prev.find(r => r.id === id) || null
      return prev.map(r => r.id === id ? { ...r, ...patch } : r)
    })
    const { error } = await supabase
      .from('crm_freelancer_recordings')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', id)
    if (error) {
      if (snapshot) setRecords(prev => prev.map(r => r.id === id ? snapshot : r))
    } else {
      notifySaved()
    }
    return error
  }, [])

  const removeRecording = useCallback(async (id) => {
    if (!window.confirm('Delete this recording record?')) return
    const { error } = await supabase.from('crm_freelancer_recordings').delete().eq('id', id)
    if (!error) { setRecords(prev => prev.filter(r => r.id !== id)); notifySaved() }
  }, [])

  return { records, fetchError, addRecording, updateRecording, removeRecording }
}

// ── Contact → Lead auto-create helper ────────────────────────────────────────

function contactToLeadRow(c) {
  const noteLines = []
  if (c.phone1)    noteLines.push(`Phone: ${c.phone1}`)
  if (c.phone2)    noteLines.push(`Phone 2: ${c.phone2}`)
  if (c.phone3)    noteLines.push(`Phone 3: ${c.phone3}`)
  if (c.email)     noteLines.push(`Email: ${c.email}`)
  if (c.email2)    noteLines.push(`Email 2: ${c.email2}`)
  if (c.linkedin)  noteLines.push(`LinkedIn: ${c.linkedin}`)
  if (c.website)   noteLines.push(`Website: ${c.website}`)
  const loc = [c.state, c.country].filter(Boolean).join(', ')
  if (loc)         noteLines.push(`Location: ${loc}`)
  if (c.notes)     noteLines.push(`Notes: ${c.notes}`)
  const fullName = c.fullName || [c.firstName, c.lastName].filter(Boolean).join(' ')
  const contactStr = c.role ? `${fullName} (${c.role})` : fullName
  return {
    date_added:          new Date().toISOString().slice(0, 10),
    company:             c.company || fullName,
    contact_first_name:  c.firstName || null,
    contact_last_name:   c.lastName  || null,
    contact:             contactStr,
    industry:          c.industry || null,
    size:              null,
    source:            'Contact',
    stage:             'Cold Email Outreach to be sent',
    pipeline_value:    0,
    deal_status:       'Active',
    assigned_to:       null,
    notes:             noteLines.length ? noteLines.join('\n') : null,
    follow_up_date:    null,
    email_sent:        false,
    linkedin_invite:   false,
    email_replied:     false,
    linkedin_accepted: false,
    discovery_call:    false,
    qualified_opp:     false,
    proposal_sent:     false,
  }
}

// ── Contacts mappers ──────────────────────────────────────────────────────────

function rowToContact(r) {
  const first = r.first_name || ''
  const last  = r.last_name  || ''
  return {
    id:        r.id,
    firstName: first,
    lastName:  last,
    fullName:  r.full_name || [first, last].filter(Boolean).join(' '),
    role:      r.role      || '',
    company:   r.company   || '',
    phone1:    r.phone1    || '',
    phone2:    r.phone2    || '',
    phone3:    r.phone3    || '',
    email:     r.email     || '',
    email2:    r.email2    || '',
    linkedin:  r.linkedin  || '',
    website:   r.website   || '',
    industry:  r.industry  || '',
    country:   r.country   || '',
    state:     r.state     || '',
    notes:     r.notes     || '',
    updates:   r.updates   || [],
    dateAdded: r.date_added || '',
  }
}

function contactToRow(c) {
  const fullName = c.fullName || [c.firstName, c.lastName].filter(Boolean).join(' ')
  return {
    full_name:  fullName,
    first_name: c.firstName || null,
    last_name:  c.lastName  || null,
    role:       c.role      || null,
    company:    c.company   || null,
    phone1:     c.phone1    || null,
    phone2:     c.phone2    || null,
    phone3:     c.phone3    || null,
    email:      c.email     || null,
    email2:     c.email2    || null,
    linkedin:   c.linkedin  || null,
    website:    c.website   || null,
    industry:   c.industry  || null,
    country:    c.country   || null,
    state:      c.state     || null,
    notes:      c.notes     || null,
    updates:    c.updates   || [],
    date_added: c.dateAdded || new Date().toISOString().slice(0, 10),
  }
}

// ── useSupabaseContacts ───────────────────────────────────────────────────────

export function useSupabaseContacts() {
  const [contacts, setContacts] = useState([])
  const [loading, setLoading]   = useState(true)
  const [fetchError, setFetchError] = useState(null)
  const contactsRef = useRef([])

  const fetchContacts = useCallback(async () => {
    try {
      const { data, error } = await withTimeout(supabase
        .from('crm_contacts')
        .select('*')
        .order('created_at', { ascending: false }))
      setFetchError(error ? error.message : null)
      if (!error) {
        const mapped = (data || []).map(rowToContact)
        setContacts(mapped)
        contactsRef.current = mapped
      }
    } catch (e) {
      setFetchError(e.message)
    }
    setLoading(false)
  }, [])

  // Keep ref in sync with state for use inside callbacks
  const syncRef = (updater) => {
    setContacts(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      contactsRef.current = next
      return next
    })
  }

  useEffect(() => {
    fetchContacts()
    const sub = supabase
      .channel('crm_contacts')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'crm_contacts' }, payload => {
        syncRef(prev => prev.some(c => c.id === payload.new.id) ? prev : [rowToContact(payload.new), ...prev])
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'crm_contacts' }, payload => {
        syncRef(prev => prev.map(c => c.id === payload.new.id ? rowToContact(payload.new) : c))
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'crm_contacts' }, payload => {
        syncRef(prev => prev.filter(c => c.id !== payload.old.id))
      })
      .subscribe()
    return () => supabase.removeChannel(sub)
  }, [fetchContacts])

  // Build the company/contact string that was stored in crm_leads when the contact was created
  function leadMatchFor(c) {
    const fullName = c.fullName || [c.firstName, c.lastName].filter(Boolean).join(' ')
    const contactStr = c.role ? `${fullName} (${c.role})` : fullName
    return { company: c.company || fullName, contact: contactStr }
  }

  const add = useCallback(async (c) => {
    const { data, error } = await supabase
      .from('crm_contacts')
      .insert([contactToRow(c)])
      .select()
      .single()
    if (!error && data) {
      syncRef(prev => prev.some(x => x.id === data.id) ? prev : [rowToContact(data), ...prev])
      // Mirrors importMany's handling below — this cascaded insert's result was never checked,
      // so a failure here left a contact with no matching lead and no visible sign anything went wrong.
      const { error: leadErr } = await supabase.from('crm_leads').insert([contactToLeadRow(c)])
      if (leadErr) console.warn('Lead auto-create failed for new contact:', leadErr.message)
      notifySaved()
    }
    return error
  }, [])

  const update = useCallback(async (id, patch) => {
    const patchRow = {}
    const fieldMap = {
      fullName: 'full_name', firstName: 'first_name', lastName: 'last_name', role: 'role', company: 'company', phone1: 'phone1', phone2: 'phone2',
      phone3: 'phone3', email: 'email', email2: 'email2', linkedin: 'linkedin',
      website: 'website', industry: 'industry', country: 'country', state: 'state',
      notes: 'notes', updates: 'updates', dateAdded: 'date_added',
    }
    for (const [k, v] of Object.entries(patch)) {
      if (fieldMap[k]) patchRow[fieldMap[k]] = v
    }
    const before = contactsRef.current.find(c => c.id === id)
    const { error } = await supabase.from('crm_contacts').update(patchRow).eq('id', id)
    if (!error) {
      syncRef(prev => prev.map(c => c.id === id ? { ...c, ...patch } : c))
      notifySaved()

      // Keep the auto-created lead's identity fields in sync so name/company matching
      // (used by getContactInfo, syncLeadToContact, and delete cascades) never goes stale.
      const identityChanged = ['firstName', 'lastName', 'company', 'role'].some(k => k in patch)
      if (before && identityChanged) {
        const after   = { ...before, ...patch }
        const oldMatch = leadMatchFor(before)
        const newMatch = leadMatchFor(after)
        if (oldMatch.company !== newMatch.company || oldMatch.contact !== newMatch.contact) {
          await supabase.from('crm_leads')
            .update({ company: newMatch.company, contact: newMatch.contact })
            .eq('source', 'Contact').eq('company', oldMatch.company).eq('contact', oldMatch.contact)
        }
      }
    }
    return error
  }, [])

  const remove = useCallback(async (id) => {
    // Cascade: delete the auto-created lead for this contact
    const c = contactsRef.current.find(x => x.id === id)
    if (c) {
      const { company, contact } = leadMatchFor(c)
      await supabase.from('crm_leads').delete()
        .eq('source', 'Contact').eq('company', company).eq('contact', contact)
    }
    const { error } = await supabase.from('crm_contacts').delete().eq('id', id)
    if (!error) { syncRef(prev => prev.filter(c => c.id !== id)); notifySaved() }
    return error
  }, [])

  const removeMany = useCallback(async (ids) => {
    // Cascade: delete auto-created leads for all selected contacts
    const toDelete = ids
      .map(id => contactsRef.current.find(x => x.id === id))
      .filter(Boolean)
    for (const c of toDelete) {
      const { company, contact } = leadMatchFor(c)
      await supabase.from('crm_leads').delete()
        .eq('source', 'Contact').eq('company', company).eq('contact', contact)
    }
    const { error } = await supabase.from('crm_contacts').delete().in('id', ids)
    if (!error) { syncRef(prev => prev.filter(c => !ids.includes(c.id))); notifySaved() }
    return error
  }, [])

  const importMany = useCallback(async (list, replace = false) => {
    if (replace) {
      // Cascade: wipe all contact-sourced leads before replacing contacts
      await supabase.from('crm_leads').delete().eq('source', 'Contact')
      const { error: delErr } = await supabase.from('crm_contacts').delete().neq('id', '00000000-0000-0000-0000-000000000000')
      if (delErr) return { error: delErr, ids: [] }
      syncRef([])
    }
    const rows = list.map(contactToRow)
    const { data, error } = await supabase.from('crm_contacts').insert(rows).select()
    if (!error && data) {
      syncRef(prev => replace ? (data || []).map(rowToContact) : [...(data || []).map(rowToContact), ...prev])
      const { error: leadErr } = await supabase.from('crm_leads').insert(list.map(contactToLeadRow))
      if (leadErr) console.warn('Lead auto-create partial failure:', leadErr.message)
      notifySaved()
    }
    return { error, ids: (data || []).map(d => d.id) }
  }, [])

  return { contacts, loading, fetchError, add, update, remove, removeMany, importMany }
}

// ── useLeadStatusUpdates ──────────────────────────────────────────────────────
// Pivot-ready dated follow-up notes. One row per (lead_key, followup_date).

export function useLeadStatusUpdates() {
  const [updates, setUpdates] = useState([])
  const [fetchError, setFetchError] = useState(null)

  const fetchAll = useCallback(async () => {
    try {
      const { data, error } = await withTimeout(supabase
        .from('lead_status_updates')
        .select('*')
        .order('followup_date', { ascending: true }))
      setFetchError(error ? error.message : null)
      if (!error) setUpdates(data || [])
    } catch (e) {
      setFetchError(e.message)
    }
  }, [])

  useEffect(() => {
    fetchAll()
    // One row per (lead, follow-up date) logged — grows without a natural ceiling as the team
    // keeps using the product, so patch incrementally rather than refetch everything on each edit.
    const sub = supabase.channel('lead_status_updates')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'lead_status_updates' }, payload => {
        setUpdates(prev => prev.some(u => u.id === payload.new.id) ? prev : [...prev, payload.new])
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'lead_status_updates' }, payload => {
        setUpdates(prev => prev.map(u => u.id === payload.new.id ? payload.new : u))
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'lead_status_updates' }, payload => {
        setUpdates(prev => prev.filter(u => u.id !== payload.old.id))
      })
      .subscribe()
    return () => supabase.removeChannel(sub)
  }, [fetchAll])

  // Upsert by lead + followup_date. Empty text → delete the row.
  // DB-sourced leads carry a real, stable id (lead._id) — use it as the identity so two leads
  // that happen to share the same company+contact text (duplicate rows) never collide on the
  // same status-update entry. Sheet-sourced leads have no id, so they still key off the
  // company||contact string (matched by the partial "lead_id is null" index).
  const upsertUpdate = useCallback(async (lead, followup_date, update_text) => {
    const lead_key = `${lead.company}||${lead.contact}`
    const lead_id  = lead._id || null
    const matches  = (u) => u.followup_date === followup_date && (lead_id ? u.lead_id === lead_id : (u.lead_key === lead_key && !u.lead_id))

    const trimmed = (update_text || '').trim()
    if (!trimmed) {
      // Delete row if text cleared
      let query = supabase.from('lead_status_updates').delete().eq('followup_date', followup_date)
      query = lead_id ? query.eq('lead_id', lead_id) : query.eq('lead_key', lead_key).is('lead_id', null)
      const { error } = await query
      if (!error) {
        setUpdates(prev => prev.filter(u => !matches(u)))
        notifySaved()
      }
      return error
    }
    const now = new Date().toISOString()
    const row = { lead_key, lead_id, followup_date, update_text: trimmed, updated_at: now }
    // Both partial unique indexes (lead_id-based and lead_key-based) can't be targeted by a
    // single .upsert({onConflict}) call — PostgREST's ON CONFLICT column list isn't matched
    // against a *partial* index without a WHERE clause, which the JS client can't express.
    // Look the row up explicitly instead and insert or update accordingly.
    let findQuery = supabase.from('lead_status_updates').select('id').eq('followup_date', followup_date)
    findQuery = lead_id ? findQuery.eq('lead_id', lead_id) : findQuery.eq('lead_key', lead_key).is('lead_id', null)
    const { data: existing } = await findQuery.maybeSingle()

    const { data, error } = existing
      ? await supabase.from('lead_status_updates').update(row).eq('id', existing.id).select().single()
      : await supabase.from('lead_status_updates').insert(row).select().single()

    if (!error && data) {
      setUpdates(prev => {
        const idx = prev.findIndex(u => u.id === data.id || matches(u))
        return idx >= 0 ? prev.map((u, i) => i === idx ? data : u) : [...prev, data]
      })
      notifySaved()
    }
    return error
  }, [])

  return { statusUpdates: updates, statusUpdatesError: fetchError, upsertStatusUpdate: upsertUpdate }
}

// ── useImportBatches ──────────────────────────────────────────────────────────
// Tracks each CSV import as a batch of row IDs so the whole import can be undone at once.
// Batch records are never deleted — Import History is a permanent log. Undoing a batch only
// deletes the rows it created and marks it "undone" (via crm_batch_undos), it stays visible.

export function useImportBatches() {
  const [batches, setBatches]   = useState([])
  const [undoneIds, setUndoneIds] = useState(new Set())

  const fetchAll = useCallback(async () => {
    const { data } = await supabase
      .from('crm_import_batches')
      .select('*')
      .order('created_at', { ascending: false })
    setBatches(data || [])
  }, [])

  const fetchUndone = useCallback(async () => {
    const { data } = await supabase.from('crm_batch_undos').select('batch_id')
    setUndoneIds(new Set((data || []).map(r => r.batch_id)))
  }, [])

  useEffect(() => {
    fetchAll()
    const sub = supabase.channel('crm_import_batches')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'crm_import_batches' }, fetchAll)
      .subscribe()
    return () => supabase.removeChannel(sub)
  }, [fetchAll])

  useEffect(() => {
    fetchUndone()
    const sub = supabase.channel('crm_batch_undos')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'crm_batch_undos' }, fetchUndone)
      .subscribe()
    return () => supabase.removeChannel(sub)
  }, [fetchUndone])

  const recordBatch = useCallback(async (type, filename, ids) => {
    if (!ids?.length) return
    const { error } = await supabase.from('crm_import_batches').insert([{
      type, filename: filename || 'Unnamed import', item_ids: ids, item_count: ids.length,
    }])
    if (!error) notifySaved()
  }, [])

  const markBatchUndone = useCallback(async (id) => {
    const { error } = await supabase.from('crm_batch_undos').upsert({ batch_id: id }, { onConflict: 'batch_id' })
    if (!error) { setUndoneIds(prev => new Set(prev).add(id)); notifySaved() }
  }, [])

  return { batches, undoneIds, recordBatch, markBatchUndone }
}

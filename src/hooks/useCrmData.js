import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { supabase } from '../lib/supabase'
import { notifySaved } from '../lib/saveNotify'

// ── Lead override mappers ─────────────────────────────────────────────────────

function rowToOverride(r) {
  const o = {}
  if (r.stage             != null) o.stage            = r.stage
  if (r.follow_up_date    != null) o.followUpDate     = r.follow_up_date
  if (r.notes             != null) o.notes            = r.notes
  if (r.assigned_to       != null) o.assignedTo       = r.assigned_to
  if (r.deal_status       != null) o.dealStatus       = r.deal_status
  if (r.pipeline_value    != null) o.pipelineValue    = Number(r.pipeline_value)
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
    const sub = supabase.channel('crm_lead_overrides')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'crm_lead_overrides' }, fetchAll)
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
    await supabase.from('crm_kpi_history').upsert(
      { week_key: weekKey, data: allKpiValues, updated_at: new Date().toISOString() },
      { onConflict: 'week_key' }
    )
    setHistory(prev => {
      const entry = { weekKey, ...allKpiValues }
      const idx = prev.findIndex(h => h.weekKey === weekKey)
      return idx >= 0 ? prev.map((h, i) => i === idx ? entry : h) : [...prev, entry]
    })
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
    setValueState(newValue)
    const { error } = await supabase.from('crm_settings').upsert(
      { key, value: newValue, updated_at: new Date().toISOString() },
      { onConflict: 'key' }
    )
    if (!error) notifySaved()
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

  const fetchLeads = useCallback(async () => {
    const { data, error } = await supabase
      .from('crm_leads')
      .select('*')
      .order('created_at', { ascending: false })
    if (!error) setLeads((data || []).map(rowToLead))
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchLeads()
    const sub = supabase
      .channel('crm_leads')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'crm_leads' }, fetchLeads)
      .subscribe()
    return () => supabase.removeChannel(sub)
  }, [fetchLeads])

  const addLead = useCallback(async (lead) => {
    const { data, error } = await supabase
      .from('crm_leads')
      .insert([leadToRow(lead)])
      .select()
      .single()
    if (!error && data) { setLeads(prev => [rowToLead(data), ...prev]); notifySaved() }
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
    return error
  }, [])

  return { leads, loading, addLead, updateLead, deleteLead, bulkAddLeads, refetch: fetchLeads }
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

  const fetchList = useCallback(async () => {
    const { data, error } = await supabase
      .from('crm_freelancers')
      .select('*')
      .order('created_at', { ascending: true })
    if (!error) setList((data || []).map(rowToFL))
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchList()
    const sub = supabase
      .channel('crm_freelancers')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'crm_freelancers' }, fetchList)
      .subscribe()
    return () => supabase.removeChannel(sub)
  }, [fetchList])

  const addFL = useCallback(async (f) => {
    const { data, error } = await supabase
      .from('crm_freelancers')
      .insert([flToRow(f)])
      .select()
      .single()
    if (!error && data) { setList(prev => [...prev, rowToFL(data)]); notifySaved() }
    return error
  }, [])

  const updateFL = useCallback(async (id, patch) => {
    const { error } = await supabase
      .from('crm_freelancers')
      .update(flPatchToRow(patch))
      .eq('id', id)
    if (!error) { setList(prev => prev.map(f => f._id === id ? { ...f, ...patch } : f)); notifySaved() }
    return error
  }, [])

  const removeFL = useCallback(async (id) => {
    if (!window.confirm('Remove this freelancer?')) return
    const { error } = await supabase.from('crm_freelancers').delete().eq('id', id)
    if (!error) { setList(prev => prev.filter(f => f._id !== id)); notifySaved() }
    return error
  }, [])

  return { list, loading, addFL, updateFL, removeFL }
}

// ── Tools mappers ─────────────────────────────────────────────────────────────

function rowToTool(r) {
  return {
    _id:              r.id,
    _local:           false,
    name:             r.name,
    leadsGenerated:   r.leads_generated   ?? 0,
    emailsSent:       r.emails_sent       ?? 0,
    emailReplied:     r.email_replied     ?? 0,
    inviteSent:       r.invite_sent       ?? 0,
    inviteReplied:    r.invite_replied    ?? 0,
    meetingsBooked:   r.meetings_booked   ?? 0,
    proposalSent:     r.proposal_sent     ?? 0,
    revenueGenerated: r.revenue_generated ?? 0,
    monthlyCost:      r.monthly_cost      ?? 0,
  }
}

function toolToRow(t) {
  return {
    name:              t.name,
    leads_generated:   t.leadsGenerated   ?? 0,
    emails_sent:       t.emailsSent       ?? 0,
    email_replied:     t.emailReplied     ?? 0,
    invite_sent:       t.inviteSent       ?? 0,
    invite_replied:    t.inviteReplied    ?? 0,
    meetings_booked:   t.meetingsBooked   ?? 0,
    proposal_sent:     t.proposalSent     ?? 0,
    revenue_generated: t.revenueGenerated ?? 0,
    monthly_cost:      t.monthlyCost      ?? 0,
  }
}

function toolPatchToRow(patch) {
  const map = {
    name:             'name',
    leadsGenerated:   'leads_generated',
    emailsSent:       'emails_sent',
    emailReplied:     'email_replied',
    inviteSent:       'invite_sent',
    inviteReplied:    'invite_replied',
    meetingsBooked:   'meetings_booked',
    proposalSent:     'proposal_sent',
    revenueGenerated: 'revenue_generated',
    monthlyCost:      'monthly_cost',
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

  const fetchTools = useCallback(async () => {
    const { data, error } = await supabase
      .from('crm_tools')
      .select('*')
      .order('created_at', { ascending: true })
    if (!error) setTools((data || []).map(rowToTool))
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchTools()
    const sub = supabase
      .channel('crm_tools')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'crm_tools' }, fetchTools)
      .subscribe()
    return () => supabase.removeChannel(sub)
  }, [fetchTools])

  const addTool = useCallback(async (t) => {
    const { data, error } = await supabase
      .from('crm_tools')
      .insert([toolToRow(t)])
      .select()
      .single()
    if (!error && data) { setTools(prev => [...prev, rowToTool(data)]); notifySaved() }
    return error
  }, [])

  const updateTool = useCallback(async (id, patch) => {
    const { error } = await supabase
      .from('crm_tools')
      .update(toolPatchToRow(patch))
      .eq('id', id)
    if (!error) { setTools(prev => prev.map(t => t._id === id ? { ...t, ...patch } : t)); notifySaved() }
    return error
  }, [])

  const removeTool = useCallback(async (id) => {
    if (!window.confirm('Remove this tool?')) return
    const { error } = await supabase.from('crm_tools').delete().eq('id', id)
    if (!error) { setTools(prev => prev.filter(t => t._id !== id)); notifySaved() }
    return error
  }, [])

  return { tools, loading, addTool, updateTool, removeTool }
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
  const contactsRef = useRef([])

  const fetchContacts = useCallback(async () => {
    const { data, error } = await supabase
      .from('crm_contacts')
      .select('*')
      .order('created_at', { ascending: false })
    if (!error) {
      const mapped = (data || []).map(rowToContact)
      setContacts(mapped)
      contactsRef.current = mapped
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchContacts()
    const sub = supabase
      .channel('crm_contacts')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'crm_contacts' }, fetchContacts)
      .subscribe()
    return () => supabase.removeChannel(sub)
  }, [fetchContacts])

  // Keep ref in sync with state for use inside callbacks
  const syncRef = (updater) => {
    setContacts(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      contactsRef.current = next
      return next
    })
  }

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
      syncRef(prev => [rowToContact(data), ...prev])
      await supabase.from('crm_leads').insert([contactToLeadRow(c)])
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
    const { error } = await supabase.from('crm_contacts').update(patchRow).eq('id', id)
    if (!error) { syncRef(prev => prev.map(c => c.id === id ? { ...c, ...patch } : c)); notifySaved() }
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
      if (delErr) return delErr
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
    return error
  }, [])

  return { contacts, loading, add, update, remove, removeMany, importMany }
}

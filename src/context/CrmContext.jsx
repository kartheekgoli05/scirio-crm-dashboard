import React, { createContext, useContext, useMemo, useCallback } from 'react'
import {
  useSupabaseLeads,
  useSupabaseLeadOverrides,
  useSupabaseContacts,
  useSupabaseFreelancers,
  useSupabaseTools,
  useSupabaseSetting,
  useSupabaseKpiHistory,
  useSupabaseMeetingNotes,
  useSupabaseFreelancerRecordings,
  useLeadStatusUpdates,
  useImportBatches,
} from '../hooks/useCrmData'
import { DEFAULT_KPI_LIST } from '../lib/kpiDefaults'

const CrmContext = createContext(null)

// All Supabase hooks live here — mounted once, always subscribed.
// Every tab shares the same live state; no subscriptions are torn down on tab switch.
export function CrmProvider({ children }) {
  const { leads: dbLeads, addLead, updateLead, deleteLead, bulkAddLeads: bulkAddLeadsRaw, bulkDeleteLeads, refetch: refetchLeads, fetchError: leadsError } = useSupabaseLeads()
  const { getMerged: getOverrideMerged, update: updateOverride } = useSupabaseLeadOverrides()

  const {
    contacts,
    add: addContact,
    update: updateContact,
    remove: removeContact,
    removeMany: removeManyContacts,
    importMany: importManyContactsRaw,
    fetchError: contactsError,
  } = useSupabaseContacts()

  const { batches: importBatches, undoneIds: undoneBatchIds, recordBatch, markBatchUndone } = useImportBatches()

  // Wraps the raw importers so every CSV import is recorded as an undoable batch.
  const importManyContacts = useCallback(async (list, replace, filename) => {
    const { error, ids } = await importManyContactsRaw(list, replace)
    if (!error && ids?.length) await recordBatch('contacts', filename, ids)
    return error
  }, [importManyContactsRaw, recordBatch])

  const bulkAddLeads = useCallback(async (leadList, filename) => {
    const { error, ids } = await bulkAddLeadsRaw(leadList)
    if (!error && ids?.length) await recordBatch('leads', filename, ids)
    return error
  }, [bulkAddLeadsRaw, recordBatch])

  // Deletes every row created by a batch (contacts or leads), then marks it undone.
  // The batch record itself is never deleted — Import History stays permanent.
  const undoImportBatch = useCallback(async (batch) => {
    const err = batch.type === 'leads'
      ? await bulkDeleteLeads(batch.item_ids)
      : await removeManyContacts(batch.item_ids)
    if (!err) await markBatchUndone(batch.id)
    return err
  }, [bulkDeleteLeads, removeManyContacts, markBatchUndone])

  const { list: freelancerList, addFL, updateFL, removeFL, fetchError: freelancersError } = useSupabaseFreelancers()

  const { tools, addTool, updateTool, removeTool, fetchError: toolsError } = useSupabaseTools()

  const { value: kpiRows,        setValue: setKpiRows        } = useSupabaseSetting('kpi_rows',         DEFAULT_KPI_LIST)
  const { value: kpiTargets,     setValue: saveKpiTargets    } = useSupabaseSetting('kpi_targets',       {})
  const { value: kpiTargetsDate, setValue: saveKpiTargetsDate} = useSupabaseSetting('kpi_targets_date',  null)
  const { value: weeklyPulse,    setValue: saveWeeklyPulse   } = useSupabaseSetting('weekly_pulse',      {})
  const { value: pulseLoggedAt,  setValue: savePulseLoggedAt } = useSupabaseSetting('pulse_logged_at',   null)

  const { history: kpiSnapshots, snapshotWeek } = useSupabaseKpiHistory()

  const { value: toolCustomMetrics, setValue: setToolCustomMetrics } = useSupabaseSetting('tool_custom_metrics', [])
  const { value: toolCustomValues,  setValue: setToolCustomValues  } = useSupabaseSetting('tool_custom_values',  {})

  const { meetings, addMeeting, updateMeeting, removeMeeting, fetchError: meetingsError } = useSupabaseMeetingNotes()

  const { records: freelancerRecordings, addRecording: addFreelancerRecording, updateRecording: updateFreelancerRecording, removeRecording: removeFreelancerRecording, fetchError: recordingsError } = useSupabaseFreelancerRecordings()

  const { statusUpdates, upsertStatusUpdate, statusUpdatesError } = useLeadStatusUpdates()

  // Aggregated, labeled fetch failures — lets the UI show "couldn't load X" distinctly from
  // "X is genuinely empty," since every hook above otherwise fails silently into an empty list.
  const dataErrors = useMemo(() => {
    const entries = [
      ['Leads', leadsError], ['Contacts', contactsError], ['Freelancers', freelancersError],
      ['Tools', toolsError], ['Meeting Records', meetingsError], ['Freelancer Recordings', recordingsError],
      ['Lead Status Updates', statusUpdatesError],
    ]
    return entries.filter(([, err]) => err).map(([label, message]) => ({ label, message }))
  }, [leadsError, contactsError, freelancersError, toolsError, meetingsError, recordingsError, statusUpdatesError])

  // ── Central contact maps — built once, used by every component ─────────────
  // contactLookup: key → { email, phone }   (for reading resolved values)
  // contactByKey:  key → full contact object (for writing back via updateContact)
  const { contactLookup, contactByKey } = useMemo(() => {
    const lookup = new Map()
    const byKey  = new Map()
    contacts.forEach(c => {
      const name = (c.fullName || '').trim().toLowerCase()
      const co   = (c.company  || '').trim().toLowerCase()
      const val  = { email: c.email || '', phone: c.phone1 || c.phone2 || c.phone3 || '' }
      if (name) { lookup.set(name, val); byKey.set(name, c) }
      if (co && name) { lookup.set(`${co}||${name}`, val); byKey.set(`${co}||${name}`, c) }
    })
    return { contactLookup: lookup, contactByKey: byKey }
  }, [contacts])

  // Strips the "(Role Title)" suffix contactToLeadRow appends to contact names.
  const _resolveKeys = (lead) => {
    const raw  = (lead.contact || '').trim().toLowerCase()
    const name = raw.replace(/\s*\([^)]*\)\s*$/, '').trim()
    const co   = (lead.company || '').trim().toLowerCase()
    return { raw, name, co }
  }

  // Returns resolved { email, phone } for a lead — lead's own data first, then contact fallback.
  const getContactInfo = useCallback((lead) => {
    const { raw, name, co } = _resolveKeys(lead)
    const fromContact = contactLookup.get(`${co}||${name}`)
      || contactLookup.get(name)
      || contactLookup.get(`${co}||${raw}`)
      || contactLookup.get(raw)
      || {}
    return {
      email: lead.email || fromContact.email || '',
      phone: lead.phone || fromContact.phone || '',
    }
  }, [contactLookup])

  // Syncs lead fields back to the matched contact — ONLY when the contact field is empty.
  // Never overwrites existing contact data. Covers all fields a lead drawer can save.
  const syncLeadToContact = useCallback((lead, patch) => {
    const { raw, name, co } = _resolveKeys(lead)
    const contact = contactByKey.get(`${co}||${name}`)
      || contactByKey.get(name)
      || contactByKey.get(`${co}||${raw}`)
      || contactByKey.get(raw)
    if (!contact) return
    const contactPatch = {}
    // Only fill fields that are currently blank on the contact
    if (patch.email && !contact.email)  contactPatch.email  = patch.email
    if (patch.phone && !contact.phone1 && !contact.phone2 && !contact.phone3) contactPatch.phone1 = patch.phone
    if (patch.contactFirstName && !contact.firstName) contactPatch.firstName = patch.contactFirstName
    if (patch.contactLastName  && !contact.lastName)  contactPatch.lastName  = patch.contactLastName
    if (Object.keys(contactPatch).length) updateContact(contact.id, contactPatch)
  }, [contactByKey, updateContact])

  // Always overwrites the matched contact — use for edits and removals so changes
  // propagate across all tabs regardless of whether the field was previously set.
  const forceUpdateContactInfo = useCallback((lead, patch) => {
    const { raw, name, co } = _resolveKeys(lead)
    const contact = contactByKey.get(`${co}||${name}`)
      || contactByKey.get(name)
      || contactByKey.get(`${co}||${raw}`)
      || contactByKey.get(raw)
    if (!contact) return
    const contactPatch = {}
    if ('email' in patch)             contactPatch.email     = patch.email             ?? ''
    if ('phone' in patch)             contactPatch.phone1    = patch.phone             ?? ''
    if ('contactFirstName' in patch)  contactPatch.firstName = patch.contactFirstName  ?? ''
    if ('contactLastName'  in patch)  contactPatch.lastName  = patch.contactLastName   ?? ''
    if (Object.keys(contactPatch).length) updateContact(contact.id, contactPatch)
  }, [contactByKey, updateContact])

  const value = {
    // Leads
    dbLeads, addLead, updateLead, deleteLead, bulkAddLeads, refetchLeads,
    getOverrideMerged, updateOverride,
    // Contacts
    contacts, addContact, updateContact, removeContact, removeManyContacts, importManyContacts,
    // Import batches (undo a whole CSV import at once) — history is permanent, never cleared
    importBatches, undoneBatchIds, undoImportBatch,
    // Freelancers
    freelancerList, addFL, updateFL, removeFL,
    // Tools
    tools, addTool, updateTool, removeTool,
    // Settings
    kpiRows, setKpiRows,
    kpiTargets, saveKpiTargets,
    kpiTargetsDate, saveKpiTargetsDate,
    weeklyPulse, saveWeeklyPulse,
    pulseLoggedAt, savePulseLoggedAt,
    // KPI snapshots
    kpiSnapshots, snapshotWeek,
    // Tool custom metrics
    toolCustomMetrics, setToolCustomMetrics,
    toolCustomValues,  setToolCustomValues,
    // Meeting notes
    meetings, addMeeting, updateMeeting, removeMeeting,
    // Freelancer meeting recordings directory
    freelancerRecordings, addFreelancerRecording, updateFreelancerRecording, removeFreelancerRecording,
    // Lead status updates (pivot grid)
    statusUpdates, upsertStatusUpdate,
    // Aggregated data-load failures, for a visible "couldn't load X" banner
    dataErrors,
    // Contact resolution — available to every component
    getContactInfo,           // read: resolved { email, phone } for a lead
    syncLeadToContact,        // write: fill blank contact fields from lead (additive only)
    forceUpdateContactInfo,   // write: always overwrite contact fields (edits + removals)
  }

  return <CrmContext.Provider value={value}>{children}</CrmContext.Provider>
}

export const useCrmContext = () => {
  const ctx = useContext(CrmContext)
  if (!ctx) throw new Error('useCrmContext must be used inside <CrmProvider>')
  return ctx
}

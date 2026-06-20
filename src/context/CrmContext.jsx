import React, { createContext, useContext } from 'react'
import {
  useSupabaseLeads,
  useSupabaseLeadOverrides,
  useSupabaseContacts,
  useSupabaseFreelancers,
  useSupabaseTools,
  useSupabaseSetting,
  useSupabaseKpiHistory,
} from '../hooks/useCrmData'
import { DEFAULT_KPI_LIST } from '../lib/kpiDefaults'

const CrmContext = createContext(null)

// All Supabase hooks live here — mounted once, always subscribed.
// Every tab shares the same live state; no subscriptions are torn down on tab switch.
export function CrmProvider({ children }) {
  const { leads: dbLeads, addLead, updateLead, deleteLead, bulkAddLeads, refetch: refetchLeads } = useSupabaseLeads()
  const { getMerged: getOverrideMerged, update: updateOverride } = useSupabaseLeadOverrides()

  const {
    contacts,
    add: addContact,
    update: updateContact,
    remove: removeContact,
    removeMany: removeManyContacts,
    importMany: importManyContacts,
  } = useSupabaseContacts()

  const { list: freelancerList, addFL, updateFL, removeFL } = useSupabaseFreelancers()

  const { tools, addTool, updateTool, removeTool } = useSupabaseTools()

  const { value: kpiRows,        setValue: setKpiRows        } = useSupabaseSetting('kpi_rows',         DEFAULT_KPI_LIST)
  const { value: kpiTargets,     setValue: saveKpiTargets    } = useSupabaseSetting('kpi_targets',       {})
  const { value: kpiTargetsDate, setValue: saveKpiTargetsDate} = useSupabaseSetting('kpi_targets_date',  null)
  const { value: weeklyPulse,    setValue: saveWeeklyPulse   } = useSupabaseSetting('weekly_pulse',      {})
  const { value: pulseLoggedAt,  setValue: savePulseLoggedAt } = useSupabaseSetting('pulse_logged_at',   null)

  const { history: kpiSnapshots, snapshotWeek } = useSupabaseKpiHistory()

  const { value: toolCustomMetrics, setValue: setToolCustomMetrics } = useSupabaseSetting('tool_custom_metrics', [])
  const { value: toolCustomValues,  setValue: setToolCustomValues  } = useSupabaseSetting('tool_custom_values',  {})

  const value = {
    // Leads
    dbLeads, addLead, updateLead, deleteLead, bulkAddLeads, refetchLeads,
    getOverrideMerged, updateOverride,
    // Contacts
    contacts, addContact, updateContact, removeContact, removeManyContacts, importManyContacts,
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
  }

  return <CrmContext.Provider value={value}>{children}</CrmContext.Provider>
}

export const useCrmContext = () => {
  const ctx = useContext(CrmContext)
  if (!ctx) throw new Error('useCrmContext must be used inside <CrmProvider>')
  return ctx
}

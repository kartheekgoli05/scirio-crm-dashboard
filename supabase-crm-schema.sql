-- SciRio CRM Dashboard — Personal Supabase Setup
-- Run in: Supabase Dashboard → SQL Editor → New query → Run
-- Safe to re-run (uses IF NOT EXISTS / OR REPLACE)

create extension if not exists "uuid-ossp";

-- ── Leads ──────────────────────────────────────────────────────────────────────
create table if not exists crm_leads (
  id                uuid        default uuid_generate_v4() primary key,
  date_added        date        default current_date,
  company           text        not null,
  contact_first_name text,
  contact_last_name  text,
  contact           text,
  industry          text,
  size              text,
  source            text,
  stage             text,
  pipeline_value    numeric     default 0,
  deal_status       text        default 'Active',
  assigned_to       text,
  notes             text,
  follow_up_date    date,
  email_sent        boolean     default false,
  linkedin_invite   boolean     default false,
  email_replied     boolean     default false,
  linkedin_accepted boolean     default false,
  discovery_call    boolean     default false,
  qualified_opp     boolean     default false,
  proposal_sent     boolean     default false,
  created_at        timestamptz default now()
);

-- ── Freelancers ────────────────────────────────────────────────────────────────
create table if not exists crm_freelancers (
  id                      uuid    default uuid_generate_v4() primary key,
  name                    text    not null,
  new_leads_actual        integer default 0,
  new_leads_target        integer default 0,
  email_sent_actual       integer default 0,
  email_sent_target       integer default 0,
  linkedin_invite_actual  integer default 0,
  linkedin_invite_target  integer default 0,
  event_leads_actual      integer default 0,
  event_leads_target      integer default 0,
  followups_done_actual   integer default 0,
  followups_done_target   integer default 0,
  meeting_setup_actual    integer default 0,
  meeting_setup_target    integer default 0,
  created_at              timestamptz default now()
);

-- ── Tools / ROI ────────────────────────────────────────────────────────────────
create table if not exists crm_tools (
  id                uuid    default uuid_generate_v4() primary key,
  name              text    not null,
  leads_generated   integer default 0,
  emails_sent       integer default 0,
  email_replied     integer default 0,
  invite_sent       integer default 0,
  invite_replied    integer default 0,
  meetings_booked   integer default 0,
  proposal_sent     integer default 0,
  revenue_generated numeric default 0,
  monthly_cost      numeric default 0,
  created_at        timestamptz default now()
);

-- ── Contacts ───────────────────────────────────────────────────────────────────
create table if not exists crm_contacts (
  id         uuid        default uuid_generate_v4() primary key,
  full_name  text        not null,
  first_name text,
  last_name  text,
  role       text,
  company    text,
  phone1     text,
  phone2     text,
  phone3     text,
  email      text,
  email2     text,
  linkedin   text,
  website    text,
  industry   text,
  country    text,
  state      text,
  notes      text,
  updates    jsonb       default '[]'::jsonb,
  date_added text,
  created_at timestamptz default now()
);

-- ── Lead Overrides (edits layered on top of Google Sheet data) ─────────────────
create table if not exists crm_lead_overrides (
  lead_key          text        primary key,
  stage             text,
  follow_up_date    date,
  notes             text,
  assigned_to       text,
  deal_status       text,
  pipeline_value    numeric,
  email_sent        boolean,
  linkedin_invite   boolean,
  email_replied     boolean,
  linkedin_accepted boolean,
  discovery_call    boolean,
  qualified_opp     boolean,
  proposal_sent     boolean,
  updated_at        timestamptz default now()
);

-- ── KPI History (weekly snapshots) ────────────────────────────────────────────
create table if not exists crm_kpi_history (
  id         uuid        default uuid_generate_v4() primary key,
  week_key   text        unique not null,
  data       jsonb       default '{}'::jsonb,
  updated_at timestamptz default now()
);

-- ── Settings (shared key-value store) ─────────────────────────────────────────
create table if not exists crm_settings (
  key        text        primary key,
  value      jsonb,
  updated_at timestamptz default now()
);

-- ── RLS: allow full anon access (internal tool, no auth required) ──────────────
alter table crm_leads          enable row level security;
alter table crm_freelancers    enable row level security;
alter table crm_tools          enable row level security;
alter table crm_contacts       enable row level security;
alter table crm_lead_overrides enable row level security;
alter table crm_kpi_history    enable row level security;
alter table crm_settings       enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'crm_leads'          and policyname = 'crm_leads_anon_all')          then create policy "crm_leads_anon_all"          on crm_leads          for all to anon using (true) with check (true); end if;
  if not exists (select 1 from pg_policies where tablename = 'crm_freelancers'    and policyname = 'crm_freelancers_anon_all')    then create policy "crm_freelancers_anon_all"    on crm_freelancers    for all to anon using (true) with check (true); end if;
  if not exists (select 1 from pg_policies where tablename = 'crm_tools'          and policyname = 'crm_tools_anon_all')          then create policy "crm_tools_anon_all"          on crm_tools          for all to anon using (true) with check (true); end if;
  if not exists (select 1 from pg_policies where tablename = 'crm_contacts'       and policyname = 'crm_contacts_anon_all')       then create policy "crm_contacts_anon_all"       on crm_contacts       for all to anon using (true) with check (true); end if;
  if not exists (select 1 from pg_policies where tablename = 'crm_lead_overrides' and policyname = 'crm_lead_overrides_anon_all') then create policy "crm_lead_overrides_anon_all" on crm_lead_overrides for all to anon using (true) with check (true); end if;
  if not exists (select 1 from pg_policies where tablename = 'crm_kpi_history'    and policyname = 'crm_kpi_history_anon_all')    then create policy "crm_kpi_history_anon_all"    on crm_kpi_history    for all to anon using (true) with check (true); end if;
  if not exists (select 1 from pg_policies where tablename = 'crm_settings'       and policyname = 'crm_settings_anon_all')       then create policy "crm_settings_anon_all"       on crm_settings       for all to anon using (true) with check (true); end if;
end $$;

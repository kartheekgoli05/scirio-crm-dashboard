-- Sales Analytics and CRM Dashboard — Personal Supabase Setup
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
  id                          uuid    default uuid_generate_v4() primary key,
  name                        text    not null,
  leads_generated             integer default 0,
  emails_sent                 integer default 0,
  email_replied               integer default 0,
  invite_sent                 integer default 0,
  invite_replied              integer default 0,
  meetings_booked             integer default 0,
  proposal_sent               integer default 0,
  revenue_generated           numeric default 0,
  monthly_cost                numeric default 0,
  counts_toward_total_leads   boolean default true,
  created_at                  timestamptz default now()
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

-- ── Meeting Records ───────────────────────────────────────────────────────────
create table if not exists crm_meeting_notes (
  id            uuid        default uuid_generate_v4() primary key,
  company       text        not null,
  contact       text,
  meeting_links jsonb       default '[]'::jsonb,
  notes         text        default '',
  created_at    timestamptz default now(),
  updated_at    timestamptz default now()
);

-- ── Freelancer Meeting Recordings ─────────────────────────────────────────────
create table if not exists crm_freelancer_recordings (
  id                uuid        default uuid_generate_v4() primary key,
  freelancer_name   text        not null,
  recording_links   jsonb       default '[]'::jsonb,
  notes             text        default '',
  created_at        timestamptz default now(),
  updated_at        timestamptz default now()
);

-- ── Lead Status Updates (dated follow-up notes, pivot grid) ───────────────────
-- lead_id references a real crm_leads row when available (DB-sourced leads) so two leads that
-- happen to share the same company+contact text (duplicate rows) never collide on the same
-- entry. Sheet-sourced leads have no database id, so they still key off lead_key alone.
create table if not exists lead_status_updates (
  id             uuid        default uuid_generate_v4() primary key,
  lead_key       text        not null,
  lead_id        uuid        references crm_leads(id) on delete set null,
  followup_date  date        not null,
  update_text    text        not null default '',
  created_at     timestamptz default now(),
  updated_at     timestamptz default now()
);
create unique index if not exists lead_status_updates_lead_id_followup_date_key
  on lead_status_updates (lead_id, followup_date) where lead_id is not null;
create unique index if not exists lead_status_updates_lead_key_followup_date_null_key
  on lead_status_updates (lead_key, followup_date) where lead_id is null;

-- ── Import Batches (lets a whole CSV import be undone in one click) ───────────
create table if not exists crm_import_batches (
  id         uuid        default uuid_generate_v4() primary key,
  type       text        not null,
  filename   text,
  item_ids   uuid[]      not null default '{}',
  item_count integer     not null default 0,
  created_at timestamptz default now()
);

-- ── Batch Undos (marks a batch as undone — history stays permanent, nothing is deleted) ─
create table if not exists crm_batch_undos (
  batch_id  uuid        primary key references crm_import_batches(id) on delete cascade,
  undone_at timestamptz default now()
);

-- ── RLS: allow full anon access (internal tool, no auth required) ──────────────
alter table crm_leads                  enable row level security;
alter table crm_freelancers            enable row level security;
alter table crm_tools                  enable row level security;
alter table crm_contacts               enable row level security;
alter table crm_lead_overrides         enable row level security;
alter table crm_kpi_history            enable row level security;
alter table crm_settings               enable row level security;
alter table crm_freelancer_recordings  enable row level security;
alter table lead_status_updates        enable row level security;
alter table crm_import_batches         enable row level security;
alter table crm_batch_undos            enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'crm_leads'          and policyname = 'crm_leads_anon_all')          then create policy "crm_leads_anon_all"          on crm_leads          for all to anon using (true) with check (true); end if;
  if not exists (select 1 from pg_policies where tablename = 'crm_freelancers'    and policyname = 'crm_freelancers_anon_all')    then create policy "crm_freelancers_anon_all"    on crm_freelancers    for all to anon using (true) with check (true); end if;
  if not exists (select 1 from pg_policies where tablename = 'crm_tools'          and policyname = 'crm_tools_anon_all')          then create policy "crm_tools_anon_all"          on crm_tools          for all to anon using (true) with check (true); end if;
  if not exists (select 1 from pg_policies where tablename = 'crm_contacts'       and policyname = 'crm_contacts_anon_all')       then create policy "crm_contacts_anon_all"       on crm_contacts       for all to anon using (true) with check (true); end if;
  if not exists (select 1 from pg_policies where tablename = 'crm_lead_overrides' and policyname = 'crm_lead_overrides_anon_all') then create policy "crm_lead_overrides_anon_all" on crm_lead_overrides for all to anon using (true) with check (true); end if;
  if not exists (select 1 from pg_policies where tablename = 'crm_kpi_history'    and policyname = 'crm_kpi_history_anon_all')    then create policy "crm_kpi_history_anon_all"    on crm_kpi_history    for all to anon using (true) with check (true); end if;
  if not exists (select 1 from pg_policies where tablename = 'crm_settings'       and policyname = 'crm_settings_anon_all')       then create policy "crm_settings_anon_all"       on crm_settings       for all to anon using (true) with check (true); end if;
  if not exists (select 1 from pg_policies where tablename = 'crm_meeting_notes'  and policyname = 'crm_meeting_notes_anon_all')  then create policy "crm_meeting_notes_anon_all"  on crm_meeting_notes  for all to anon using (true) with check (true); end if;
  if not exists (select 1 from pg_policies where tablename = 'crm_freelancer_recordings' and policyname = 'crm_freelancer_recordings_anon_all') then create policy "crm_freelancer_recordings_anon_all" on crm_freelancer_recordings for all to anon using (true) with check (true); end if;
  if not exists (select 1 from pg_policies where tablename = 'lead_status_updates' and policyname = 'lead_status_updates_anon_all') then create policy "lead_status_updates_anon_all" on lead_status_updates for all to anon using (true) with check (true); end if;
  if not exists (select 1 from pg_policies where tablename = 'crm_import_batches' and policyname = 'crm_import_batches_anon_all') then create policy "crm_import_batches_anon_all" on crm_import_batches for all to anon using (true) with check (true); end if;
  if not exists (select 1 from pg_policies where tablename = 'crm_batch_undos'    and policyname = 'crm_batch_undos_anon_all')    then create policy "crm_batch_undos_anon_all"    on crm_batch_undos    for all to anon using (true) with check (true); end if;
end $$;

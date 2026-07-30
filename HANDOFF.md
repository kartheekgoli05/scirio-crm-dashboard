# scirio-dashboard — Handoff Documentation

Written so someone with zero prior context can pick this up. Last updated 2026-07-30.

---

## 1. What this is

An internal CRM / sales tool for the SciRio team — not a customer-facing product. Tracks leads, contacts, freelancer performance, tool ROI, and weekly KPIs. No login required to use it (see section 6) — it's treated as an internal-only tool behind no auth layer of its own.

**This is a completely separate application from `scirio-app`** (the AI content platform being sold as SaaS). They share nothing except being owned by the same company. Until 2026-07-30 they briefly shared a database — see section 8 for why that changed.

---

## 2. Accounts you need access to

| Service | Account | What it's for |
|---|---|---|
| **Vercel** | Team `sci-rio` (same team as scirio-app, org id `team_0Mm6WNk9r2yW0e1DbJf8Wx36`) | Hosting + deploys |
| **GitHub** | `scirioin-debug/SciRio-Crmsalesanalyticsdashboard` | Source code |
| **Supabase** | Org "SciRio's Org" (`nhyxsmnuztlirimbqsoh`), project `dqgivlqccpfyinccarif` | Database (its own, separate from scirio-app's) |

**History note:** this repo's code lived under a personal GitHub account (`kartheekgoli05/scirio-crm-dashboard`) until 2026-07-30, when it was moved to the company account above. The personal repo still exists but is no longer the source of truth — Vercel is now connected to the company repo.

---

## 3. Folder structure

```
scirio-dashboard/
├── src/
│   ├── App.jsx                 Main app shell, tab routing, top-level state
│   ├── components/             One component per tab/feature (LeadTable, Contacts,
│   │                             KpiTable, ToolsROI, MeetingNotes, TeamPerformance, etc.)
│   ├── context/CrmContext.jsx  The primary Supabase data layer — this is what actually
│   │                             powers the app day to day
│   ├── hooks/
│   │   ├── useCrmData.js        Supabase-backed data (the real, active data source)
│   │   ├── useKpiData.js        KPI-specific logic
│   │   └── useSheetData.js      OPTIONAL legacy Google Sheets integration — see section 7
│   └── lib/supabase.js         Supabase client setup (reads VITE_ env vars)
├── supabase-crm-schema.sql     Original setup script — useful reference, but SLIGHTLY
│                                 OUT OF DATE vs. the live schema (see note below)
├── run-schema*.mjs             ⚠️ Contain a hardcoded Supabase admin token in plaintext.
│                                 Gitignored, never committed. Treat as secrets. Consider
│                                 rotating that token and deleting these files.
└── dist/                       Build output (gitignored)
```

**On `supabase-crm-schema.sql`:** it's the original schema-creation script and a good starting reference, but the live database has drifted from it over time via ad-hoc changes (e.g. `email`/`phone` columns were added to `crm_leads` and `crm_lead_overrides` later; `crm_kpi_history` lost an `id` column at some point). When in doubt, treat the **live database** as ground truth, not this file — query `information_schema.columns` directly rather than trusting the file.

---

## 4. Running it locally

```
npm install
npm run dev
```

Standard Vite dev server. Needs a `.env` file (see `.env.example`):
```
VITE_SUPABASE_URL=https://dqgivlqccpfyinccarif.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable key from Supabase project settings → API>
```

That's it — no service role key needed. The whole app runs on the public anon key (see section 6 for why that's intentional, not an oversight).

## Deploying

Two ways, both work:
- `npx vercel --prod --yes` — direct CLI deploy
- `git push company main` — Vercel is connected to the GitHub repo (as of 2026-07-30) and should auto-deploy on push, same as most modern setups

**Important:** update environment variables in **both places** if they ever need to change — locally in `.env`, and separately in Vercel's own project settings (`npx vercel env ls production` to check, `vercel env add`/`rm` to change). Vercel's cloud build does not read the local `.env` file — it uses its own stored copies. Missing this step was almost a mistake during the 2026-07-30 database migration.

---

## 5. Database

12 tables, all prefixed `crm_` except `lead_status_updates`:
`crm_leads`, `crm_contacts`, `crm_freelancers`, `crm_tools`, `crm_meeting_notes`, `crm_freelancer_recordings`, `crm_kpi_history`, `crm_settings`, `crm_lead_overrides`, `crm_import_batches`, `crm_batch_undos`, `lead_status_updates`.

Two foreign keys: `crm_batch_undos → crm_import_batches` (cascade delete), `lead_status_updates → crm_leads` (set null on delete). RLS is enabled on every table with a permissive `FOR ALL TO anon, authenticated USING (true)` policy — intentional, see section 6.

**No migration script exists for this database** (unlike scirio-app's `migrate.js`) — schema changes historically happened via one-off `run-schema*.mjs` scripts run manually. If this is a recurring need, consider building a proper idempotent migration script like scirio-app has.

---

## 6. Why there's no login

This tool was built for internal team use only, with no auth layer — every table's RLS policy explicitly grants access to the `anon` role (unauthenticated requests), not just `authenticated`. This was confirmed directly during the 2026-07-30 migration: querying with the public anon key, with no login at all, successfully returns full data. **This is intentional, not a bug** — don't "fix" it by restricting to `authenticated` only, or the app will break (there's no sign-in flow to become authenticated in the first place).

If this tool is ever exposed beyond the internal team, this is the first thing that needs to change.

---

## 7. The Google Sheets integration (legacy, optional)

`src/hooks/useSheetData.js` can pull KPIs/leads/freelancers/tools from a Google Sheet instead of (or alongside) Supabase, if a Sheet ID is configured via Settings. This is stored in the browser's `localStorage`, per-browser, not in the database — it's an older/alternate data source from before the tool fully moved to Supabase. Check whether it's actually in use (Settings panel → is a Sheet ID configured?) before assuming Supabase is the only data source in play for a given user's browser.

---

## 8. Recent history — the database migration (2026-07-30)

Until 2026-07-30, this app shared a Supabase database with `scirio-app`. During development work on scirio-app's own multi-tenancy feature, a migration script briefly stripped this app's database permissions (RLS policies), causing a temporary access outage. **No data was ever lost** — verified directly via row counts before any fix — but it exposed a real structural risk: two unrelated apps sharing infrastructure means one can accidentally affect the other.

Response: this app was migrated to its own independent Supabase project (`dqgivlqccpfyinccarif`), with:
- Full schema recreated (all 12 tables, both foreign keys, all indexes, matching RLS policies)
- Every row of data migrated and verified — row counts matched exactly, content spot-checked (KPI history, settings, lead notes with embedded links) byte-for-byte against the original
- Cross-checked against `supabase-crm-schema.sql` (the original setup script) as an independent verification
- App's environment variables (both local `.env` and Vercel's production config) repointed to the new project
- Verified via the actual live deployed JavaScript bundle that it only references the new database, not the old one

The old database's copy of this data was **not deleted** — kept temporarily as a fallback, to be removed once confidence in the new setup is fully established. If anyone needs to check on that, ask whoever ran this migration or check `scirio-app`'s Supabase project (`imspgqgnoiretkcehpov`) for now-unused `crm_*` tables still sitting there.

Same day, this repo's GitHub home was also moved from a personal account to the company's GitHub org (see section 2).

---

## 9. If something looks wrong — how to check without guessing

- Query the live database directly (Supabase dashboard → SQL Editor, or the project's Table Editor) rather than assuming
- Compare row counts against what's expected before concluding data is missing
- Check both `.env` (local) and Vercel's project environment variables when debugging a "works locally, broken in production" issue — they're separate and can drift

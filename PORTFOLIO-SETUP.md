# Portfolio Deployment Setup

This folder is a **portfolio copy** of the SciRio CRM dashboard. It is deliberately
isolated from all SciRio company infrastructure.

## Why this folder is safe

It was cloned fresh from `github.com/kartheekgoli05/scirio-crm-dashboard`, which
means it contains **no** company credentials or links:

| Item | Status here |
|---|---|
| `.env` (company Supabase URL + key) | **absent** — gitignored, never left the original folder |
| `.vercel/` (link to the SciRio Vercel team) | **absent** — gitignored, never committed |
| Company data rows | **absent** — the repo only ever held code |
| `run-schema*.mjs` (Supabase admin tokens) | **absent** — gitignored |

Because there is no `.env` and no `.vercel/`, this folder **cannot** reach the
company database or deploy to the company Vercel project, even by accident.
The original working folder at `C:\Users\kartheek\scirio-dashboard` still can —
keep company work there and portfolio work here.

## Setup steps

### 1. Create your own Supabase project

Use a **new or personal** Supabase project. Never point this at the SciRio project.

In the Supabase dashboard → SQL Editor:

1. Run `supabase-crm-schema.sql` — creates the tables. Safe to re-run.
2. Arm the demo marker, **once**, in this new project only:

   ```sql
   insert into crm_settings (key, value) values ('demo_database', 'true'::jsonb);
   ```

3. Run `seed-demo-data.sql` — loads the fictional demo content.

Step 2 is a safety interlock. `seed-demo-data.sql` begins with `DELETE`
statements, and it refuses to run unless it finds that marker — so if it is ever
pointed at a database that isn't a marked demo project, it raises an error,
rolls back, and changes nothing.

### 2. Point the app at your project

```
cp .env.example .env
```

Fill in from Supabase → Project Settings → API:

```
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your anon / publishable key>
```

### 3. Run locally

```
node "C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js" install
node node_modules/vite/bin/vite.js
```

Opens on http://localhost:5173. (`npm run dev` is the normal command, but
PowerShell's execution policy blocks the `npm` shim on this machine — calling
Vite's entry script through `node` avoids that.)

### 4. Deploy to your own Vercel

```
vercel link      # choose YOUR personal scope, create a new project
vercel --prod
```

Then in **your** Vercel project → Settings → Environment Variables, add the same
two values as step 2.

> **Important:** `VITE_`-prefixed variables are compiled into the client bundle
> and are publicly readable on the deployed site. That is fine for a demo
> project containing invented data. It is exactly why the company Supabase
> credentials must never be entered here — doing so would publish their live CRM
> to anyone who opened the URL.

## What the demo data contains

All invented. No real companies, people, emails, or figures.

- **36 leads** across stages New → Contacted → Discovery → Qualified → Proposal, with Won/Lost outcomes
- **18 contacts** with matching companies, roles, and `.test` email addresses
- **5 freelancers** with actual-vs-target performance numbers
- **6 tools** with ROI figures (leads, replies, meetings, revenue, monthly cost)
- **14 weeks** of KPI history, so trend charts and the weekly/monthly toggle have real shape
- **5 meeting notes** and **3 freelancer recordings**
- **8 dated lead status updates** for the follow-up pivot grid

Dates are relative to `current_date`, so the dashboard looks freshly active
whenever you seed it — "this week" KPIs populate and follow-ups fall in future.

## Before making the repo public

The code is your work, but a few files describe SciRio's internal CRM structure.
No customer records, but consider whether you want these visible:

- `HANDOFF.md` — internal architecture and workflow notes
- `supabase-crm-schema.sql` — table and field names for their CRM
- `SciRio_GoogleSheet_Setup_Guide.*` — their sheet structure

Options: keep the repo private and share the link directly with recruiters, or
remove those files and present the project under generic naming.

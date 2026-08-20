# Sales Analytics & CRM Dashboard — Setup

A sales pipeline and KPI dashboard: lead tracking through eight pipeline stages,
weekly/monthly KPI targets vs actuals, team performance, tools ROI, and reporting.

**Live demo:** https://scirio-crm-dashboard.vercel.app

React + Vite + Tailwind, with Supabase for data and realtime sync.

## Running it locally

### 1. Create a Supabase project

In the Supabase dashboard → SQL Editor:

1. Run `supabase-crm-schema.sql` — creates the tables. Safe to re-run.
2. Mark the database as a demo database, **once**, in this project only:

   ```sql
   insert into crm_settings (key, value) values ('demo_database', 'true'::jsonb);
   ```

3. Run `seed-demo-data.sql` — loads the fictional demo content.

Step 2 is a safety interlock. `seed-demo-data.sql` starts with `DELETE`
statements, and refuses to run unless it finds that marker — so pointing it at a
database that isn't a marked demo project raises an error, rolls back, and
changes nothing.

### 2. Point the app at your project

```
cp .env.example .env
```

Fill in from Supabase → Project Settings → API:

```
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your anon / publishable key>
```

### 3. Run

```
npm install
npm run dev
```

Opens on http://localhost:5173.

> On Windows, PowerShell's execution policy can block the `npm` shim. If
> `npm run dev` fails, call the entry scripts through node directly:
> `node "C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js" install`
> then `node node_modules/vite/bin/vite.js`.

### 4. Deploy

```
vercel link
vercel --prod
```

Add the same two environment variables in your Vercel project under
Settings → Environment Variables.

> `VITE_`-prefixed variables are compiled into the client bundle and are
> publicly readable on the deployed site. That is fine for a demo project
> holding invented data — but it means real credentials must never go here.

## Demo data

All invented — no real companies, people, emails, or figures.

- **36 leads** across New → Contacted → Discovery → Qualified → Proposal, with Won/Lost outcomes
- **18 contacts** with matching companies, roles, and `.test` email addresses
- **5 team members** with actual-vs-target performance
- **6 tools** with ROI figures — leads, replies, meetings, revenue, monthly cost
- **14 weeks** of KPI history, so trends and the weekly/monthly toggle have real shape
- **5 meeting notes**, **3 recordings**, **8 dated lead status updates**

Dates are relative to `current_date`, so the dashboard looks freshly active
whenever you seed it — "this week" KPIs populate and follow-ups fall in future.

## Notes

Some tables (`crm_meeting_notes`, `crm_freelancer_recordings`,
`lead_status_updates`, `crm_import_batches`, `crm_batch_undos`) are only created
by `supabase-crm-schema.sql`. If you seed against a database with an older
partial schema, those sections will be empty until you run the full schema file.

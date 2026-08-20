-- ═══════════════════════════════════════════════════════════════════════════════
-- Sales Analytics & CRM Dashboard — DEMO SEED DATA (portfolio use)
--
-- Every company, person, email and number below is invented. Nothing here comes
-- from any real customer record.
--
-- Run AFTER supabase-crm-schema.sql, in: Supabase Dashboard → SQL Editor → Run
--
-- Dates are all relative to current_date, so the dashboard looks freshly active
-- whenever you run this — "this week" KPIs populate, follow-ups land in future.
--
-- Re-runnable: the DELETEs at the top clear prior demo rows first. That is safe
-- here ONLY because this is a throwaway demo project. Never run this file
-- against a database holding real data.
-- ═══════════════════════════════════════════════════════════════════════════════

begin;

-- ═══════════════════════════════════════════════════════════════════════════════
-- SAFETY INTERLOCK — do not remove.
--
-- This file DELETES rows. To make it impossible to run against a production
-- database by accident, it refuses to proceed unless the database has been
-- explicitly marked as a demo database.
--
-- To arm a NEW demo project (run this ONCE, by hand, in that project only):
--
--     insert into crm_settings (key, value) values ('demo_database', 'true'::jsonb);
--
-- Never run that line against a database holding real data. If this script is
-- pointed at an unmarked database it raises here, the transaction rolls back,
-- and nothing is deleted or inserted.
-- ═══════════════════════════════════════════════════════════════════════════════
do $$
begin
  if not exists (
    select 1 from crm_settings where key = 'demo_database' and value = 'true'::jsonb
  ) then
    raise exception
      'REFUSING TO RUN: this database is not marked as a demo database. No changes were made. If this really is a throwaway demo project, see the SAFETY INTERLOCK comment at the top of this file.';
  end if;
end $$;

-- ── Reset demo content ────────────────────────────────────────────────────────
delete from lead_status_updates;
delete from crm_meeting_notes;
delete from crm_freelancer_recordings;
delete from crm_kpi_history;
delete from crm_lead_overrides;
delete from crm_leads;
delete from crm_contacts;
delete from crm_freelancers;
delete from crm_tools;
-- (the 'demo_database' marker is deliberately preserved)
delete from crm_settings where key in ('kpi_rows');

-- ── KPI targets (drives the target vs actual colouring) ───────────────────────
insert into crm_settings (key, value) values (
  'kpi_rows',
  '[
    {"id":"k1","name":"New Leads added","target":50},
    {"id":"k2","name":"Qualified Leads","target":18},
    {"id":"k3","name":"Emails Sent","target":320},
    {"id":"k4","name":"LinkedIn invites sent","target":150},
    {"id":"k5","name":"Email Reply Received","target":45},
    {"id":"k6","name":"LinkedIn acceptance","target":60},
    {"id":"k7","name":"Discovery calls","target":12},
    {"id":"k8","name":"Qualified opportunities","target":8},
    {"id":"k9","name":"Proposals sent","target":6},
    {"id":"k10","name":"Revenue","target":1500000},
    {"id":"k11","name":"Closed Deal","target":3}
  ]'::jsonb
);

-- ── Leads ─────────────────────────────────────────────────────────────────────
insert into crm_leads
  (date_added, company, contact_first_name, contact_last_name, contact, industry, size,
   source, stage, pipeline_value, deal_status, assigned_to, notes, follow_up_date,
   email_sent, linkedin_invite, email_replied, linkedin_accepted,
   discovery_call, qualified_opp, proposal_sent)
values
  (current_date -   3, 'Northwind Analytics',   'Priya',   'Raghavan', 'Priya Raghavan',   'SaaS',           '50-200',  'LinkedIn',  'Discovery',   850000,  'Active', 'Ananya Rao',    'Wants a Q3 rollout; asked for case studies.',        current_date +  4, true,  true,  true,  true,  true,  false, false),
  (current_date -   5, 'Kestrel Logistics',     'Daniel',  'Okoro',    'Daniel Okoro',     'Logistics',      '200-500', 'Referral',  'Proposal',    2400000, 'Active', 'Ananya Rao',    'Proposal v2 sent — pricing under review by CFO.',    current_date +  2, true,  true,  true,  true,  true,  true,  true),
  (current_date -   8, 'Verdant Foods',         'Meera',   'Nambiar',  'Meera Nambiar',    'FMCG',           '500+',    'Event',     'Qualified',   1750000, 'Active', 'Rohit Menon',   'Met at FoodTech Expo. Budget confirmed.',            current_date +  6, true,  true,  true,  false, true,  true,  false),
  (current_date -  11, 'Halcyon Health',        'Sam',     'Whitfield', 'Sam Whitfield',   'Healthcare',     '200-500', 'Cold Email','Contacted',   0,       'Active', 'Rohit Menon',   'Opened deck twice, no reply yet.',                   current_date +  9, true,  false, false, false, false, false, false),
  (current_date -  13, 'Bluepeak Fintech',      'Arjun',   'Deshmukh', 'Arjun Deshmukh',   'Fintech',        '50-200',  'LinkedIn',  'Won',         3200000, 'Won',    'Ananya Rao',    'Signed 12-month contract. Kickoff scheduled.',       null,              true,  true,  true,  true,  true,  true,  true),
  (current_date -  16, 'Orchid Interiors',      'Fatima',  'Sheikh',   'Fatima Sheikh',    'Retail',         '10-50',   'Instagram', 'Lost',        400000,  'Lost',   'Rohit Menon',   'Went with a cheaper freelancer.',                    null,              true,  true,  true,  true,  true,  false, true),
  (current_date -  18, 'Ironclad Manufacturing','Vikram',  'Sethi',    'Vikram Sethi',     'Manufacturing',  '500+',    'Referral',  'Discovery',   1900000, 'Active', 'Ananya Rao',    'Procurement wants a security review first.',         current_date +  7, true,  true,  true,  true,  true,  false, false),
  (current_date -  21, 'Lumen EdTech',          'Grace',   'Mbeki',    'Grace Mbeki',      'Education',      '50-200',  'Webinar',   'Proposal',    1100000, 'Active', 'Rohit Menon',   'Asked to re-scope down to a pilot.',                 current_date +  1, true,  true,  true,  true,  true,  true,  true),
  (current_date -  24, 'Cobalt Energy',         'Thomas',  'Lindqvist', 'Thomas Lindqvist','Energy',         '500+',    'Cold Email','Qualified',   2800000, 'Active', 'Ananya Rao',    'Multi-region rollout, long procurement cycle.',      current_date + 12, true,  true,  true,  false, true,  true,  false),
  (current_date -  27, 'Saffron Hospitality',   'Nisha',   'Kapoor',   'Nisha Kapoor',     'Hospitality',    '200-500', 'Event',     'Contacted',   0,       'Active', 'Rohit Menon',   'Follow up after their festive season.',              current_date + 21, true,  true,  false, true,  false, false, false),
  (current_date -  30, 'Pinewood Realty',       'Marcus',  'Bell',     'Marcus Bell',      'Real Estate',    '50-200',  'LinkedIn',  'Won',         1450000, 'Won',    'Ananya Rao',    'Upsell opportunity flagged for next quarter.',       null,              true,  true,  true,  true,  true,  true,  true),
  (current_date -  33, 'Astra Mobility',        'Lena',    'Hoffmann',  'Lena Hoffmann',   'Automotive',     '500+',    'Referral',  'Discovery',   3600000, 'Active', 'Ananya Rao',    'Intro call went well; needs board approval.',        current_date +  5, true,  true,  true,  true,  true,  false, false),
  (current_date -  36, 'Tidepool Media',        'Ravi',    'Krishnan', 'Ravi Krishnan',    'Media',          '10-50',   'Instagram', 'New',         0,       'Active', 'Rohit Menon',   'Inbound from content post.',                         current_date +  3, false, true,  false, false, false, false, false),
  (current_date -  39, 'Granite Legal',         'Sophie',  'Marchand', 'Sophie Marchand',  'Legal',          '50-200',  'Cold Email','Lost',        600000,  'Lost',   'Rohit Menon',   'No budget this fiscal year. Revisit in Q1.',         null,              true,  true,  true,  false, true,  false, false),
  (current_date -  42, 'Meridian Travel',       'Karan',   'Bhatia',   'Karan Bhatia',     'Travel',         '200-500', 'Webinar',   'Qualified',   1250000, 'Active', 'Ananya Rao',    'Wants integration with their booking system.',       current_date +  8, true,  true,  true,  true,  true,  true,  false),
  (current_date -  45, 'Solace Wellness',       'Aisha',   'Rahman',   'Aisha Rahman',     'Healthcare',     '10-50',   'Instagram', 'Contacted',   0,       'Active', 'Rohit Menon',   'Small team, likely low ACV.',                        current_date + 14, true,  false, true,  false, false, false, false),
  (current_date -  48, 'Falcon Security',       'Jorge',   'Ramirez',  'Jorge Ramirez',    'Cybersecurity',  '200-500', 'Referral',  'Proposal',    2100000, 'Active', 'Ananya Rao',    'Legal reviewing the MSA.',                           current_date +  2, true,  true,  true,  true,  true,  true,  true),
  (current_date -  52, 'Willow Retail Group',   'Emma',    'Doyle',    'Emma Doyle',       'Retail',         '500+',    'Event',     'Won',         2750000, 'Won',    'Ananya Rao',    'Reference customer — agreed to a testimonial.',      null,              true,  true,  true,  true,  true,  true,  true),
  (current_date -  56, 'Quantum Labs',          'Hiro',    'Tanaka',   'Hiro Tanaka',      'Biotech',        '50-200',  'Cold Email','Discovery',   1600000, 'Active', 'Rohit Menon',   'Technical evaluation in progress.',                  current_date + 10, true,  true,  true,  true,  true,  false, false),
  (current_date -  60, 'Amber Textiles',        'Sunita',  'Iyer',     'Sunita Iyer',      'Manufacturing',  '200-500', 'LinkedIn',  'New',         0,       'Active', 'Rohit Menon',   'Cold outreach, no engagement yet.',                  current_date + 18, true,  true,  false, false, false, false, false),
  (current_date -  64, 'Beacon Insurance',      'Oliver',  'Grant',    'Oliver Grant',     'Insurance',      '500+',    'Referral',  'Qualified',   3100000, 'Active', 'Ananya Rao',    'Champion identified in ops team.',                   current_date + 11, true,  true,  true,  true,  true,  true,  false),
  (current_date -  68, 'Coral Studios',         'Divya',   'Pillai',   'Divya Pillai',     'Design',         '10-50',   'Instagram', 'Lost',        350000,  'Lost',   'Rohit Menon',   'Chose to build in-house.',                           null,              true,  true,  true,  true,  false, false, false),
  (current_date -  72, 'Summit Consulting',     'Peter',   'Nkemdi',   'Peter Nkemdi',     'Consulting',     '50-200',  'Webinar',   'Proposal',    1350000, 'Active', 'Ananya Rao',    'Negotiating payment terms.',                         current_date +  3, true,  true,  true,  true,  true,  true,  true),
  (current_date -  76, 'Vantage Sports',        'Leo',      'Ferreira', 'Leo Ferreira',    'Sports',         '200-500', 'Event',     'Contacted',   0,       'Active', 'Rohit Menon',   'Met at league summit, early stage.',                 current_date + 16, true,  true,  true,  false, false, false, false),
  (current_date -  80, 'Everline Pharma',       'Anita',   'Chaudhary', 'Anita Chaudhary', 'Pharma',         '500+',    'Cold Email','Won',         4200000, 'Won',    'Ananya Rao',    'Largest deal this year. Expansion likely.',          null,              true,  true,  true,  true,  true,  true,  true),
  (current_date -  85, 'Harbour Freight Co',    'Yusuf',   'Adeyemi',  'Yusuf Adeyemi',    'Logistics',      '200-500', 'Referral',  'Discovery',   980000,  'Active', 'Rohit Menon',   'Waiting on their ops lead to return from leave.',    current_date + 13, true,  true,  true,  true,  true,  false, false),
  (current_date -  90, 'Cedar Financial',       'Hannah',  'Weiss',    'Hannah Weiss',     'Fintech',        '50-200',  'LinkedIn',  'Qualified',   1850000, 'Active', 'Ananya Rao',    'Compliance questions answered; moving to proposal.', current_date +  6, true,  true,  true,  true,  true,  true,  false),
  (current_date -  95, 'Nimbus Cloudworks',     'Rahul',   'Varma',    'Rahul Varma',      'SaaS',           '50-200',  'Webinar',   'Lost',        720000,  'Lost',   'Rohit Menon',   'Timeline mismatch — needed delivery in 2 weeks.',    null,              true,  true,  true,  true,  true,  true,  true),
  (current_date - 101, 'Sterling Estates',      'Claire',  'Dubois',   'Claire Dubois',    'Real Estate',    '10-50',   'Instagram', 'New',         0,       'Active', 'Rohit Menon',   'Inbound enquiry via website form.',                  current_date + 20, false, false, false, false, false, false, false),
  (current_date - 108, 'Apex Robotics',         'Kenji',   'Sato',     'Kenji Sato',       'Manufacturing',  '200-500', 'Event',     'Won',         2950000, 'Won',    'Ananya Rao',    'Delivered ahead of schedule. Renewal in 10 months.', null,              true,  true,  true,  true,  true,  true,  true),
  (current_date - 115, 'Juniper HR',            'Tara',    'Sundaram',  'Tara Sundaram',   'HR Tech',        '50-200',  'Cold Email','Contacted',   0,       'Active', 'Rohit Menon',   'Reply received, scheduling discovery.',              current_date +  4, true,  true,  true,  false, false, false, false),
  (current_date - 122, 'Onyx Ventures',         'Michael', 'Brennan',  'Michael Brennan',  'Venture Capital','10-50',   'Referral',  'Qualified',   1500000, 'Active', 'Ananya Rao',    'Portfolio-wide rollout being discussed.',            current_date +  9, true,  true,  true,  true,  true,  true,  false),
  (current_date - 130, 'Larkspur Retail',       'Zoya',    'Ahmed',    'Zoya Ahmed',       'Retail',         '200-500', 'LinkedIn',  'Lost',        890000,  'Lost',   'Rohit Menon',   'Lost to incumbent vendor.',                          null,              true,  true,  true,  true,  true,  false, false),
  (current_date - 138, 'Titan Infrastructure',  'Gopal',   'Reddy',    'Gopal Reddy',      'Construction',   '500+',    'Event',     'Proposal',    3900000, 'Active', 'Ananya Rao',    'Largest open opportunity. Board presents Friday.',   current_date +  1, true,  true,  true,  true,  true,  true,  true),
  (current_date - 145, 'Marigold Events',       'Chloe',   'Baptiste', 'Chloe Baptiste',   'Events',         '10-50',   'Instagram', 'Won',         520000,  'Won',    'Rohit Menon',   'Small but fast close — 9 days end to end.',          null,              true,  true,  true,  true,  true,  true,  true),
  (current_date - 152, 'Redwood Agritech',      'Ibrahim', 'Diallo',   'Ibrahim Diallo',   'Agritech',       '50-200',  'Webinar',   'Discovery',   1320000, 'Active', 'Rohit Menon',   'Seasonal buying cycle — revisit pre-harvest.',       current_date + 25, true,  true,  true,  true,  true,  false, false);

-- ── Contacts ──────────────────────────────────────────────────────────────────
insert into crm_contacts
  (full_name, first_name, last_name, role, company, phone1, email, linkedin, website,
   industry, country, state, notes, date_added)
values
  ('Priya Raghavan',   'Priya',   'Raghavan',  'VP Marketing',      'Northwind Analytics',    '+91 98200 11001', 'priya@northwind-demo.test',   'linkedin.com/in/demo-praghavan',  'northwind-demo.test',   'SaaS',          'India',     'Maharashtra', 'Primary champion.',                 to_char(current_date -   3, 'YYYY-MM-DD')),
  ('Daniel Okoro',     'Daniel',  'Okoro',     'Head of Ops',       'Kestrel Logistics',      '+234 803 555 0102','daniel@kestrel-demo.test',    'linkedin.com/in/demo-dokoro',     'kestrel-demo.test',     'Logistics',     'Nigeria',   'Lagos',       'Prefers WhatsApp over email.',      to_char(current_date -   5, 'YYYY-MM-DD')),
  ('Meera Nambiar',    'Meera',   'Nambiar',   'Brand Director',    'Verdant Foods',          '+91 98450 11003', 'meera@verdant-demo.test',     'linkedin.com/in/demo-mnambiar',   'verdant-demo.test',     'FMCG',          'India',     'Karnataka',   'Met at FoodTech Expo.',             to_char(current_date -   8, 'YYYY-MM-DD')),
  ('Sam Whitfield',    'Sam',     'Whitfield', 'CTO',               'Halcyon Health',         '+44 20 7946 0104','sam@halcyon-demo.test',       'linkedin.com/in/demo-swhitfield', 'halcyon-demo.test',     'Healthcare',    'UK',        'London',      'Technical buyer, wants API docs.',  to_char(current_date -  11, 'YYYY-MM-DD')),
  ('Arjun Deshmukh',   'Arjun',   'Deshmukh',  'Founder',           'Bluepeak Fintech',       '+91 99300 11005', 'arjun@bluepeak-demo.test',    'linkedin.com/in/demo-adeshmukh',  'bluepeak-demo.test',    'Fintech',       'India',     'Maharashtra', 'Closed-won. Kickoff scheduled.',    to_char(current_date -  13, 'YYYY-MM-DD')),
  ('Vikram Sethi',     'Vikram',  'Sethi',     'Procurement Lead',  'Ironclad Manufacturing', '+91 98110 11006', 'vikram@ironclad-demo.test',   'linkedin.com/in/demo-vsethi',     'ironclad-demo.test',    'Manufacturing', 'India',     'Delhi',       'Security review required.',         to_char(current_date -  18, 'YYYY-MM-DD')),
  ('Grace Mbeki',      'Grace',   'Mbeki',     'Programme Director','Lumen EdTech',           '+27 11 555 0107', 'grace@lumen-demo.test',       'linkedin.com/in/demo-gmbeki',     'lumen-demo.test',       'Education',     'South Africa','Gauteng',    'Asked to re-scope to a pilot.',     to_char(current_date -  21, 'YYYY-MM-DD')),
  ('Thomas Lindqvist', 'Thomas',  'Lindqvist', 'COO',               'Cobalt Energy',          '+46 8 555 0108',  'thomas@cobalt-demo.test',     'linkedin.com/in/demo-tlindqvist', 'cobalt-demo.test',      'Energy',        'Sweden',    'Stockholm',   'Long procurement cycle.',           to_char(current_date -  24, 'YYYY-MM-DD')),
  ('Nisha Kapoor',     'Nisha',   'Kapoor',    'GM Marketing',      'Saffron Hospitality',    '+91 98730 11009', 'nisha@saffron-demo.test',     'linkedin.com/in/demo-nkapoor',    'saffron-demo.test',     'Hospitality',   'India',     'Punjab',      'Revisit after festive season.',     to_char(current_date -  27, 'YYYY-MM-DD')),
  ('Marcus Bell',      'Marcus',  'Bell',      'Managing Partner',  'Pinewood Realty',        '+1 415 555 0110', 'marcus@pinewood-demo.test',   'linkedin.com/in/demo-mbell',      'pinewood-demo.test',    'Real Estate',   'USA',       'California',  'Upsell flagged for next quarter.',  to_char(current_date -  30, 'YYYY-MM-DD')),
  ('Lena Hoffmann',    'Lena',    'Hoffmann',  'Director Strategy', 'Astra Mobility',         '+49 30 5550 0111','lena@astra-demo.test',        'linkedin.com/in/demo-lhoffmann',  'astra-demo.test',       'Automotive',    'Germany',   'Berlin',      'Needs board approval.',             to_char(current_date -  33, 'YYYY-MM-DD')),
  ('Sophie Marchand',  'Sophie',  'Marchand',  'Partner',           'Granite Legal',          '+33 1 5555 0112', 'sophie@granite-demo.test',    'linkedin.com/in/demo-smarchand',  'granite-demo.test',     'Legal',         'France',    'Île-de-France','No budget this FY.',               to_char(current_date -  39, 'YYYY-MM-DD')),
  ('Karan Bhatia',     'Karan',   'Bhatia',    'Head of Growth',    'Meridian Travel',        '+91 97400 11013', 'karan@meridian-demo.test',    'linkedin.com/in/demo-kbhatia',    'meridian-demo.test',    'Travel',        'India',     'Telangana',   'Wants booking-system integration.', to_char(current_date -  42, 'YYYY-MM-DD')),
  ('Jorge Ramirez',    'Jorge',   'Ramirez',   'CISO',              'Falcon Security',        '+34 91 555 0114', 'jorge@falcon-demo.test',      'linkedin.com/in/demo-jramirez',   'falcon-demo.test',      'Cybersecurity', 'Spain',     'Madrid',      'Legal reviewing MSA.',              to_char(current_date -  48, 'YYYY-MM-DD')),
  ('Emma Doyle',       'Emma',    'Doyle',     'Chief Merchant',    'Willow Retail Group',    '+353 1 555 0115', 'emma@willow-demo.test',       'linkedin.com/in/demo-edoyle',     'willow-demo.test',      'Retail',        'Ireland',   'Dublin',      'Agreed to a testimonial.',          to_char(current_date -  52, 'YYYY-MM-DD')),
  ('Hiro Tanaka',      'Hiro',    'Tanaka',    'R&D Lead',          'Quantum Labs',           '+81 3 5555 0116', 'hiro@quantumlabs-demo.test',  'linkedin.com/in/demo-htanaka',    'quantumlabs-demo.test', 'Biotech',       'Japan',     'Tokyo',       'Technical evaluation running.',     to_char(current_date -  56, 'YYYY-MM-DD')),
  ('Oliver Grant',     'Oliver',  'Grant',     'Head of Ops',       'Beacon Insurance',       '+61 2 5550 0117', 'oliver@beacon-demo.test',     'linkedin.com/in/demo-ogrant',     'beacon-demo.test',      'Insurance',     'Australia', 'NSW',         'Internal champion.',                to_char(current_date -  64, 'YYYY-MM-DD')),
  ('Gopal Reddy',      'Gopal',   'Reddy',     'Project Director',  'Titan Infrastructure',   '+91 90000 11018', 'gopal@titan-demo.test',       'linkedin.com/in/demo-greddy',     'titan-demo.test',       'Construction',  'India',     'Telangana',   'Board presentation on Friday.',     to_char(current_date - 138, 'YYYY-MM-DD'));

-- ── Freelancers ───────────────────────────────────────────────────────────────
insert into crm_freelancers
  (name, new_leads_actual, new_leads_target, email_sent_actual, email_sent_target,
   linkedin_invite_actual, linkedin_invite_target, event_leads_actual, event_leads_target,
   followups_done_actual, followups_done_target, meeting_setup_actual, meeting_setup_target)
values
  ('Ananya Rao',      47, 50, 312, 320, 148, 150, 12, 10, 64, 60, 11, 12),
  ('Rohit Menon',     38, 50, 268, 320, 121, 150,  6, 10, 51, 60,  7, 12),
  ('Sneha Balakrishnan', 52, 50, 341, 320, 163, 150, 14, 10, 71, 60, 14, 12),
  ('Imran Qureshi',   29, 50, 197, 320,  88, 150,  3, 10, 38, 60,  5, 12),
  ('Tanvi Joshi',     44, 50, 295, 320, 139, 150,  9, 10, 58, 60, 10, 12);

-- ── Tools / ROI ───────────────────────────────────────────────────────────────
insert into crm_tools
  (name, leads_generated, emails_sent, email_replied, invite_sent, invite_replied,
   meetings_booked, proposal_sent, revenue_generated, monthly_cost, counts_toward_total_leads)
values
  ('Apollo.io',        142, 1840, 214,   0,   0, 31, 14, 5400000, 39000, true),
  ('LinkedIn Sales Nav', 98,   0,   0, 720, 268, 24, 11, 4100000, 52000, true),
  ('Lemlist',           64, 1120, 131,   0,   0, 15,  6, 1950000, 22000, true),
  ('Hunter.io',         37,   0,   0,   0,   0,  4,  2,  620000,  8000, true),
  ('Calendly',           0,   0,   0,   0,   0, 58,  0,       0,  1200, false),
  ('Instantly',         51,  940, 102,   0,   0, 12,  5, 1480000, 18000, true);

-- ── KPI history: 14 weekly snapshots ending this week ─────────────────────────
-- week_key uses Postgres ISO week formatting, so it always matches getISOWeekKey()
-- in src/lib/kpiDefinitions.js regardless of when this is run.
insert into crm_kpi_history (week_key, data)
select
  to_char(wk, 'IYYY-"W"IW'),
  jsonb_build_object(
    'newLeads',        28 + (n * 2) + (n % 3) * 4,
    'emailsSent',      210 + (n * 9) + (n % 4) * 12,
    'meetingsBooked',  5 + (n % 5) + (n / 4),
    'proposalsSent',   2 + (n % 4),
    'dealsWon',        (n % 3),
    'revenuePipeline', 900000 + (n * 85000) + (n % 3) * 120000
  )
from generate_series(0, 13) as t(n),
     lateral (select (date_trunc('week', current_date) - (t.n || ' weeks')::interval)::date as wk) w
on conflict (week_key) do update set data = excluded.data;

-- ── Meeting notes ─────────────────────────────────────────────────────────────
insert into crm_meeting_notes (company, contact, meeting_links, notes)
values
  ('Kestrel Logistics', 'Daniel Okoro',
   '["https://example.test/rec/kestrel-discovery","https://example.test/rec/kestrel-pricing"]'::jsonb,
   'Discovery + pricing call. Fleet of 240 vehicles across 3 regions. Main pain: manual dispatch reporting. CFO wants annual billing with a 10% discount. Next step — revised proposal by Friday.'),
  ('Verdant Foods', 'Meera Nambiar',
   '["https://example.test/rec/verdant-intro"]'::jsonb,
   'Intro call from FoodTech Expo. Budget already allocated for this quarter. Wants a 6-week pilot across two SKUs before committing. Decision maker is the CMO, not on this call.'),
  ('Astra Mobility', 'Lena Hoffmann',
   '["https://example.test/rec/astra-discovery"]'::jsonb,
   'Strong technical fit. Needs board approval — next board meeting in 3 weeks. Asked for a security questionnaire and a reference from a comparable automotive client.'),
  ('Titan Infrastructure', 'Gopal Reddy',
   '["https://example.test/rec/titan-proposal","https://example.test/rec/titan-followup"]'::jsonb,
   'Proposal walkthrough. Largest open deal. Concerns raised about onboarding time for 400+ site staff. Agreed to a phased rollout: 3 pilot sites, then full deployment.'),
  ('Bluepeak Fintech', 'Arjun Deshmukh',
   '["https://example.test/rec/bluepeak-close"]'::jsonb,
   'Closing call — contract signed for 12 months. Kickoff set for next Monday. Flagged an expansion opportunity into their lending vertical for Q4.');

-- ── Freelancer recordings ─────────────────────────────────────────────────────
insert into crm_freelancer_recordings (freelancer_name, recording_links, notes)
values
  ('Ananya Rao',
   '["https://example.test/rec/ananya-week-review"]'::jsonb,
   'Weekly review. Strong on outbound volume, converting well on referrals. Coaching note: slower on follow-up cadence past day 7.'),
  ('Rohit Menon',
   '["https://example.test/rec/rohit-week-review"]'::jsonb,
   'Below target on new leads. Agreed to shift 2 hours/day to prospecting and reduce time spent on manual list building.'),
  ('Sneha Balakrishnan',
   '["https://example.test/rec/sneha-week-review"]'::jsonb,
   'Top performer this cycle — above target on every metric. Asked to document her LinkedIn message templates for the team.');

-- ── Lead status updates (dated follow-up notes) ───────────────────────────────
insert into lead_status_updates (lead_key, lead_id, followup_date, update_text)
-- DB-sourced leads key as 'id:<uuid>' (see identityFor() in LeadStatusUpdate.jsx)
select
  'id:' || l.id::text,
  l.id,
  (current_date - (offs || ' days')::interval)::date,
  txt
from crm_leads l
join (values
  ('Kestrel Logistics',      7, 'Sent proposal v1. CFO reviewing.'),
  ('Kestrel Logistics',      2, 'Pricing pushback — preparing v2 with annual billing option.'),
  ('Verdant Foods',          6, 'Confirmed budget. Pilot scope discussion scheduled.'),
  ('Astra Mobility',         4, 'Security questionnaire sent across.'),
  ('Titan Infrastructure',   3, 'Phased rollout agreed. Board presentation Friday.'),
  ('Cobalt Energy',          9, 'Procurement intake form submitted.'),
  ('Beacon Insurance',       5, 'Champion looping in their ops director.'),
  ('Falcon Security',        1, 'Legal has the MSA. Expecting redlines this week.')
) as v(co, offs, txt) on v.co = l.company
on conflict do nothing;

commit;

-- ── Verify ────────────────────────────────────────────────────────────────────
select 'crm_leads'            as table_name, count(*) from crm_leads
union all select 'crm_contacts',             count(*) from crm_contacts
union all select 'crm_freelancers',          count(*) from crm_freelancers
union all select 'crm_tools',                count(*) from crm_tools
union all select 'crm_kpi_history',          count(*) from crm_kpi_history
union all select 'crm_meeting_notes',        count(*) from crm_meeting_notes
union all select 'crm_freelancer_recordings',count(*) from crm_freelancer_recordings
union all select 'lead_status_updates',      count(*) from lead_status_updates
union all select 'crm_settings',             count(*) from crm_settings;

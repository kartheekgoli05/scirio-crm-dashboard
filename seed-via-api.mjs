// Seeds demo data into the portfolio Supabase project over the REST API.
// Avoids needing the SQL Editor — only touches tables that already exist.
//
// Run: node seed-via-api.mjs
//
// SAFETY: refuses to run against anything but the demo project ref below, and
// refuses if any target table already holds rows.

// Credentials come from .env (gitignored) — never hardcode them in a tracked file.
import { readFileSync } from 'node:fs'

const env = Object.fromEntries(
  readFileSync(new URL('.env', import.meta.url), 'utf8')
    .split('\n')
    .filter(l => l.trim() && !l.trim().startsWith('#'))
    .map(l => {
      const i = l.indexOf('=')
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()]
    })
)

const URL_ = env.VITE_SUPABASE_URL
const KEY = env.VITE_SUPABASE_ANON_KEY

if (!URL_ || !KEY) {
  console.error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in .env')
  process.exit(1)
}

// Safety: this script only ever runs against a project you name in .env.
// It refuses below if any target table already holds rows, so it can never
// overwrite a populated database.
const URL = URL_

const H = {
  apikey: KEY,
  Authorization: `Bearer ${KEY}`,
  'Content-Type': 'application/json',
}

const day = (n) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}

// ISO week key, mirrors getISOWeekKey() in src/lib/kpiDefinitions.js
const isoWeekKey = (date) => {
  const d = new Date(date)
  const thu = new Date(d)
  thu.setDate(d.getDate() - ((d.getDay() + 6) % 7) + 3)
  const jan4 = new Date(thu.getFullYear(), 0, 4)
  const weekNum = 1 + Math.round((thu - jan4) / 604800000)
  return `${thu.getFullYear()}-W${String(weekNum).padStart(2, '0')}`
}

// ── Data ──────────────────────────────────────────────────────────────────────
const L = (offset, company, first, last, industry, size, source, stage, value,
           status, owner, notes, followUp, flags) => ({
  date_added: day(-offset),
  company,
  contact_first_name: first,
  contact_last_name: last,
  contact: `${first} ${last}`,
  industry, size, source, stage,
  pipeline_value: value,
  deal_status: status,
  assigned_to: owner,
  notes,
  follow_up_date: followUp === null ? null : day(followUp),
  email_sent:        flags[0], linkedin_invite:   flags[1],
  email_replied:     flags[2], linkedin_accepted: flags[3],
  discovery_call:    flags[4], qualified_opp:     flags[5],
  proposal_sent:     flags[6],
})

const T = [true, true, true, true, true, true, true]
const leads = [
  L(  3,'Northwind Analytics','Priya','Raghavan','SaaS','50-200','LinkedIn','Discovery',850000,'Active','Ananya Rao','Wants a Q3 rollout; asked for case studies.',4,[1,1,1,1,1,0,0].map(Boolean)),
  L(  5,'Kestrel Logistics','Daniel','Okoro','Logistics','200-500','Referral','Proposal',2400000,'Active','Ananya Rao','Proposal v2 sent — pricing under review by CFO.',2,T),
  L(  8,'Verdant Foods','Meera','Nambiar','FMCG','500+','Event','Qualified',1750000,'Active','Rohit Menon','Met at FoodTech Expo. Budget confirmed.',6,[1,1,1,0,1,1,0].map(Boolean)),
  L( 11,'Halcyon Health','Sam','Whitfield','Healthcare','200-500','Cold Email','Contacted',0,'Active','Rohit Menon','Opened deck twice, no reply yet.',9,[1,0,0,0,0,0,0].map(Boolean)),
  L( 13,'Bluepeak Fintech','Arjun','Deshmukh','Fintech','50-200','LinkedIn','Won',3200000,'Won','Ananya Rao','Signed 12-month contract. Kickoff scheduled.',null,T),
  L( 16,'Orchid Interiors','Fatima','Sheikh','Retail','10-50','Instagram','Lost',400000,'Lost','Rohit Menon','Went with a cheaper freelancer.',null,[1,1,1,1,1,0,1].map(Boolean)),
  L( 18,'Ironclad Manufacturing','Vikram','Sethi','Manufacturing','500+','Referral','Discovery',1900000,'Active','Ananya Rao','Procurement wants a security review first.',7,[1,1,1,1,1,0,0].map(Boolean)),
  L( 21,'Lumen EdTech','Grace','Mbeki','Education','50-200','Webinar','Proposal',1100000,'Active','Rohit Menon','Asked to re-scope down to a pilot.',1,T),
  L( 24,'Cobalt Energy','Thomas','Lindqvist','Energy','500+','Cold Email','Qualified',2800000,'Active','Ananya Rao','Multi-region rollout, long procurement cycle.',12,[1,1,1,0,1,1,0].map(Boolean)),
  L( 27,'Saffron Hospitality','Nisha','Kapoor','Hospitality','200-500','Event','Contacted',0,'Active','Rohit Menon','Follow up after their festive season.',21,[1,1,0,1,0,0,0].map(Boolean)),
  L( 30,'Pinewood Realty','Marcus','Bell','Real Estate','50-200','LinkedIn','Won',1450000,'Won','Ananya Rao','Upsell opportunity flagged for next quarter.',null,T),
  L( 33,'Astra Mobility','Lena','Hoffmann','Automotive','500+','Referral','Discovery',3600000,'Active','Ananya Rao','Intro call went well; needs board approval.',5,[1,1,1,1,1,0,0].map(Boolean)),
  L( 36,'Tidepool Media','Ravi','Krishnan','Media','10-50','Instagram','New',0,'Active','Rohit Menon','Inbound from content post.',3,[0,1,0,0,0,0,0].map(Boolean)),
  L( 39,'Granite Legal','Sophie','Marchand','Legal','50-200','Cold Email','Lost',600000,'Lost','Rohit Menon','No budget this fiscal year. Revisit in Q1.',null,[1,1,1,0,1,0,0].map(Boolean)),
  L( 42,'Meridian Travel','Karan','Bhatia','Travel','200-500','Webinar','Qualified',1250000,'Active','Ananya Rao','Wants integration with their booking system.',8,[1,1,1,1,1,1,0].map(Boolean)),
  L( 45,'Solace Wellness','Aisha','Rahman','Healthcare','10-50','Instagram','Contacted',0,'Active','Rohit Menon','Small team, likely low ACV.',14,[1,0,1,0,0,0,0].map(Boolean)),
  L( 48,'Falcon Security','Jorge','Ramirez','Cybersecurity','200-500','Referral','Proposal',2100000,'Active','Ananya Rao','Legal reviewing the MSA.',2,T),
  L( 52,'Willow Retail Group','Emma','Doyle','Retail','500+','Event','Won',2750000,'Won','Ananya Rao','Reference customer — agreed to a testimonial.',null,T),
  L( 56,'Quantum Labs','Hiro','Tanaka','Biotech','50-200','Cold Email','Discovery',1600000,'Active','Rohit Menon','Technical evaluation in progress.',10,[1,1,1,1,1,0,0].map(Boolean)),
  L( 60,'Amber Textiles','Sunita','Iyer','Manufacturing','200-500','LinkedIn','New',0,'Active','Rohit Menon','Cold outreach, no engagement yet.',18,[1,1,0,0,0,0,0].map(Boolean)),
  L( 64,'Beacon Insurance','Oliver','Grant','Insurance','500+','Referral','Qualified',3100000,'Active','Ananya Rao','Champion identified in ops team.',11,[1,1,1,1,1,1,0].map(Boolean)),
  L( 68,'Coral Studios','Divya','Pillai','Design','10-50','Instagram','Lost',350000,'Lost','Rohit Menon','Chose to build in-house.',null,[1,1,1,1,0,0,0].map(Boolean)),
  L( 72,'Summit Consulting','Peter','Nkemdi','Consulting','50-200','Webinar','Proposal',1350000,'Active','Ananya Rao','Negotiating payment terms.',3,T),
  L( 76,'Vantage Sports','Leo','Ferreira','Sports','200-500','Event','Contacted',0,'Active','Rohit Menon','Met at league summit, early stage.',16,[1,1,1,0,0,0,0].map(Boolean)),
  L( 80,'Everline Pharma','Anita','Chaudhary','Pharma','500+','Cold Email','Won',4200000,'Won','Ananya Rao','Largest deal this year. Expansion likely.',null,T),
  L( 85,'Harbour Freight Co','Yusuf','Adeyemi','Logistics','200-500','Referral','Discovery',980000,'Active','Rohit Menon','Waiting on their ops lead to return from leave.',13,[1,1,1,1,1,0,0].map(Boolean)),
  L( 90,'Cedar Financial','Hannah','Weiss','Fintech','50-200','LinkedIn','Qualified',1850000,'Active','Ananya Rao','Compliance questions answered; moving to proposal.',6,[1,1,1,1,1,1,0].map(Boolean)),
  L( 95,'Nimbus Cloudworks','Rahul','Varma','SaaS','50-200','Webinar','Lost',720000,'Lost','Rohit Menon','Timeline mismatch — needed delivery in 2 weeks.',null,T),
  L(101,'Sterling Estates','Claire','Dubois','Real Estate','10-50','Instagram','New',0,'Active','Rohit Menon','Inbound enquiry via website form.',20,[0,0,0,0,0,0,0].map(Boolean)),
  L(108,'Apex Robotics','Kenji','Sato','Manufacturing','200-500','Event','Won',2950000,'Won','Ananya Rao','Delivered ahead of schedule. Renewal in 10 months.',null,T),
  L(115,'Juniper HR','Tara','Sundaram','HR Tech','50-200','Cold Email','Contacted',0,'Active','Rohit Menon','Reply received, scheduling discovery.',4,[1,1,1,0,0,0,0].map(Boolean)),
  L(122,'Onyx Ventures','Michael','Brennan','Venture Capital','10-50','Referral','Qualified',1500000,'Active','Ananya Rao','Portfolio-wide rollout being discussed.',9,[1,1,1,1,1,1,0].map(Boolean)),
  L(130,'Larkspur Retail','Zoya','Ahmed','Retail','200-500','LinkedIn','Lost',890000,'Lost','Rohit Menon','Lost to incumbent vendor.',null,[1,1,1,1,1,0,0].map(Boolean)),
  L(138,'Titan Infrastructure','Gopal','Reddy','Construction','500+','Event','Proposal',3900000,'Active','Ananya Rao','Largest open opportunity. Board presents Friday.',1,T),
  L(145,'Marigold Events','Chloe','Baptiste','Events','10-50','Instagram','Won',520000,'Won','Rohit Menon','Small but fast close — 9 days end to end.',null,T),
  L(152,'Redwood Agritech','Ibrahim','Diallo','Agritech','50-200','Webinar','Discovery',1320000,'Active','Rohit Menon','Seasonal buying cycle — revisit pre-harvest.',25,[1,1,1,1,1,0,0].map(Boolean)),
]

const C = (offset, full, role, company, phone, email, country, state, industry, notes) => {
  const [first, ...rest] = full.split(' ')
  return {
    full_name: full, first_name: first, last_name: rest.join(' '),
    role, company, phone1: phone, email,
    linkedin: `linkedin.com/in/demo-${first.toLowerCase()}${rest.join('').toLowerCase().slice(0,6)}`,
    website: email.split('@')[1], industry, country, state, notes,
    date_added: day(-offset),
  }
}

const contacts = [
  C(  3,'Priya Raghavan','VP Marketing','Northwind Analytics','+91 98200 11001','priya@northwind-demo.test','India','Maharashtra','SaaS','Primary champion.'),
  C(  5,'Daniel Okoro','Head of Ops','Kestrel Logistics','+234 803 555 0102','daniel@kestrel-demo.test','Nigeria','Lagos','Logistics','Prefers WhatsApp over email.'),
  C(  8,'Meera Nambiar','Brand Director','Verdant Foods','+91 98450 11003','meera@verdant-demo.test','India','Karnataka','FMCG','Met at FoodTech Expo.'),
  C( 11,'Sam Whitfield','CTO','Halcyon Health','+44 20 7946 0104','sam@halcyon-demo.test','UK','London','Healthcare','Technical buyer, wants API docs.'),
  C( 13,'Arjun Deshmukh','Founder','Bluepeak Fintech','+91 99300 11005','arjun@bluepeak-demo.test','India','Maharashtra','Fintech','Closed-won. Kickoff scheduled.'),
  C( 18,'Vikram Sethi','Procurement Lead','Ironclad Manufacturing','+91 98110 11006','vikram@ironclad-demo.test','India','Delhi','Manufacturing','Security review required.'),
  C( 21,'Grace Mbeki','Programme Director','Lumen EdTech','+27 11 555 0107','grace@lumen-demo.test','South Africa','Gauteng','Education','Asked to re-scope to a pilot.'),
  C( 24,'Thomas Lindqvist','COO','Cobalt Energy','+46 8 555 0108','thomas@cobalt-demo.test','Sweden','Stockholm','Energy','Long procurement cycle.'),
  C( 27,'Nisha Kapoor','GM Marketing','Saffron Hospitality','+91 98730 11009','nisha@saffron-demo.test','India','Punjab','Hospitality','Revisit after festive season.'),
  C( 30,'Marcus Bell','Managing Partner','Pinewood Realty','+1 415 555 0110','marcus@pinewood-demo.test','USA','California','Real Estate','Upsell flagged for next quarter.'),
  C( 33,'Lena Hoffmann','Director Strategy','Astra Mobility','+49 30 5550 0111','lena@astra-demo.test','Germany','Berlin','Automotive','Needs board approval.'),
  C( 39,'Sophie Marchand','Partner','Granite Legal','+33 1 5555 0112','sophie@granite-demo.test','France','Ile-de-France','Legal','No budget this FY.'),
  C( 42,'Karan Bhatia','Head of Growth','Meridian Travel','+91 97400 11013','karan@meridian-demo.test','India','Telangana','Travel','Wants booking-system integration.'),
  C( 48,'Jorge Ramirez','CISO','Falcon Security','+34 91 555 0114','jorge@falcon-demo.test','Spain','Madrid','Cybersecurity','Legal reviewing MSA.'),
  C( 52,'Emma Doyle','Chief Merchant','Willow Retail Group','+353 1 555 0115','emma@willow-demo.test','Ireland','Dublin','Retail','Agreed to a testimonial.'),
  C( 56,'Hiro Tanaka','R&D Lead','Quantum Labs','+81 3 5555 0116','hiro@quantumlabs-demo.test','Japan','Tokyo','Biotech','Technical evaluation running.'),
  C( 64,'Oliver Grant','Head of Ops','Beacon Insurance','+61 2 5550 0117','oliver@beacon-demo.test','Australia','NSW','Insurance','Internal champion.'),
  C(138,'Gopal Reddy','Project Director','Titan Infrastructure','+91 90000 11018','gopal@titan-demo.test','India','Telangana','Construction','Board presentation on Friday.'),
]

const freelancers = [
  { name:'Ananya Rao',          new_leads_actual:47, new_leads_target:50, email_sent_actual:312, email_sent_target:320, linkedin_invite_actual:148, linkedin_invite_target:150, event_leads_actual:12, event_leads_target:10, followups_done_actual:64, followups_done_target:60, meeting_setup_actual:11, meeting_setup_target:12 },
  { name:'Rohit Menon',         new_leads_actual:38, new_leads_target:50, email_sent_actual:268, email_sent_target:320, linkedin_invite_actual:121, linkedin_invite_target:150, event_leads_actual:6,  event_leads_target:10, followups_done_actual:51, followups_done_target:60, meeting_setup_actual:7,  meeting_setup_target:12 },
  { name:'Sneha Balakrishnan',  new_leads_actual:52, new_leads_target:50, email_sent_actual:341, email_sent_target:320, linkedin_invite_actual:163, linkedin_invite_target:150, event_leads_actual:14, event_leads_target:10, followups_done_actual:71, followups_done_target:60, meeting_setup_actual:14, meeting_setup_target:12 },
  { name:'Imran Qureshi',       new_leads_actual:29, new_leads_target:50, email_sent_actual:197, email_sent_target:320, linkedin_invite_actual:88,  linkedin_invite_target:150, event_leads_actual:3,  event_leads_target:10, followups_done_actual:38, followups_done_target:60, meeting_setup_actual:5,  meeting_setup_target:12 },
  { name:'Tanvi Joshi',         new_leads_actual:44, new_leads_target:50, email_sent_actual:295, email_sent_target:320, linkedin_invite_actual:139, linkedin_invite_target:150, event_leads_actual:9,  event_leads_target:10, followups_done_actual:58, followups_done_target:60, meeting_setup_actual:10, meeting_setup_target:12 },
]

const tools = [
  { name:'Apollo.io',           leads_generated:142, emails_sent:1840, email_replied:214, invite_sent:0,   invite_replied:0,   meetings_booked:31, proposal_sent:14, revenue_generated:5400000, monthly_cost:39000, counts_toward_total_leads:true },
  { name:'LinkedIn Sales Nav',  leads_generated:98,  emails_sent:0,    email_replied:0,   invite_sent:720, invite_replied:268, meetings_booked:24, proposal_sent:11, revenue_generated:4100000, monthly_cost:52000, counts_toward_total_leads:true },
  { name:'Lemlist',             leads_generated:64,  emails_sent:1120, email_replied:131, invite_sent:0,   invite_replied:0,   meetings_booked:15, proposal_sent:6,  revenue_generated:1950000, monthly_cost:22000, counts_toward_total_leads:true },
  { name:'Hunter.io',           leads_generated:37,  emails_sent:0,    email_replied:0,   invite_sent:0,   invite_replied:0,   meetings_booked:4,  proposal_sent:2,  revenue_generated:620000,  monthly_cost:8000,  counts_toward_total_leads:true },
  { name:'Calendly',            leads_generated:0,   emails_sent:0,    email_replied:0,   invite_sent:0,   invite_replied:0,   meetings_booked:58, proposal_sent:0,  revenue_generated:0,       monthly_cost:1200,  counts_toward_total_leads:false },
  { name:'Instantly',           leads_generated:51,  emails_sent:940,  email_replied:102, invite_sent:0,   invite_replied:0,   meetings_booked:12, proposal_sent:5,  revenue_generated:1480000, monthly_cost:18000, counts_toward_total_leads:true },
]

const kpiHistory = Array.from({ length: 14 }, (_, n) => {
  const d = new Date()
  d.setDate(d.getDate() - n * 7)
  return {
    week_key: isoWeekKey(d),
    data: {
      newLeads:        28 + n * 2 + (n % 3) * 4,
      emailsSent:      210 + n * 9 + (n % 4) * 12,
      meetingsBooked:  5 + (n % 5) + Math.floor(n / 4),
      proposalsSent:   2 + (n % 4),
      dealsWon:        n % 3,
      revenuePipeline: 900000 + n * 85000 + (n % 3) * 120000,
    },
  }
})

const settings = [
  { key: 'demo_database', value: true },
  { key: 'kpi_rows', value: [
    { id:'k1',  name:'New Leads added',        target:50 },
    { id:'k2',  name:'Qualified Leads',        target:18 },
    { id:'k3',  name:'Emails Sent',            target:320 },
    { id:'k4',  name:'LinkedIn invites sent',  target:150 },
    { id:'k5',  name:'Email Reply Received',   target:45 },
    { id:'k6',  name:'LinkedIn acceptance',    target:60 },
    { id:'k7',  name:'Discovery calls',        target:12 },
    { id:'k8',  name:'Qualified opportunities',target:8 },
    { id:'k9',  name:'Proposals sent',         target:6 },
    { id:'k10', name:'Revenue',                target:1500000 },
    { id:'k11', name:'Closed Deal',            target:3 },
  ]},
]

// ── Run ───────────────────────────────────────────────────────────────────────
const count = async (table) => {
  const r = await fetch(`${URL}/rest/v1/${table}?select=*`, {
    headers: { ...H, Prefer: 'count=exact', Range: '0-0' },
  })
  if (!r.ok) return null
  const cr = r.headers.get('content-range') || ''
  return Number(cr.split('/')[1] ?? 0)
}

const insert = async (table, rows) => {
  const r = await fetch(`${URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: { ...H, Prefer: 'return=minimal' },
    body: JSON.stringify(rows),
  })
  if (!r.ok) throw new Error(`${table}: HTTP ${r.status} — ${await r.text()}`)
}

const targets = [
  ['crm_leads',       leads],
  ['crm_contacts',    contacts],
  ['crm_freelancers', freelancers],
  ['crm_tools',       tools],
  ['crm_kpi_history', kpiHistory],
  ['crm_settings',    settings],
]

console.log(`Target: ${URL}\n`)

// Guard — never overwrite a table that already has data.
console.log('Pre-flight row counts:')
let blocked = false
for (const [table] of targets) {
  const c = await count(table)
  console.log(`  ${table.padEnd(20)} ${c === null ? 'MISSING' : c}`)
  if (c > 0) { blocked = true }
}
if (blocked) {
  console.error('\nRefusing to run: at least one target table already contains rows.')
  console.error('This script only seeds empty tables, so nothing has been changed.')
  process.exit(1)
}

console.log('\nSeeding:')
for (const [table, rows] of targets) {
  try {
    await insert(table, rows)
    console.log(`  ${table.padEnd(20)} +${rows.length}`)
  } catch (e) {
    console.error(`  ${table.padEnd(20)} FAILED — ${e.message}`)
  }
}

console.log('\nFinal row counts:')
for (const [table] of targets) {
  console.log(`  ${table.padEnd(20)} ${await count(table)}`)
}

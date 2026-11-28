# SAHI Lead Agent

AI lead generation and outreach platform for **SAHI MARKETING AGENCY** (Muhammad Hamza).
It finds air-conditioning service businesses across Malaysia, analyses their online presence, scores them as leads, and prepares personalised outreach drafts that **you approve and send yourself**.

| Step | What the app does |
| --- | --- |
| 1. Find | Searches Google listings (Google Places API) for aircond service, repair, installation, chemical cleaning, HVAC and cooling businesses in KL, Selangor, JB, Penang, Ipoh, Melaka, Shah Alam, Putrajaya and Malaysia-wide. Saves name, phone, website, address, city, rating, review count, Maps URL and category. |
| 2. Enrich | Reads each business's own website to find its public email, owner name (when published), official Facebook page and marketing signals (Meta Pixel, Google Analytics, WhatsApp button, mobile-friendly, HTTPS, speed). Pulls Facebook followers, likes, last post and posting frequency via the Graph API when a token with access is configured. |
| 3. Score | Claude scores Business Health, Facebook Activity, Marketing, Website, Growth Opportunity and an Overall Lead Score (0–100), writes a summary, and lists concrete opportunities. Leads scoring 60+ become **Qualified**. |
| 4. CRM | Every lead has contact details, links, scores, status (new → qualified → contacted → replied → meeting → won/lost), notes, last contact, follow-up date and deal value. |
| 5. Knowledge base | Upload client results, Facebook Ads results, case studies, screenshots, testimonials and campaign reports (PDF, DOCX, TXT, CSV, images). Text is extracted; screenshots are read by Claude so their numbers can be quoted. |
| 6. Messages | Claude writes English outreach for WhatsApp, email or Messenger that mentions the lead's Facebook page, business name, a specific opportunity, the free audit, your experience, a real case study from the knowledge base, and a CTA. It never invents numbers. |
| 7. Queue | Drafts land in an approval queue. You edit, approve or reject. Approved messages open in WhatsApp / your email app / Messenger pre-filled; you press send, then click **I sent it**. Every step is logged. **Nothing is ever sent automatically.** |
| 8. Dashboard | Total leads, qualified, messages prepared/approved, replies, meetings, clients won, revenue, pipeline, leads by city, top leads, follow-ups due. |
| 9. Filters | City, rating, lead score, Facebook activity, website, status, free-text search, sort. |
| 10. Export | CSV, Excel and PDF of the current filtered view. |

Stack: Next.js 15 (App Router) · TypeScript · Tailwind CSS 4 · Prisma 6 · PostgreSQL on Supabase · Auth.js (Google login) · Anthropic Claude · Vercel (+ Vercel Cron).

---

## 1. Setup (about 30 minutes)

You need accounts on: GitHub, Vercel, Supabase, Google Cloud, Anthropic. Facebook is optional.

### 1.1 Database: Supabase

1. Create a project at [supabase.com](https://supabase.com) (region: Singapore `ap-southeast-1` is closest to Malaysia).
2. **Project Settings → Database → Connection string**:
   - *Transaction pooler* (port **6543**) → `DATABASE_URL`, and append `?pgbouncer=true&connection_limit=1`
   - *Session pooler / direct* (port **5432**) → `DIRECT_URL`

### 1.2 Google login (OAuth)

1. [Google Cloud Console](https://console.cloud.google.com/) → create a project → **APIs & Services → OAuth consent screen** (External, add your email as a test user, or publish).
2. **Credentials → Create credentials → OAuth client ID → Web application**.
3. Authorised redirect URIs:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://YOUR-APP.vercel.app/api/auth/callback/google`
4. Copy the client ID/secret to `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET`.
5. Put your Google email(s) in `ALLOWED_EMAILS` (comma-separated). Only these accounts can sign in.
6. Generate `AUTH_SECRET` with `npx auth secret` or `openssl rand -base64 32`.

### 1.3 Google Places API (lead search)

1. Same Google Cloud project → **APIs & Services → Library → "Places API (New)" → Enable**. Billing must be enabled.
2. **Credentials → Create credentials → API key**. Restrict it to *Places API (New)*.
3. Set `GOOGLE_PLACES_API_KEY`.

Cost: Text Search with phone/website/rating fields is billed per request (each request returns up to 20 places; one search uses up to 3 requests). Google gives a monthly free usage allowance; check current pricing at [mapsplatform.google.com/pricing](https://mapsplatform.google.com/pricing/) and set a budget alert.

### 1.4 Claude (AI scoring and messages)

1. Create a key at [console.anthropic.com](https://console.anthropic.com/) → `ANTHROPIC_API_KEY`.
2. Default model is `claude-opus-5-5`. To lower cost, set `CLAUDE_MODEL=claude-sonnet-5-5`.

Rough usage: scoring ≈ 3–5k tokens per lead, a draft ≈ 6–10k tokens (it includes knowledge-base excerpts).

### 1.5 Facebook (optional)

The app always finds a business's Facebook page from its website. To also pull followers, likes and recent posts automatically you need a Meta app approved for **Page Public Metadata Access** and **Page Public Content Access** (Meta app review). Put its token in `FACEBOOK_ACCESS_TOKEN`.

Without it, open the lead and fill in the Facebook stats by hand under *Facebook stats*; scoring uses whatever you enter. See [Data sources and limits](#4-data-sources-and-limits).

---

## 2. Run locally

```bash
git clone https://github.com/Hamza144M/sahi-lead-agent.git
cd sahi-lead-agent
npm install
cp .env.example .env        # fill in the values from section 1
npx prisma migrate deploy   # creates the tables in Supabase
npm run db:seed             # optional: 3 demo leads to explore the UI
npm run dev                 # http://localhost:3000
```

Remove demo leads later with `npm run db:seed -- --clear`.

## 3. Deploy to Vercel

1. Push to GitHub, then **vercel.com → Add New → Project → import `sahi-lead-agent`**.
2. Add every variable from `.env.example` under **Settings → Environment Variables** (Production + Preview).
   Also add `CRON_SECRET` (any long random string).
3. Deploy. The build runs `prisma generate`. Apply migrations from your machine with `npx prisma migrate deploy` (uses `DIRECT_URL`), or add it to the build command: `prisma migrate deploy && npm run build`.
4. Add the production callback URL to your Google OAuth client (step 1.2).

### Automation (Vercel Cron)

`vercel.json` schedules two jobs (times are UTC; 01:00 UTC = 09:00 Malaysia):

| Job | Schedule | What it does |
| --- | --- | --- |
| `/api/cron/discover` | daily 01:00 UTC | Runs `CRON_SEARCHES_PER_RUN` (default 4) keyword × city searches, rotating through all 54 combinations, least-recently-searched first. |
| `/api/cron/enrich` | daily 01:30 UTC | Analyses and scores `CRON_ENRICH_PER_RUN` (default 15) new leads. |

Both require `CRON_SECRET`. Long-running functions need a Vercel plan that allows up to 300 s (`maxDuration`); on Hobby, lower the batch sizes. Drafting is never scheduled: you click **Prepare drafts** so you stay in control of AI spend and tone.

---

## 4. Data sources and limits

This platform uses official APIs and public websites only.

- **Google Maps**: data comes from the **Google Places API**, not by scraping Google Maps, which Google's terms prohibit. Each query returns at most 60 places, so the agent spreads searches across keywords and cities. Places data may be cached in line with Google's terms; re-run searches to refresh.
- **Business websites**: the agent fetches at most 3 public pages per business (home + contact/about), identifies itself with a User-Agent, and only reads what is publicly published (emails, social links, owner name if stated).
- **Facebook**: data comes from the **Facebook Graph API**. Reading other businesses' pages needs Meta's Page Public Metadata/Content Access approval. The agent does **not** scrape facebook.com. *Messenger Available* is assumed true when the page resolves, since the API doesn't expose that setting.
- **Owner names and emails** are only stored when the business publishes them on its own site.
- **Outreach**: messages are drafts until you approve them, and you send them from your own WhatsApp, email or Messenger. Keep volumes personal and respect opt-outs: Malaysia's PDPA applies to personal data, and WhatsApp/Meta ban accounts that send bulk unsolicited messages.

To add another directory (e.g. a licensed data provider), implement `DiscoverySource` in `src/lib/sources/` and register it in `src/lib/sources/index.ts`.

---

## 5. Project structure

```
prisma/
  schema.prisma          Leads, outreach messages, outreach log, knowledge docs, discovery runs, Auth.js tables
  migrations/            SQL migrations
  seed.ts                Demo data
src/
  auth.ts, auth.config.ts, middleware.ts    Google login + route protection (ALLOWED_EMAILS)
  lib/
    config.ts            Agency profile, target keywords and cities, model, qualification threshold
    sources/             googlePlaces.ts · website.ts · facebook.ts · pluggable DiscoverySource interface
    discovery.ts         Search → upsert → enrich → score pipeline
    scoring.ts           Rule-based baseline + Claude scoring (structured output)
    knowledge.ts         File text extraction, screenshot reading, retrieval for prompts
    messages.ts          Claude outreach writer (always saves as DRAFT)
    filters.ts, export.ts
  app/
    actions.ts           All server actions (each checks the signed-in user)
    (app)/               Dashboard · Find Leads · CRM · Lead detail · Outreach Queue · Knowledge Base
    api/export           CSV / Excel / PDF
    api/cron/*           Scheduled discovery and enrichment
```

### Customising

- **Agency details, offer, services, keywords, cities**: `src/lib/config.ts`.
- **What a "qualified" lead is**: `QUALIFIED_THRESHOLD` in `config.ts`, and weights in `heuristicScores()` in `scoring.ts`.
- **Message style and rules**: the system prompt in `src/lib/messages.ts`.
- **Retrieval**: `retrieveForLead()` in `knowledge.ts` ranks documents by keyword overlap and document type. Swap in pgvector embeddings if the knowledge base grows past a few hundred documents.

## 6. Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Local dev server |
| `npm run build` | Production build (runs `prisma generate`) |
| `npm run typecheck` | TypeScript check |
| `npm run db:migrate` | Create a new migration after editing `schema.prisma` |
| `npm run db:deploy` | Apply migrations (production) |
| `npm run db:seed` | Demo data |

# SAHI Lead Agent

AI lead generation and outreach platform for **SAHI MARKETING AGENCY** (Muhammad Hamza).
It finds air-conditioning service businesses across Malaysia, analyses their online presence, scores them as leads, and prepares personalised outreach drafts that **you approve and send yourself**.

| Step | What the app does |
| --- | --- |
| 1. Find | Searches **OpenStreetMap** (free, no key) or, optionally, Google Places for aircond service, repair, installation, chemical cleaning, HVAC and cooling businesses in KL, Selangor, JB, Penang, Ipoh, Melaka, Shah Alam, Putrajaya and Malaysia-wide. Saves name, phone, website, email, address, city, Maps link and category (plus rating and review count with Google Places). |
| 2. Enrich | Reads each business's own website to find its public email, owner name (when published), official Facebook page and marketing signals (Meta Pixel, Google Analytics, WhatsApp button, mobile-friendly, HTTPS, speed). Pulls Facebook followers, likes, last post and posting frequency via the Graph API when a token with access is configured. |
| 3. Score | Rule-based scoring (free) or Claude (optional) scores Business Health, Facebook Activity, Marketing, Website, Growth Opportunity and an Overall Lead Score (0–100), writes a summary, and lists concrete opportunities. Leads scoring 60+ become **Qualified**. |
| 4. CRM | Every lead has contact details, links, scores, status (new → qualified → contacted → replied → meeting → won/lost), notes, last contact, follow-up date and deal value. |
| 5. Knowledge base | Upload client results, Facebook Ads results, case studies, screenshots, testimonials and campaign reports (PDF, DOCX, TXT, CSV, images). Text is extracted and the best match is quoted in messages. With Claude enabled, screenshots are read automatically; in free mode, type the key numbers next to the screenshot. |
| 6. Messages | Personalised English templates (free) or Claude-written messages (optional) for WhatsApp, email or Messenger. Each mentions the lead's Facebook page, business name, a specific opportunity, the free audit, your experience, a real case study from the knowledge base, and a CTA. It never invents numbers. |
| 7. Queue | Drafts land in an approval queue. You edit, approve or reject. Approved messages open in WhatsApp / your email app / Messenger pre-filled; you press send, then click **I sent it**. Every step is logged. **Nothing is ever sent automatically.** |
| 8. Dashboard | Total leads, qualified, messages prepared/approved, replies, meetings, clients won, revenue, pipeline, leads by city, top leads, follow-ups due. |
| 9. Filters | City, rating, lead score, Facebook activity, website, status, free-text search, sort. |
| 10. Export | CSV, Excel and PDF of the current filtered view. |

Stack: Next.js 15 (App Router) · TypeScript · Tailwind CSS 4 · Prisma 6 · PostgreSQL on Supabase · Auth.js (Google login) · Vercel (+ Vercel Cron) · optional Anthropic Claude.

## Free vs paid

Everything runs **free, with no credit card**, on the free tiers of GitHub, Supabase, Vercel and Google Cloud (login only):

| Part | Free mode (default) | Optional paid upgrade |
| --- | --- | --- |
| Finding leads | OpenStreetMap (Nominatim search, plus Overpass when available) | Google Places API (`GOOGLE_PLACES_API_KEY`): ratings, review counts, more businesses |
| Scoring | Rule-based scores and opportunities | Claude (`ANTHROPIC_API_KEY`): AI analysis |
| Messages | Personalised templates using lead data + your best case study | Claude-written messages |
| Screenshots in knowledge base | Type the numbers in the text box | Read automatically by Claude |

OpenStreetMap has fewer small Malaysian businesses than Google and no star ratings. To fill gaps, add businesses you find on Google Maps or Facebook by hand on **Find Leads → Add a lead manually**, then click **Re-analyse**.

---

## Worldwide search

Type any city, region or country in **Find Leads → Location** (e.g. Dubai, Lahore, Texas, United Kingdom). The free OpenStreetMap search looks the place up first, then searches English words (air conditioning, HVAC, aircon, AC repair…) plus local words for many countries (e.g. تكييف in the Gulf, klima in Germany, climatisation in France). Each lead stores its country, so WhatsApp links work for local numbers anywhere (numbers written with + or 00 always work). The nightly job still rotates through the Malaysian presets. Messages use "aircond" for Malaysia and "AC / air conditioning" elsewhere.

## Your track record in messages

Every WhatsApp draft includes your real Meta ads results (`TRACK_RECORD` in `src/lib/config.ts`: RM66,000+ spent, 2,300+ WhatsApp chats, from RM5 per chat) and a link to the public **/results** page, which shows the Ads Manager screenshots in `public/results/`. WhatsApp links can't carry images, so the page is how prospects see the proof. To update it, change the numbers in `TRACK_RECORD` and replace the images. On Vercel the link uses your production address automatically; elsewhere set `APP_URL`.

## 1. Setup (free, about 30 minutes, no card)

You need free accounts on **GitHub**, **Supabase**, **Vercel** and **Google** (for login only).

### Step 1: Database (Supabase)

1. Go to [supabase.com](https://supabase.com) and sign up with GitHub.
2. Click **New project**. Name it `sahi-lead-agent`, choose a database password (save it), region **Southeast Asia (Singapore)**. Click **Create**.
3. When it's ready, click **Connect** at the top. Under **ORMs → Prisma** (or *Connection string*), copy:
   - the **Transaction pooler** string (port **6543**) → this is `DATABASE_URL`. Add `?pgbouncer=true&connection_limit=5&pool_timeout=20` to the end.
   - the **Session pooler / direct** string (port **5432**) → this is `DIRECT_URL`.
   Replace `[YOUR-PASSWORD]` in both with your database password.

### Step 2: Google login

1. Go to [console.cloud.google.com](https://console.cloud.google.com/) and create a project (no billing needed).
2. **APIs & Services → OAuth consent screen**: choose *External*, fill in the app name and your email, and add your Gmail as a **test user**.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID → Web application**.
4. Under **Authorised redirect URIs** add `https://YOUR-APP.vercel.app/api/auth/callback/google` (you'll know the exact address after Step 4; you can come back and add it) and `http://localhost:3000/api/auth/callback/google`.
5. Copy the **Client ID** → `AUTH_GOOGLE_ID` and **Client secret** → `AUTH_GOOGLE_SECRET`.

### Step 3: Secrets

- `AUTH_SECRET`: any long random text. You can generate one at [generate-secret.vercel.app/32](https://generate-secret.vercel.app/32).
- `ALLOWED_EMAILS`: your Gmail address. Only this account can sign in.
- `CRON_SECRET`: another long random text (for the nightly jobs).

### Step 4: Deploy on Vercel

1. Go to [vercel.com](https://vercel.com), sign up with GitHub (Hobby plan is free).
2. **Add New → Project → Import** your GitHub repo.
3. Open **Environment Variables** and add: `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `ALLOWED_EMAILS`, `CRON_SECRET`.
4. Change **Build Command** to `npx prisma migrate deploy && npm run build` (this creates the database tables).
5. Click **Deploy**. When it finishes, copy your app address (e.g. `https://sahi-lead-agen.vercel.app`) and add `https://…/api/auth/callback/google` to your Google OAuth client (Step 2.4).
6. Open the app, sign in with Google, go to **Knowledge Base** and add your best results, then **Find Leads**.

### Optional upgrades

- **Claude AI** (`ANTHROPIC_API_KEY`, paid per use, from [console.anthropic.com](https://console.anthropic.com/)): AI scoring, AI-written messages, and screenshot reading. Default model `claude-opus-5-5`; set `CLAUDE_MODEL=claude-sonnet-5-5` for lower cost.
- **Google Places** (`GOOGLE_PLACES_API_KEY`, needs a billing account): enable *Places API (New)* in Google Cloud and create a key restricted to it. Adds ratings and review counts. Check [pricing](https://mapsplatform.google.com/pricing/) and set a budget alert.
- **Facebook stats** (`FACEBOOK_ACCESS_TOKEN`): needs a Meta app approved for *Page Public Metadata Access* and *Page Public Content Access*. Without it, the app still finds each Facebook page from the business's website, and you can type followers and posts in on the lead page.

## 2. Run locally

```bash
git clone https://github.com/Hamza144M/sahi-lead-agen.git
cd sahi-lead-agen
npm install
cp .env.example .env        # fill in the values from section 1 (leave optional ones empty)
npx prisma migrate deploy   # creates the tables in Supabase
npm run db:seed             # optional: 3 demo leads to explore the UI
npm run dev                 # http://localhost:3000
```

Remove demo leads later with `npm run db:seed -- --clear`.

## 3. Scheduled jobs

Deployment steps are in [Step 4](#step-4-deploy-on-vercel) above.

### Automation (Vercel Cron)

`vercel.json` schedules two jobs (times are UTC; 01:00 UTC = 09:00 Malaysia):

| Job | Schedule | What it does |
| --- | --- | --- |
| `/api/cron/discover` | daily 01:00 UTC | Runs `CRON_SEARCHES_PER_RUN` (default 4) keyword × city searches on OpenStreetMap (or Google Places if its key is set), rotating through all 54 combinations, least-recently-searched first, with a pause between searches. |
| `/api/cron/enrich` | daily 01:30 UTC | Analyses and scores `CRON_ENRICH_PER_RUN` (default 15) new leads. |

Both require `CRON_SECRET`. The free Hobby plan allows these daily jobs; if a run times out, lower `CRON_SEARCHES_PER_RUN` and `CRON_ENRICH_PER_RUN`. Drafting is never scheduled: you click **Prepare drafts** so you stay in control of AI spend and tone.

---

## 4. Data sources and limits

This platform uses official APIs, open data and public websites only.

- **OpenStreetMap** (default): open data used under the [ODbL licence](https://www.openstreetmap.org/copyright) (© OpenStreetMap contributors). Each search makes about 6 small name searches ("aircond", "aircon", "hvac", "penghawa dingin"…) on **Nominatim**, OpenStreetMap's own search service, spaced over 1 second apart and with an identifying User-Agent, per the [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/). At the same time it sends one light query to a public **Overpass** server to catch businesses tagged as HVAC contractors. Overpass servers are often overloaded, so if they fail the Nominatim results are still saved; the search only errors when both services are down. `NOMINATIM_URL` and `OVERPASS_URL` can point at your own servers.

- **Google Maps** (optional): data comes from the **Google Places API**, not by scraping Google Maps, which Google's terms prohibit. Each query returns at most 60 places, so the agent spreads searches across keywords and cities. Places data may be cached in line with Google's terms; re-run searches to refresh.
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
    sources/             openStreetMap.ts (free default) · googlePlaces.ts · website.ts · facebook.ts · pluggable DiscoverySource
    discovery.ts         Search → upsert → enrich → score pipeline
    scoring.ts           Rule-based scores and opportunities; Claude scoring when a key is set
    knowledge.ts         File text extraction, screenshot reading, retrieval for prompts
    messages.ts          Template drafts (free) or Claude drafts; always saved as DRAFT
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

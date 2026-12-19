# befound ads (internal)

befound's internal tool at **ads.befoundglobal.com** for running the company's own Google Ads and Meta Ads: strategy, leads CRM, content studio, campaign launches, results and an advisor. Team login only, hidden from search engines. Everything lives in one company workspace (name from `COMPANY_NAME`).

## Roadmap
1. **Strategy brief**: 5-step brief wizard with autosave and validation.
2. **Strategy engine** (done): website scan + brief → campaign blueprint (Google and Meta) with Claude, generated automatically after each brief.
3. **Leads CRM** (done): team logins, lead pipeline, notes, lead capture link.
4. **Content studio** (done): brand kit, Instagram/Facebook profile audit, ad creatives (Meta + Google copy, visual briefs, image prompts, reel scripts), organic content calendar, library with approval.
5. **Campaign manager** (done, needs API keys): the company's Google Ads and Meta accounts (set in Vercel, or Connect once), launch plan built from the blueprint with pre-flight checks, push campaigns **paused** after a confirm step, 30-day results with CPL, launch history. Meta and Google lead form leads sync into the CRM.
6. **Advisor** (done): reads brief, targets, CRM pipeline, ad results and content, and writes a 30-day improvement plan.

## Pages
- `/` goes to `/app`, which opens the company workspace (log in first)
- `/start` strategy brief (fields in `src/lib/intake.ts`); submitting it becomes the company's current strategy
- `/b/<id>` the generated campaign strategy, with regenerate
- `GET /api/blueprint/<id>` status; `POST` regenerates (logged-in team only)
- `POST /api/intake` stores a brief (logged-in team only)

## CRM pages
- `/signup` (team emails only), `/login`
- `/app/<workspace>/leads` board and list, filters, add lead
- `/app/<workspace>/leads/<lead>` details, stage, notes timeline
- `/app/<workspace>/settings` capture link, HTML form snippet, Google lead form webhook, team list
- `/app/<workspace>/content` content studio; `/content/brand` brand kit; `/content/<item>` generated item
- `POST /api/capture/<ingest token>` public lead capture (JSON or form post; `_redirect`, `_gotcha` honeypot)

## Campaign manager and advisor
- `/app/<workspace>/ads` connect accounts, launch plan, push (paused), results, history
- `/app/<workspace>/advisor` improvement plan
- `GET /api/oauth/{google|meta}/start?ws=<id>` and `/api/oauth/{google|meta}/callback` sign-in (signed state, tokens AES-256-GCM encrypted in Postgres)
- `GET|POST /api/webhooks/meta` Meta lead form webhook (Page `leadgen` field, signature checked with `META_APP_SECRET`)
- `POST /api/webhooks/google-leads/<capture token>` Google Ads lead form webhook (key = the same token, shown in Settings)

What gets pushed:
- **Google Ads (API v26)**: Search campaigns only, in one atomic `googleAds:mutate`: budget, campaign (PAUSED, maximise conversions or clicks), locations, languages, negative keywords, ad groups, keywords, one responsive search ad per ad group. Performance Max / Demand Gen / Shopping need image and video assets and are listed as "build in Google Ads".
- **Meta (Marketing API v26.0)**: campaigns (PAUSED) and ad sets (PAUSED, budget, location, age, gender, interests or Advantage+ audience; lead campaigns use an instant form on the chosen Page). Ads themselves are finished in Ads Manager because they need the client's images or videos.

Code: `src/lib/ads/google.ts`, `meta.ts` (API clients), `plan.ts` (blueprint to plan + checks), `launch.ts` (push + results), `connections.ts` (DB), `leadsync.ts` (lead forms), `src/lib/advisor.ts`.

## Environment
| Variable | Needed for | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | everything | Postgres (Neon via the Vercel Marketplace). Without it, local dev uses PGlite in `.data/`. Tables are created automatically. |
| `BLOB_READ_WRITE_TOKEN` | strategy briefs | Vercel Blob store (private). Set automatically when a Blob store is connected. |
| `TEAM_EMAILS` | login | Comma-separated emails allowed to sign up and log in. Removing an email locks that person out. If empty, only the first account can be created. (`AGENCY_EMAILS` still works as the old name.) |
| `COMPANY_NAME`, `COMPANY_WEBSITE` | workspace | The company the tool runs ads for, shown everywhere. |
| `PRIVACY_POLICY_URL` | optional | Privacy page linked on Facebook/Instagram lead forms. Default: `<COMPANY_WEBSITE>/privacy-policy`, editable per ad. |
| `ANTHROPIC_API_KEY` | strategy, content, advisor | Claude API key (model `claude-opus-5-5`). |
| `APP_URL` | sign-in links, webhooks | `https://ads.befoundglobal.com` |
| `TOKEN_ENCRYPTION_KEY` | Google sign-in | Random string, 32+ characters (`openssl rand -base64 48`). Encrypts stored tokens and signs sign-in links. |
| `GOOGLE_ADS_CLIENT_ID`, `GOOGLE_ADS_CLIENT_SECRET` | Google Ads | OAuth client from Google Cloud console (Web application, redirect `APP_URL/api/oauth/google/callback`). |
| `GOOGLE_ADS_DEVELOPER_TOKEN` | Google Ads | Optional. Since Sept 2026 access comes from the Cloud project of the OAuth client (enable the Google Ads API there and apply for Basic access on its overview page). |
| `GOOGLE_ADS_LOGIN_CUSTOMER_ID` | Google Ads (optional) | Manager account ID, if the ad account sits under one. |
| `GOOGLE_ADS_CUSTOMER_ID` + `GOOGLE_ADS_REFRESH_TOKEN` | Google Ads (optional) | Pin the company's account in settings instead of clicking Connect. Without them, click Connect on the Campaigns page once. Optional: `GOOGLE_ADS_ACCOUNT_NAME`, `GOOGLE_ADS_CURRENCY`. |
| `META_SYSTEM_USER_TOKEN` | Meta | Business Settings > Users > System users > Generate token (permissions `ads_management`, `ads_read`, `business_management`, `pages_show_list`, `pages_read_engagement`, `pages_manage_ads`, `leads_retrieval`). Assign the ad account and Page to the system user. Own assets don't need Meta app review. |
| `META_AD_ACCOUNT_ID`, `META_PAGE_ID` | Meta | The company's ad account (`act_...`) and Facebook Page. Optional: `META_AD_ACCOUNT_NAME`, `META_PAGE_NAME`, `META_CURRENCY`. |
| `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN` | Meta lead sync | App secret checks webhook signatures; the verify token is any string you also enter in the app's Webhooks settings (Page, `leadgen`, callback `APP_URL/api/webhooks/meta`). |
| `META_APP_ID` | Meta (optional) | Only for the sign-in flow, if you don't use a System User token. |
| `RESEND_API_KEY` | alerts | From resend.com. Turns on the new-lead email alert and the Monday digest. |
| `ALERT_EMAILS` | alerts | Who gets alerts and the digest (comma-separated). Defaults to everyone on `TEAM_EMAILS`. |
| `ALERT_FROM` | alerts | Sender, e.g. `befound ads <alerts@befoundglobal.com>` once the domain is verified in Resend. Defaults to `onboarding@resend.dev`, which only delivers to the Resend account's own email. |
| `CRON_SECRET` | schedule | Any long random string. Vercel sends it to `/api/cron/daily` (05:00 UTC daily, see `vercel.json`). On Mondays the job writes a fresh Advisor plan and emails the digest. `?run=plan` or `?run=digest` runs one part now. |

Until the Google or Meta values are set, the Campaigns page shows "not switched on yet" for that platform and everything else works.

For testing against stand-in servers, `GOOGLE_ADS_API_BASE`, `GOOGLE_OAUTH_AUTH_URL`, `GOOGLE_OAUTH_TOKEN_URL`, `META_GRAPH_BASE`, `META_DIALOG_BASE` and `RESEND_API_BASE` override the API hosts.

## Develop
```bash
npm install
npm run dev
```

## Internal tool (since 2026-12-16)
Changed from a client-facing product to befound's own tool: no public landing page or sign-up, team emails only, one company workspace, search engines blocked (`robots.txt` and `noindex`). The public lead capture endpoint and the ad platform webhooks stay public because websites and Meta/Google call them.

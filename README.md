# befound ads portal

Client-facing portal for **ads.befoundglobal.com**. A client fills in a guided campaign brief; the befound team reviews it and (in later steps) the portal turns it into Google Ads and Meta Ads campaigns.

## Roadmap
1. **Portal and intake** (this release): landing page, 5-step brief wizard with autosave, validation, team view of briefs.
2. **Strategy engine** (done): website scan + brief → campaign blueprint (Google and Meta) with Claude, generated automatically after each brief.
3. **Workspaces + leads CRM** (done): logins per company, agency view, lead pipeline, notes, lead capture link.
4. **Content studio** (done): brand kit, Instagram/Facebook profile audit, ad creatives (Meta + Google copy, visual briefs, image prompts, reel scripts), organic content calendar, library with approval.
5. **Campaign manager** (done, needs API keys): connect Google Ads and Meta by OAuth, launch plan built from the blueprint with pre-flight checks, push campaigns **paused** after a confirm step, 30-day results with CPL, launch history. Meta and Google lead form leads sync into the CRM.
6. **Advisor** (done): reads brief, targets, CRM pipeline, ad results and content, and writes a 30-day improvement plan.

## Pages
- `/` landing page
- `/start` campaign brief wizard (fields defined in `src/lib/intake.ts`)
- `/admin?key=ADMIN_KEY` team view of submitted briefs, with blueprint links and regenerate
- `/b/<id>` client-facing campaign blueprint (add `?key=ADMIN_KEY` for team controls)
- `GET /api/blueprint/<id>` blueprint status; `POST` with `x-admin-key` header regenerates
- `POST /api/intake` validates and stores a brief

## CRM pages
- `/signup`, `/login`
- `/app` workspaces (agency users see every client)
- `/app/<workspace>/leads` board and list, filters, add lead
- `/app/<workspace>/leads/<lead>` details, stage, notes timeline
- `/app/<workspace>/settings` capture link, HTML form snippet, people with access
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
| `BLOB_READ_WRITE_TOKEN` | briefs | Vercel Blob store (private). Set automatically when a Blob store is connected. |
| `ADMIN_KEY` | team view | Secret for `/admin`. |
| `AGENCY_EMAILS` | team access | Comma-separated befound staff emails; they see every client. |
| `ANTHROPIC_API_KEY` | blueprint, content, advisor | Claude API key (model `claude-opus-5-5`). |
| `APP_URL` | ad sign-in | Public base URL, e.g. `https://ads.befoundglobal.com`. Used for OAuth redirect URLs. |
| `TOKEN_ENCRYPTION_KEY` | ad sign-in | Random string, 32+ characters. Encrypts ad platform tokens and signs OAuth state. Generate with `openssl rand -base64 48`. |
| `GOOGLE_ADS_CLIENT_ID`, `GOOGLE_ADS_CLIENT_SECRET` | Google Ads | OAuth client (Google Cloud console, Web application). Redirect URI: `APP_URL/api/oauth/google/callback`. |
| `GOOGLE_ADS_DEVELOPER_TOKEN` | Google Ads | From the Google Ads manager account, API Center. Needs Basic access to work on real accounts. |
| `GOOGLE_ADS_LOGIN_CUSTOMER_ID` | Google Ads (optional) | befound's manager account ID, when client accounts are linked under it. |
| `META_APP_ID`, `META_APP_SECRET` | Meta | Meta app (Business type) with Marketing API and Facebook Login for Business. Redirect URI: `APP_URL/api/oauth/meta/callback`. Needs app review for `ads_management`, `ads_read`, `business_management`, `pages_show_list`, `pages_read_engagement`, `pages_manage_ads`, `leads_retrieval`. |
| `META_WEBHOOK_VERIFY_TOKEN` | Meta lead sync | Any random string; enter the same one in the Meta app's Webhooks settings (Page object, `leadgen` field, callback `APP_URL/api/webhooks/meta`). |

Until the Google or Meta keys are set, the Campaigns page shows "not switched on yet" for that platform and everything else works.

For testing against stand-in servers, `GOOGLE_ADS_API_BASE`, `GOOGLE_OAUTH_AUTH_URL`, `GOOGLE_OAUTH_TOKEN_URL`, `META_GRAPH_BASE` and `META_DIALOG_BASE` override the API hosts.

## Develop
```bash
npm install
npm run dev
```

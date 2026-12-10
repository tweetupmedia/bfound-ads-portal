# befound ads portal

Client-facing portal for **ads.bfoundglobal.com**. A client fills in a guided campaign brief; the bfound team reviews it and (in later steps) the portal turns it into Google Ads and Meta Ads campaigns.

## Roadmap
1. **Portal and intake** (this release): landing page, 5-step brief wizard with autosave, validation, team view of briefs.
2. **Strategy engine** (done): website scan + brief → campaign blueprint (Google and Meta) with Claude, generated automatically after each brief.
3. **Workspaces + leads CRM** (done): logins per company, agency view, lead pipeline, notes, lead capture link.
4. **Content studio** (done): brand kit, Instagram/Facebook profile audit, ad creatives (Meta + Google copy, visual briefs, image prompts, reel scripts), organic content calendar, library with approval.
5. Connect ad accounts and push campaigns in paused for approval; Meta/Google lead form sync.
6. Results dashboard + advisor: leads, CPL, ROAS vs targets, weekly improvement plan.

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

## Environment
| Variable | Purpose |
| --- | --- |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob store for briefs (set automatically when a Blob store is connected). Without it, briefs are kept in memory (dev only). |
| `ADMIN_KEY` | Secret for the `/admin` team view. |
| `DATABASE_URL` | Postgres connection string (Neon via the Vercel Marketplace). Without it, local dev uses an embedded PGlite database in `.data/`. Tables are created automatically. |
| `AGENCY_EMAILS` | Comma-separated emails of befound team members. They see every client workspace. |
| `ANTHROPIC_API_KEY` | Claude API key used by the strategy engine (`src/lib/strategy.ts`, model `claude-opus-5-5`). |

## Develop
```bash
npm install
npm run dev
```

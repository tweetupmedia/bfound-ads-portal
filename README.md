# befound ads portal

Client-facing portal for **ads.bfoundglobal.com**. A client fills in a guided campaign brief; the bfound team reviews it and (in later steps) the portal turns it into Google Ads and Meta Ads campaigns.

## Roadmap
1. **Portal and intake** (this release): landing page, 5-step brief wizard with autosave, validation, team view of briefs.
2. Strategy engine: website scan + brief → campaign blueprint (Google and Meta).
3. Connect ad accounts and push campaigns in paused for approval.
4. Results dashboard: leads, CPL, ROAS vs targets.

## Pages
- `/` landing page
- `/start` campaign brief wizard (fields defined in `src/lib/intake.ts`)
- `/admin?key=ADMIN_KEY` team view of submitted briefs
- `POST /api/intake` validates and stores a brief

## Environment
| Variable | Purpose |
| --- | --- |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob store for briefs (set automatically when a Blob store is connected). Without it, briefs are kept in memory (dev only). |
| `ADMIN_KEY` | Secret for the `/admin` team view. |

## Develop
```bash
npm install
npm run dev
```

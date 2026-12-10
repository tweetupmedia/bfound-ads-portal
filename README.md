# befound ads portal

Client-facing portal for **ads.bfoundglobal.com**. A client fills in a guided campaign brief; the bfound team reviews it and (in later steps) the portal turns it into Google Ads and Meta Ads campaigns.

## Roadmap
1. **Portal and intake** (this release): landing page, 5-step brief wizard with autosave, validation, team view of briefs.
2. **Strategy engine** (done): website scan + brief → campaign blueprint (Google and Meta) with Claude, generated automatically after each brief.
3. Connect ad accounts and push campaigns in paused for approval.
4. Results dashboard: leads, CPL, ROAS vs targets.

## Pages
- `/` landing page
- `/start` campaign brief wizard (fields defined in `src/lib/intake.ts`)
- `/admin?key=ADMIN_KEY` team view of submitted briefs, with blueprint links and regenerate
- `/b/<id>` client-facing campaign blueprint (add `?key=ADMIN_KEY` for team controls)
- `GET /api/blueprint/<id>` blueprint status; `POST` with `x-admin-key` header regenerates
- `POST /api/intake` validates and stores a brief

## Environment
| Variable | Purpose |
| --- | --- |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob store for briefs (set automatically when a Blob store is connected). Without it, briefs are kept in memory (dev only). |
| `ADMIN_KEY` | Secret for the `/admin` team view. |
| `ANTHROPIC_API_KEY` | Claude API key used by the strategy engine (`src/lib/strategy.ts`, model `claude-opus-5-5`). |

## Develop
```bash
npm install
npm run dev
```

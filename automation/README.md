# StateWatch automation

A separate backend for the parts a static site cannot do: watching feeds, tracking changes, drafting posts, human approval and Facebook publishing. It is a Cloudflare Worker with a Cron Trigger and a D1 database. The public site and the Desk are unchanged.

## What it does
1. **Ingest** (cron, every 2 minutes): fetches the VicEmergency feed, normalises it (`src/normalize.js`).
2. **Change tracking** (`src/diff.js`): new, upgraded, lowered, resolved and dropped incidents. Every change is stored in `history`.
3. **Drafts** (`src/draft.js`): post text built from feed facts only, with a safety line, a "Checked" time and the CC BY 3.0 AU credit. Optional plain-English rewrite with Claude if `ANTHROPIC_API_KEY` is set; it is discarded unless every fact survives.
4. **Approval**: nothing is posted automatically. A person approves, then publishes, from `/admin`. Urgent (Watch and Act, Emergency Warning) drafts sort first.
5. **Publishing** (`src/facebook.js`): official Meta Graph API. **Dry run is the default.**
6. **Public data**: `GET /public/incidents` (current incidents with attribution) for a future map or the website.

## Safety defaults
- `INCIDENTS_ENABLED="false"`: no polling until VicEmergency third-party use is confirmed and the licence terms (attribution, last-updated time, no logos) are met.
- `DRY_RUN="true"`: Facebook calls are logged, not sent.
- A kill switch in `/admin` stops all publishing.
- An empty feed while incidents are open is treated as an outage, so nothing is wrongly marked as ended.
- Drafts are deduplicated; a draft can only be published once.

## Deploy (you do this; the build sandbox cannot reach Cloudflare)
```
cd automation
npx wrangler d1 create statewatch          # copy the database_id into wrangler.toml
npx wrangler d1 execute statewatch --remote --file=schema.sql
npx wrangler secret put ADMIN_KEY          # long random value; never share it
npx wrangler deploy
```
Then open `https://statewatch-automation.<your-subdomain>.workers.dev/admin`.

To go live, in this order: confirm feed terms, set `INCIDENTS_URL` to the feed you are licensed to use, set `INCIDENTS_ENABLED="true"`, watch drafts for a few days in dry run, then add `FB_PAGE_ID` and `FB_PAGE_TOKEN` (secrets) and set `DRY_RUN="false"`.

## Meta setup
Create a Meta app, add the Pages API, generate a long-lived Page access token with `pages_manage_posts`, and note the Page ID. Posting may need Meta app review.

## Tests
`npm test` (Node 22+). Covers parsing, change detection, drafting, the polish guard, ingest, the empty-feed guard, Facebook dry run and live, and the API (auth, approval, kill switch, double publish).

## Not built yet
Map page, additional sources (BoM, VicTraffic, SES, EPA), scheduled digests, multi-user logins (one shared admin key for now), and AI image cards.

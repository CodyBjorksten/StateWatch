# Reader comments: setup (about 10 minutes, free)

GitHub Pages cannot receive form submissions, so reader questions go to a tiny free service on Cloudflare.
Until you do this, the "Ask a question" button on live coverage opens an email to media@statewatchvictoria.com instead.

1. Create a free account at https://dash.cloudflare.com.
2. Left menu: **Storage & Databases → KV → Create a namespace**. Name it `statewatch-comments`.
3. Left menu: **Compute (Workers) → Create → Create Worker**. Name it `statewatch-comments`, click **Deploy**, then **Edit code**.
4. Delete everything in the editor, paste the whole of `worker/comments-worker.js`, click **Deploy**.
5. Open the Worker → **Settings → Bindings → Add → KV namespace**. Variable name: `COMMENTS`. Pick `statewatch-comments`. Save.
6. **Settings → Variables and Secrets → Add**:
   - Type **Secret**, name `STAFF_KEY`, value: a long random password only your staff know.
   - Type **Text**, name `ALLOW_ORIGIN`, value: `https://statewatchvictoria.com,https://www.statewatchvictoria.com`
   Deploy again if asked.
7. Copy the Worker address (looks like `https://statewatch-comments.yourname.workers.dev`).
8. In `assets/config.js` set `commentsApi: 'https://statewatch-comments.yourname.workers.dev'` and commit to `main`.
9. In the Desk, open the **Comments** tab and paste the `STAFF_KEY` once per browser session.

Notes
- Comments are private. Readers never see them; staff answer by posting a reply in the live coverage (the question is quoted).
- Each person can send one comment a minute. Comments are deleted automatically after 30 days.
- The free plan allows far more than a small newsroom needs.

# Contact form: email delivery (about 10 minutes, free)

The Contact page sends each message to the Media Team, General Support or Executive Team inbox through the same Worker.
The Worker sends the email through Resend (free: 3,000 emails a month).

1. Create a free account at https://resend.com.
2. **Domains → Add domain** → `statewatchvictoria.com`. Resend shows a few DNS records. Add them where your domain's DNS is managed, then click **Verify**. (This is what lets the email come from your own domain.)
3. **API Keys → Create API key** (permission: Sending access). Copy it.
4. In Cloudflare, open the Worker → **Settings → Variables and Secrets**:
   - Type **Secret**, name `RESEND_API_KEY`, value: the key from step 3.
   - Type **Text**, name `MAIL_FROM`, value: `StateWatch Website <website@statewatchvictoria.com>`
5. **Deploy** the new `comments-worker.js` code (paste it over the old code in **Edit code**, then Deploy).
6. Test: send yourself a message from the Contact page for each team.

Where messages go is set inside the Worker (`TEAMS`), not on the website, so the addresses are not exposed to bots.
Every message is also kept for 30 days in the KV store as a backup.


# Visitor analytics (Desk > Analytics, executive only)

The website counts visits without cookies and without keeping anyone's IP address. The numbers are stored in the same KV store and are only readable through the Desk's **Analytics** tab, which needs the executive email and password.

1. Paste the new `worker/comments-worker.js` into the Worker (**Edit code**) and **Deploy**.
2. Worker → **Settings → Variables and Secrets → Add**:
   - Type **Secret**, name `ANALYTICS_PASSWORD`, value: a long password that only you know (a few random words works well). Do not share it with anyone, including in chat.
   - Optional, type **Text**, name `ANALYTICS_USER`, value: the login email. It defaults to `cb@statewatchvictoria.com`.
   - Optional, type **Secret**, name `STATS_SALT`, value: any random text (makes the daily visitor codes harder to guess).
3. Deploy again. Open the Desk → **Analytics** and sign in. The session lasts 8 hours and is kept only in that browser tab.
4. To change the password, edit the secret. Everyone is signed out immediately. After 5 wrong attempts a person is locked out for 15 minutes.

What is counted: page views, visitors (a one-way daily code, so nobody can be followed from one day to the next), time on page, how far people scroll, where they came from, country, state and city (from Cloudflare, not stored per person), device, browser, and a few actions (search, menu, copied links, contact messages sent). Bots are ignored, "Do Not Track" is respected, and staff signed in to the Desk are not counted.

Limits on the free Cloudflare plan: KV allows about 1,000 writes a day and each page view uses up to 2. That covers roughly 500 page views a day. If the site gets busier, upgrade the Workers plan (about US$5 a month), which raises this to millions. Numbers are also slightly approximate if several people load pages in the very same instant.

## Travel status (PTV Timetable API)

The Transport page shows live departures and current disruptions from Public Transport Victoria's Timetable API (v3).
Add two **secrets** to the Worker: `PTV_DEVID` (your developer ID) and `PTV_KEY` (your API key), then Deploy.
Until both exist the endpoints answer 503 and the panel stays hidden on the site. Check: `<worker url>/ptv/disruptions` opened directly says `forbidden` (only the site's own pages are allowed).
Responses are cached (departures 15s, disruptions 90s) so traffic does not use up the key's quota or KV writes.
The page carries the required attribution: "Licensed from Public Transport Victoria under a Creative Commons Attribution 4.0 International Licence."

## Live incidents

`GET /incidents` reads Victoria's public incident feed (`https://data.emergency.vic.gov.au/Show?pageId=getIncidentJSON`, override with the optional text variable `INCIDENTS_URL`), strips markup, caches it for 60 seconds and serves it to the Incidents page. No key is needed. If the feed cannot be read, the panel hides itself rather than claim there are no incidents.

## Fast live coverage delivery

`GET /live?ch=general` (public, read-only) serves the live coverage held in KV (`live:general`).
`POST /live/save` (staff key) stores it. The Desk calls this after every live post, edit or pin, once the
staff key has been entered in the Desk's Reader questions tab. Readers fetch from here first and from GitHub
only once a minute; whichever copy is newer is shown. If the Worker is unreachable the site falls back to GitHub.
Redeploy the Worker (Deploy, not "Save version") after updating it. No new secrets or bindings are needed.

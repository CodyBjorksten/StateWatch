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

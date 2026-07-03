# Music Discovery: Qobuz follows → new-release email

Watches the artists and labels you follow on Qobuz, dedups new releases against
MusicBrainz, and emails you a digest of "Play on Qobuz" links. No server: it runs
as a GitHub Actions cron and keeps its state in the repo.

## How it works

1. **Auth** - logs into the unofficial Qobuz API using your subscription
   credentials. Only `app_id` + a user auth token are needed (scraped from the
   web player); no request signing, because the email links are just album pages.
2. **Follows** - pulls your followed **artists** via `favorite/getUserFavorites`.
   **Labels are not exposed by that API**, so they are curated by hand in
   [`data/labels.json`](data/labels.json).
3. **Candidates** - fetches each artist's/label's recent albums and keeps those
   released within `LOOKBACK_DAYS` (plus a 2-week pre-order window).
4. **Dedup** - resolves each album to a MusicBrainz **release-group** (by UPC,
   then by artist+title), collapsing editions and albums that surface from more
   than one follow. Rate-limited to 1 req/sec, cached in `data/mb-cache.json`.
5. **Notify** - anything not already in `data/seen.json` goes into a Resend email
   from your domain. New releases are then recorded so they never notify twice.

## Setup

```bash
npm install
cp .env.example .env   # fill in the values
```

### First run (seed, no email)

Records everything currently in your follows as "seen" so you do not get blasted
with the back catalog:

```bash
npm run seed
```

### Normal run

```bash
npm run dry     # full pipeline, prints the digest instead of sending
npm start       # sends the digest via Resend
```

## Labels

Qobuz's favorites API does not return followed labels. To watch a label, open its
page on Qobuz, grab the numeric id from the URL (`.../label/<name>/<ID>`), and add
it to `data/labels.json`:

```json
[{ "id": 12345, "name": "Ninja Tune" }]
```

## GitHub Actions

The workflow in [`.github/workflows/new-releases.yml`](.github/workflows/new-releases.yml)
runs daily and commits updated state back to the repo.

Add these repo **secrets**: `QOBUZ_EMAIL`, `QOBUZ_PASSWORD`, `QOBUZ_APP_ID`
(optional), `RESEND_API_KEY`, `DIGEST_FROM`, `DIGEST_TO`. Optionally set a
`LOOKBACK_DAYS` repo **variable**. Verify your sending domain in Resend first.

Trigger `workflow_dispatch` with **seed_only** checked for the initial seed run.

## Notes

- Uses the **unofficial** Qobuz API; endpoints can change without warning.
- MusicBrainz requires a descriptive User-Agent and 1 req/sec; both are handled.

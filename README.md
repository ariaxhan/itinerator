# Itinerator

React travel quiz and browser-based AI itinerary generation, with a device library and a Cloudflare account-storage implementation.

Decision and scope: [docs/DECISION-115.md](docs/DECISION-115.md).

## Preview

- Codex concept: [docs/mockups/codex-dashboard.png](docs/mockups/codex-dashboard.png), generated before implementation.
- Interactive standalone mockup: [docs/mockups/codex.html](docs/mockups/codex.html), served over HTTP with repository-relative assets.
- React demo routes: `/mockup/codex` (Codex) and `/mockup/claude` (Claude, map-first Atlas); production library: `/dashboard`.
- Sample trips are explicitly marked and never written to account storage.

## Account architecture

Email + password accounts run entirely on Cloudflare: the Pages Function `functions/account/[[path]].js` runs `worker/index.mjs`, which stores users (PBKDF2-SHA256 hashes), sessions (SHA-256 of a random token, HttpOnly Secure cookie, 30 days) and itineraries in D1 `itinerator-accounts` (binding `DB` in `itinerator-react/wrangler.toml`). Every itinerary query is scoped to the signed-in user. Non-GET requests must be same-origin. Old Firebase accounts did not migrate.

Guest history retains its original `itinerator:quiz:` browser keys. Every generated guest itinerary appears in the device library. Signed-in users choose individual trips to sync; signing in never silently uploads guest history from a shared device. Account trips can reopen on another device after deployment. AI-generated coordinates are unverified; missing coordinates never hide a trip.

## Checks

`npm test` runs dependency-free Worker/identity/library tests, including real SQLite queries through a D1-shaped test adapter. It does not test Cloudflare's live D1 runtime.

Frontend commands, from `itinerator-react`: `npm install`, `CI=true npm run build`, `CI=true npm test -- --watchAll=false`. The inherited `App.test.js` still expects CRA's removed “learn react” link; that stale baseline test has not been rewritten to manufacture a pass.

## Deploy

Push to `main`; Cloudflare Pages (`itinerator`, root `itinerator-react`) builds and deploys. Schema changes: add a file under `worker/migrations/`, then `npx wrangler d1 migrations apply itinerator-accounts --remote` from `itinerator-react`.

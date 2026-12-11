# Itinerator — decision 115

## Authority
User request in this Codex session, 2026-12-10 (verbatim):
> Build the Itinerator decision from muse-asks 115. Find the Itinerator repo. It is likely at VaultsInternal CodingVault itinerator on this Studio, or GitHub ariaxhan itinerator. Clone it there if absent. Delete Firebase auth and data paths. Replace with Cloudflare based auth using Workers and D1 or R2 as appropriate. Never invent credentials. Use the Studio keychain where a token is needed. Build a dashboard showing all generated itineraries plus a map with pinned locations. Clicking an entry opens it. Build the Codex mockup first. Do not message Aria. Final report states what was deleted, what auth was built, dashboard preview or URL, and what remains including the separate Claude mockup.

First-party decision: https://github.com/ariaxhan/muse-asks/issues/115#issuecomment-7581329104
> Owner decision: delete firebase, build a cloudflare based auth instead. make itineraries visible use codex and claude to both create mock ups for the dashboard with all the user’s generated itineraries and a map with the locations pinned, opening each entry once clicked.

## Interpretation and acceptance
Keep the existing React quiz, local generation and PDF flow. Replace dead Firebase account paths with Cloudflare-hosted email + password authentication (Pages Function + D1 sessions), a Worker API and private D1 itinerary records. Show every generated browser itinerary; authenticated users can explicitly import them into their account. List and map entries open the selected itinerary. Demo data must never become account data.

Done requires source landed in ariaxhan/itinerator main, deployed dashboard, real sign-in, cross-account isolation, saved itinerary reopened on another device, rendered mobile/tablet/desktop verification. A local implementation or closed decision issue is not delivery.

## Failures-first research and choices
- Current local directory was an empty ignored shell, not an Itinerator checkout. GitHub main source recovered through the GitHub connector; shell GitHub network access failed. A temporary clone was rejected by the source-safety hook. Existing .env preserved without reading its contents.
- Firebase handles Home, Login, SignUp, Profile and Results account saving; public quiz persistence already uses localStorage. Remove all runtime SDK references and Firebase deployment/function/rules files. Historical repository copies also contain Firebase and .env artifacts; remove those through the delivery patch, without reading credentials. Do not claim remote resources or historical commits were erased.
- Cloudflare Access handles email one-time-code authentication and its cookies. Worker independently verifies the signed JWT, fixed issuer, application audience, expiry and not-before. Identity comes only from the verified subject. Never trust a client user ID or email header.
- D1 fits relational ownership plus bounded Markdown/quiz JSON. R2 adds no value for current text records. No password database, email sender, OAuth secret or invented token.
- Alternative: custom passwords/sessions add credential lifecycle and recovery. Alternative: external OAuth requires provider credentials. Access is the smallest managed Cloudflare authentication boundary.
- Protect /account/* at the edge; keep quiz, demo and local library public. Fetch without following auth redirects; use full-page /account/login navigation for sign-in. All writes require matching Origin and JSON content type. Fail closed when auth configuration or D1 is absent.
- Store generated itineraries locally first. Account import is explicit: automatically uploading all guest history on a shared device could disclose someone else's trips.
- Maps use public OpenStreetMap raster tiles with attribution and no Google credential. Coordinates are model-generated and unverified; reject nonfinite/out-of-range values and label this limitation. Missing coordinates never hide the itinerary.
- Codex visual direction: calm cartographic journal, serif headings, forest-green selection, flat list and map. The complete visual concept was generated before implementation at docs/mockups/codex-dashboard.png. Claude mockup (Dec 11): map-first "Atlas" at /mockup/claude.

## Official references
- https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/
- https://developers.cloudflare.com/d1/worker-api/prepared-statements/
- https://operations.osmfoundation.org/policies/tiles/

## Migration and rollback
No production database is modified by local work. Unreachable Firebase user data is not imported; users will authenticate anew. Preserve browser records under itinerator:quiz:. D1 schema migration is additive and idempotent. Before any remote migration, create a D1 export and record its path in the release receipt. Rollback: restore the previous Pages deployment and Worker version; retain D1 for recovery. Never restore dead Firebase buttons as a working-account claim.


## Amendment 2026-12-11

Cloudflare Access was not provisionable: the available API token has no Zero Trust organization permission and the account has no Access apps. Auth was rebuilt as email + password on the same Pages Function, with users and sessions in D1 `itinerator-accounts`. The Access JWT design above is superseded.

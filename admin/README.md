# VoiceFlow Desk private dashboard

Owner dashboard for the existing GitHub Pages site. The Python app continues to
work without an account or this service. Code can be public; API keys, JWTs,
real submissions and exported emails must stay out of Git.

## Implemented

- Cloudflare Web Analytics: estimated visits, page views, daily activity, popular
  pages and referrers. Queries restrict both the hostname and `/VoiceFlow` path;
  the portfolio and other projects on the same GitHub hostname are excluded.
- Tally: completed email requests, platforms, distinct submitted addresses,
  pagination, email search and CSV export. Requests are not completed downloads,
  verified email ownership, marketing consent or app installations.
- Today, last 7 days, last 30 days, and custom ranges of up to 31 UTC calendar days.
- Private password sign-in for one owner, using encrypted Worker secrets and a
  one-hour signed, Secure/HttpOnly/SameSite cookie. Password verification uses
  PBKDF2-SHA256 through Web Crypto; password changes invalidate existing sessions.
  Every private asset/API is protected. Alternate hosts and previews are rejected.
  Cloudflare Access remains an optional authentication mode for existing setups.
- Explicit empty, partial and error states. Provider failures never become zero
  traffic. No sample data in production, browser email storage, shared response
  cache, raw provider error logs, customer login, payments or activation gates.

## Run locally

Use Node 24, matching the tested local environment and CI:

```bash
cd VoiceFlow/admin
npm ci --ignore-scripts
npm test
npm run test:runtime
npm run build
npm run preview
```

Open **http://127.0.0.1:8788/**. The separate preview server binds to loopback and
uses invented `example.invalid` addresses. It does not load `.env`, personal app
settings, API keys or real account data. Its sample banner must remain visible.
Ctrl+C stops it. It is never deployed as the production authentication server.

`npm test` verifies both authentication modes with synthetic keys and passwords,
owner/issuer/audience/expiry checks, session tampering and password rotation,
origin restrictions, bounded login bodies, login rate limits, sign-out,
asset and API auth, provider errors, the published Tally API schema, platform
option IDs, CSV formula protection, and iframe event validation. Browser and
actual provider tests are separate. Passing fixtures does not verify live access.
`npm run test:runtime` also runs the real provider helper in the local Workers
runtime, using only intercepted synthetic HTTP responses. It checks successful
requests and prevents credential forwarding on redirects. This check needs
local loopback sockets and is included separately in CI.
`npm run build` bundles to ignored `admin/dist/` without deploying. A restricted
environment may need Wrangler's log/config directories scoped to writable
temporary locations; never change HOME or use a developer's real credentials in CI.

## Complete live setup

Existing resources reported by the owner:

- Account: `5bc311526f1865dfc3dabf3742a371d6`
- Worker: `voiceflow-admin`
- Expected URL: `https://voiceflow-admin.hafizmuhammadshah11.workers.dev`
- Tally form: `o9OlQb` (reported published; verify saved submissions live)
- Approved owner: `hafiz.muhammad.dev1@gmail.com`

1. Save private keys as encrypted Worker **Secrets**, not plain Variables:
   `CF_ANALYTICS_API_TOKEN` and `TALLY_API_KEY`. Cloudflare needs only Account →
   Account Analytics → Read, restricted to this account. A Tally key can access
   its account. Never include private values in code, screenshots or chat.
2. Password mode is configured in `wrangler.jsonc` with `AUTH_MODE=password`,
   the owner's `ADMIN_EMAIL`, and the exact HTTPS `ADMIN_ORIGIN`. It needs no
   Cloudflare Zero Trust subscription, payment card, email provider or database.
   Save these two additional encrypted Worker **Secrets**:
   - `ADMIN_PASSWORD_HASH`: `pbkdf2_sha256$100000$SALT$DIGEST`. Generate a random
     salt of at least 16 bytes and derive a 32-byte digest using PBKDF2-SHA256,
     100000 iterations. Encode salt and digest as unpadded base64url. Use a long,
     randomly generated password; never commit the plaintext or verifier.
   - `SESSION_SIGNING_KEY`: at least 32 random bytes, unpadded base64url.
   Provision secrets through a local private prompt or Cloudflare's secret
   editor. Never put them in shell arguments, chat, source, screenshots or logs.
   Share the plaintext owner password only through a local private handoff.
3. Keep `fetch_redirect_error` in `compatibility_flags`. With the configured
   `2026-12-01` compatibility date, Workers rejects `redirect: "error"` before
   sending provider requests unless this flag is enabled. The native runtime
   tests cover this behavior. See [Cloudflare's compatibility guidance](https://developers.cloudflare.com/changelog/post/2026-11-28-fetch-redirect-error/).
   Keep `assets.run_worker_first=true`, `assets.html_handling=none`,
   `preview_urls=false`, and the configured `LOGIN_RATE_LIMITER` binding. The
   limiter allows approximately five attempts per IP per minute in each
   Cloudflare location. Cloudflare's distributed counters are not a strict global
   limit. Missing secrets or a missing/failing limiter deny sign-in. All requests
   must use `ADMIN_ORIGIN`; forwarded/Host-like headers cannot override it.
4. Authorize this computer with `npx wrangler login`. Sign in directly in the
   browser and choose the required account/deployment permissions where supported.
   The read-only analytics token cannot deploy code.
5. When deployment is authorized, run `npm test`, `npm run build`, then
   `npm run deploy`. Worker secrets are preserved. Local public configuration vars
   are applied, so retain the selected mode, origin and owner in the local
   configuration. Runtime configuration also fails closed when secrets are absent.
6. In a signed-out browser, an approved session and incorrect credentials, check
   assets, `/api/session`, `/api/analytics` and `/api/submissions`. Unapproved
   requests must never receive private data. Check alternate/preview URLs too.
7. Test both providers using the stored keys. Cloudflare GraphQL can return HTTP
   200 with query errors: these are handled as failures. Dataset availability,
   retention, sampling and query windows depend on the account/plan. Verify the
   query on this account before calling the integration live. Do not buy an upgrade
   automatically if unavailable. The unverified analytics site ID from a dashboard
   URL is deliberately unused: the query filters by hostname and path.

The existence of code does not establish live API access or a successful owner
sign-in. Verify both after deployment before calling the integration complete.

## Sign in, sign out and recover access

Open the dashboard's canonical URL. Signed-out visitors go to `/login`; use the
configured owner email and private password. Passwords are sent only in HTTPS
POST bodies and never saved in browser storage by this app. A password manager
can fill the form. No account creation or email verification service is needed.
The app sets a `__Host-voiceflow-admin` cookie with a one-hour expiry. Private
responses are not cached. **Sign out** sends a same-origin POST and clears that
cookie. A previously copied cookie remains valid until expiry; change the
password verifier or signing key to invalidate previously issued sessions.

To reset a forgotten password, generate a new verifier locally and replace the
`ADMIN_PASSWORD_HASH` Worker secret. Preserve the provider keys. There is no
public reset endpoint or recovery email. Rotating `SESSION_SIGNING_KEY` signs out
all sessions as well. Never expose any secret in a public GitHub issue.

## Optional Cloudflare Access mode

Existing Access installations can select `AUTH_MODE=access` (the compatibility
default when the mode is absent). Set the actual `CF_ACCESS_TEAM_DOMAIN` and
`CF_ACCESS_AUD`, then configure an Access Allow policy for only `ADMIN_EMAIL`
before deploying. The Worker verifies the signed RS256 assertion, issuer,
audience, expiry and exact email before all assets/APIs; an email header alone
is never sufficient. Access-mode sign-out uses Cloudflare's logout endpoint.
Password mode does not need either Access variable or an Access policy.

## Activate download email collection

The canonical website remains `../docs/`. Its `site-config.js` contains only
public settings. The Cloudflare beacon token is safe to publish and is different
from the private analytics API token. Tracking starts after those changes go live.

The email gate starts disabled until the published Tally form has been tested:

1. Keep one required Email field. Add the hidden field **`download_platform`**
   exactly; the website supplies `Windows`, `Linux` or `macOS` after a selection.
2. Remove the redundant visible OS question, or set its default answer from that
   hidden field. The dashboard prefers the hidden platform and also supports a
   visible Operating system dropdown when no hidden field exists.
3. Add: “We collect your email and selected operating system to record this
   download request. This does not subscribe you to marketing. VoiceFlow Desk is free
   and needs no account.” Link to the site's `privacy.html#download-requests` and
   contact email. Do not claim email ownership is verified. Marketing, if added
   in future, needs a separate choice.
4. Review and publish the form. Keep redirect on completion **off**: the embedded
   flow listens for Tally's FormSubmitted event, validates origin, iframe, form
   and submission IDs, then shows the matching installer and setup guide. It
   does not read, log, store or forward answers included in that event.
5. Test each platform with an identified test submission. Verify the saved email,
   hidden platform, thank-you state and correct download. Remove the test data.
6. Set `downloadEmailGate.enabled` to `true` in `docs/site-config.js`, then test and
   publish Pages changes when authorized. Current link values are used, including
   a Debian installer detected asynchronously from the stable release metadata.

This collects download requests; it does not secure public GitHub release files.
Direct links, disabled JavaScript and some modified clicks can bypass the form.
The UI provides a public-release fallback if the external form is blocked.
The desktop app itself never requires these email submissions.

## Pagination, exports and data handling

The Worker fetches 100 completed Tally submissions per request, filtered by date,
and returns only ID, email, platform and timestamp. Signed preview/PDF URLs and
unrelated form answers are dropped. “Load more requests” follows the next page
without an unbounded provider loop in one free Worker invocation. While pages
remain, cards show `+`, a partial-data notice is visible, and the CSV button says
“Export loaded CSV”. Export respects the email search and platform filter and
neutralizes spreadsheet formulas. Keep downloaded email CSVs private.

There is no extra database. Source submissions remain in Tally; delete them there
when requested, then refresh the dashboard. No submissions go to the desktop app,
visitor analytics or public site. Free service quotas still apply.

References: [JWT verification](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/),
[Worker Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/),
[Rate limiting bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/),
[analytics limits](https://developers.cloudflare.com/analytics/graphql-api/features/discovery/settings/),
[filters](https://developers.cloudflare.com/analytics/graphql-api/features/filtering/),
[Tally API schema](https://developers.tally.so/api-reference/openapi.json),
[widget events](https://developers.tally.so/widgets/events),
[hidden-field defaults](https://tally.so/help/pre-populate-form-fields).

# Office Security V2 — staging only
Do not merge or deploy this branch until the owner has verified the private
replacement editor and the Google Apps Script security checks. The public
GitHub Pages site and citizen forms are unchanged by this branch.

## Worker trust boundary
- Cloudflare Access must protect **all traffic and preview hostnames**, using
  the office-owned Cloudflare account and an exact allowlist (no domain-wide
  wildcard). Use the office's Google identity with MFA enabled.
- Server-side RS256 validation checks issuer, audience, expiry, signing key,
  and role. Fail closed if secrets or durable storage are missing.
- Set ACCESS_TEAM_DOMAIN, ACCESS_AUD, APP_ORIGIN, OFFICE_ROLES (JSON map),
  AUDIT_HMAC_KEY (random 32+ characters), and GITHUB_TOKEN as private Worker
  settings/secrets. Never place actual values in a repository or browser.
- The GitHub token must be limited to the site repository: Contents and Pull
  requests write; expiration; no admin privileges. Configure branch protection
  to require a reviewed PR and passing CI, including administrators where
  supported. The Worker creates a review branch and PR; it never updates main.
- Audit only pseudonymous identifiers, operation, timestamp, block result and
  attempt count. Denied traffic reaching the Worker is throttled at five
  attempts in fifteen minutes. Logs are retained at most 14 days and capped
  at 500 entries. Access denials blocked at Cloudflare itself must be reviewed
  through Cloudflare Access logs; no attempt is made to identify visitors.
- Test: node --test security/security.test.mjs. All calls are simulated.

## Release gates (not done by staging)
1. Connect the **office** Cloudflare account and configure the protected Worker,
   private allowlist and GitHub credential. Confirm free plan quotas.
2. Complete and verify private editor integration including media upload,
   revision recovery, draft backup, stats authorization and approval flow.
3. Verify authorized and unauthorized browser sessions, rate limiting and
   privilege separation on preview. Verify no client token or service-worker
   cached private content. Confirm data protection in the two Apps Script
   deployments against a copy of the data; never use citizen test records.
4. Only after the replacement is verified, remove the public CMS shell from
   GitHub Pages and replace with a safe redirect or link to private admin.
   Old browser caches cannot be remotely erased in every browser; revoke old
   tokens and verify the actual write permission at GitHub.
5. Verify all three public sites after release, do not change their public URLs.
   Make a source rollback point and preserve all spreadsheet records.

## Preview build integration
Run from repository root: `npm ci && npm run build && node security/build-preview.mjs && node security/preview-contract.mjs`.
Then deploy the **preview only** with `npx wrangler deploy --config security/wrangler.toml`.
The build transforms copies of the existing CMS assets, not the public site.
The preview sends changes and image blobs as a server-validated review PR, never
a direct main write; revision restoration uses authenticated read APIs.
Set OFFICE_STATS_ENDPOINT and OFFICE_STATS_CODE as server-side secrets to enable
the existing aggregate analytics; they must not be placed in the browser.
Only use the office-owned Cloudflare account. Verify Access protection,
secrets, approved GitHub scope, and the entire browser lifecycle before cutover.

### No-billing Google sign-in alternative
Zero Trust enrollment demanded payment authorization in the office account; do not accept that authorization. A separately configured Google OAuth web client can be used with the free Worker, subject to free-tier quotas. Set `AUTH_MODE=google`, `APP_ORIGIN` to the exact HTTPS Worker URL, and set the public `GOOGLE_CLIENT_ID` variable. Register exactly `APP_ORIGIN/oauth/callback` as the OAuth redirect URI. Use an independently created Office OAuth client, not an existing application's credential. Add the OAuth client secret as `GOOGLE_CLIENT_SECRET` and a cryptographically generated random signing key of at least 32 bytes (base64url, at least 43 characters) as `SESSION_SIGNING_KEY` using Cloudflare's encrypted Secrets UI. Keep `AUDIT_HMAC_KEY` separate. No secret should go in GitHub, JavaScript, or conversation. Set `OFFICE_ROLES` to an explicit per-email map in Cloudflare and enable MFA on the Google account. The session lasts 15 minutes; sign-out removes the browser cookie, but stolen copies expire only at session expiration or signing-key rotation. Test with real Google sign-in and a non-allowlisted account before production. Do not redirect the existing public admin until this preview is verified; revoke old publishing tokens when the replacement is ready.

### Unified reports (staging)
The protected editor, visit analytics, complaints report and security audit share the exact same Worker session. Direct report links preserve only an allowlisted return path. The server projects only the required report fields from the existing Apps Script response, with no generic proxy or exposure of its board secret. The existing public reports are **not** redirected or retired until authorized Google sign-in and both live reports have been verified; then coordinate the board-code rotation without changing the registration endpoint or data.
The security view records repeated denied requests and highlights the fifth denial as an alert. A redacted Worker log is emitted once per window; invocation logs and tracing are disabled to avoid retaining OAuth callback queries. This is an internal dashboard/log alert, not an email or SMS notification.
GitHub App credentials are supported only with an explicit GITHUB_AUTH_MODE=app and office-owned, repository-restricted installation. Set GITHUB_APP_ID, GITHUB_INSTALLATION_ID and the encrypted GITHUB_APP_PRIVATE_KEY after owner approval. App mode never falls back to a PAT if the App credential is unavailable. Keep the existing reviewed publishing path until the App is fully configured and verified.
Fixed OAuth diagnostic references G031–G037 distinguish malformed ID tokens, claim mismatch, certificate transport/response, key import, signature and allowlist failures without exposing an ID token, code, key or account details. Do not bypass verification to fix a diagnostic.

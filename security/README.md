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

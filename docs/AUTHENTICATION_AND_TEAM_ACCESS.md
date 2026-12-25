# Authentication and team access

## Architecture

Authentication is delegated to Cloudflare Access, which remains the edge identity gate. The Worker accepts the identity through `ctx.access.getIdentity()` when the runtime supplies that API. In the current Static Assets routing, the internal router does not forward `ctx.access`, so the Worker instead reads the edge-issued `cf-access-jwt-assertion` header and verifies its RS256 signature against the issuer's Cloudflare Access JWKS. The verifier checks the configured issuer, application audience, expiry and not-before time; missing, malformed, mismatched or unverifiable tokens are rejected. The Worker does not trust a browser-supplied email. D1 then checks that the identity email maps to an active workspace member and applies the stored role. This project does not store passwords or create a second session cookie.

The application fails closed:
- No Access identity → HTTP 401.
- Authenticated identity without an active D1 membership → HTTP 403.
- Active member → APIs are available according to their application role.
- API writes require a same-origin request and JSON content type.

Cloudflare Access protects the Worker at the edge. Protect the entire Worker (production and preview), not only a UI path. Cloudflare Zero Trust Free currently allows up to 50 users; verify the plan limit before adding a larger team.

## Request rate limiting

The Worker has separate Cloudflare Rate Limiting bindings for edge/IP traffic and authenticated workspace identities, with distinct Preview and Production namespaces. Cloudflare's per-location counters are approximate and are not a global quota or a replacement for WAF controls.

- A missing binding is tolerated in local/test environments only when `APP_ENV` is unset; Preview/Production pass their environment marker so a missing configured binding blocks the request.
- If a configured limiter reports an exhausted budget, the request is blocked with HTTP 429.
- If a configured limiter throws, rejects or returns a malformed response, or an authenticated identity cannot be converted to a limiter key, that request is also blocked (fail-closed); investigate the binding/service health rather than silently bypassing the guard.
- The application does not treat this limiter as a substitute for authentication, role checks, explicit permission records or Owner approvals.

## First owner setup

1. Deploy the Worker foundation.
2. In Cloudflare Zero Trust, enable an identity provider such as One-time PIN email.
3. Go to Workers & Pages → autonomous-sales-hq → Access → Protect this Worker behind Access.
4. Select production and preview traffic.
5. Create an Allow policy limited to the owner's exact sign-in email. Never use Everyone during first-owner setup.
6. Visit the Worker URL and complete Cloudflare Access sign-in.
7. The dashboard presents first-owner bootstrap only while D1 has no active owner. The Access identity supplies the owner email; no browser-supplied email is trusted.
8. Complete bootstrap. A unique D1 index prevents two active owners.

## Team members

The owner can add admin, operator and viewer membership records in the Team view. Adding an email to D1 does not automatically make it pass Cloudflare Access. Add that exact email to the Worker's Access Allow policy before the member signs in.

Roles:
- Owner: full workspace control and member management.
- Admin: CRM and service management; cannot manage members or transfer ownership.
- Operator: read and update business records.
- Viewer: read-only workspace access.

The owner cannot be disabled or demoted through the team API. Owner transfer and recovery require a separate audited maintenance process.

## Logout and sessions

Cloudflare Access controls the authentication session and its duration. The app logout link uses /cdn-cgi/access/logout. The app does not create or store a second session token.

## Local development

Without Cloudflare Access, private APIs intentionally return 401. Do not weaken this guard to make local preview appear authenticated. Use Cloudflare's documented local Access identity emulation only in a non-production development environment.

## Existing account configuration

The Cloudflare Zero Trust organization is initialized as `Autonomous Sales HQ`, using `sparkling-hall-9f28.cloudflareaccess.com`, with an `Email One-Time PIN` identity provider and a 12-hour organization session.

A production self-hosted Access application named `Autonomous Sales HQ — Owner Only` is already configured for the existing `autonomous-sales-hq` Worker, with an Allow policy restricted to the owner's exact email. This is the production application, not a separate preview application. Do not repurpose it for preview.

## Isolated preview identity configuration

The Worker accepts optional environment bindings `ACCESS_ISSUER` and `ACCESS_AUDIENCE` for Cloudflare Access JWT validation. If either is omitted, the existing production constants remain the fallback, preserving the current production identity configuration.

For the current Harbour Table isolated Preview:
1. Use the named native Cloudflare Worker Preview `harbour-table-demo` on the existing `autonomous-sales-hq` Worker script; this is a separate Preview deployment/hostname, not a second Worker script.
2. Keep a separate Cloudflare Access self-hosted application for the Preview hostname. Do not reuse or repurpose the Production Access application.
3. Restrict its Allow policy to the owner's exact email; do not use Everyone.
4. Set Preview-only `ACCESS_ISSUER` to that Access application's team issuer URL and `ACCESS_AUDIENCE` to its application audience tag.
5. Keep the dedicated Preview D1 database and Preview-only rate-limit namespaces. Never bind Preview to Production D1 or Production rate-limit namespaces.
6. Verify that Preview rejects Production JWTs and Production rejects Preview JWTs.
7. Complete Owner login/non-Owner denial checks before any Preview candidate is treated as browser-QA approved.

For a future, separately hosted Worker, provision its own hostname, Access application, issuer/audience, D1 database and rate-limit namespaces using the same isolation rules.

Do not set preview bindings on the production Worker. Do not copy production member rows or secrets into preview. Keep agents and outbound disabled in every preview environment.

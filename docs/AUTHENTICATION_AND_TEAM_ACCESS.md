# Authentication and team access

## Architecture

Authentication is delegated to Cloudflare Access. The Worker reads the identity that Cloudflare Access has already validated via ctx.access.getIdentity(). D1 stores workspace membership, display name, role and status; this project does not store passwords or create a second session cookie.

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

For an isolated preview:
1. Create a separately named preview Worker with its own hostname.
2. Create a separate Cloudflare Access self-hosted application for that preview hostname.
3. Restrict its Allow policy to the owner's exact email; do not use Everyone.
4. Set preview-only `ACCESS_ISSUER` to that Access application's team issuer URL and `ACCESS_AUDIENCE` to its application audience tag.
5. Create and bind a separate D1 database. Never bind preview to the production database.
6. Verify that the preview rejects JWTs from production and production rejects preview JWTs.
7. Complete owner bootstrap only after confirming the preview Access application and database are isolated.

Do not set preview bindings on the production Worker. Do not copy production member rows or secrets into preview. Keep agents and outbound disabled in every preview environment.

# Security and outreach safeguards

## Public repository
This repository is public. Never commit passwords, API tokens, Cloudflare account identifiers, personal customer data, private messages, raw contact lists or unredacted logs. Use platform secret storage and redacted logs.

## Authentication before private CRM APIs

- Use Cloudflare Access as the identity provider and protect the entire Worker (production and preview).
- The Worker reads only the identity already validated by Cloudflare Access; it never trusts an email or member ID supplied by the browser.
- D1 stores workspace membership, application role and status. This application does not store passwords or create a second session token.
- An authenticated identity without an active D1 membership is denied with HTTP 403.
- The first owner can be bootstrapped only while the workspace has no active owner. Protect the Worker with an Access Allow policy restricted to the owner's exact email before bootstrap.
- Enforce server-side RBAC on every private endpoint. Owner controls member access; admins manage services and CRM; operators manage business records; viewers are read-only.
- Require same-origin checks for writes, JSON content type, small request-body limits and audit events.
- Cloudflare Access manages browser session expiry and logout; app logout uses the Access logout endpoint.
- Keep Access provider configuration and any API tokens out of the public repository.


## Lead discovery and privacy
- Use only sources whose terms and access methods permit the intended use.
- Store source URL, collection time, source type and reviewer for each record.
- Public visibility is not automatically consent to receive marketing.
- Prefer business-level details and role-based public contact channels.
- Do not bypass login gates, CAPTCHAs, technical restrictions or rate limits.
- Retain only information needed for the stated purpose.

## Outbound communications
Before each send, verify current channel-specific permission evidence, purpose, suppression list, opt-out status, applicable law, platform policy, honest sender identity, AI disclosure, owner approval and rate limits. Missing evidence means fail closed.

## Human control
- STOP ALL pauses scheduler and outbound tasks.
- Human handover is required for exceptions, contracts, refunds, legal questions and unusual requests.
- AI may draft proposals but may not accept terms, sign contracts, collect payment or claim payment without a verified event.
- Preserve an auditable record of approvals and decisions.
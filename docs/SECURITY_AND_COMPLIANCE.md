# Security and outreach safeguards

## Public repository
This repository is public. Never commit passwords, API tokens, Cloudflare account identifiers, personal customer data, private messages, raw contact lists or unredacted logs. Use platform secret storage and redacted logs.

## Authentication before private CRM APIs
- Use modern password hashing; never store plaintext passwords.
- Use secure, HttpOnly, SameSite cookies and appropriate CSRF protection.
- Enforce server-side authorization on every private endpoint.
- Add login rate limits and abuse controls.
- Support session revocation and owner recovery.
- Log security events without storing secrets or full private message bodies.
- Separate development, preview and production data.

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
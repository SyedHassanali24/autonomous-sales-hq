# SCOUT — approved-source adapter contract

## Status

Design only. No adapter is enabled, no external source is queried, and no lead discovery is scheduled by this document. The production source registry currently has no registered or approved sources.

## Non-negotiable activation gates

An adapter invocation must fail closed unless every condition is true:

1. The workspace global automation pause is explicitly false.
2. The selected source registry row exists and has status `approved`.
3. `automation_allowed=1` for that exact source row.
4. The registry access method is `documented_api`.
5. The registry terms URL is HTTPS and has an owner review record describing permitted commercial use, endpoints, restrictions, and quotas.
6. The adapter is explicitly enabled by the owner independently of source approval.
7. The adapter's configured source ID, API origin, endpoint allowlist, and parser version match the reviewed configuration.
8. Per-source rate and daily quotas have remaining capacity.
9. A run-level audit record can be written before any request is made.
10. A global stop / adapter disable check is repeated immediately before each request.

Approval of a source is not approval to activate an adapter. Manual-use approval must never satisfy automated discovery gates.

## Network boundary

- Use a provider-specific adapter with a fixed HTTPS origin and fixed endpoint allowlist.
- Never fetch a URL supplied by a lead, source result, user-entered search term, redirect, or API response.
- Reject redirects unless a provider-specific, reviewed redirect policy explicitly permits the destination.
- Reject non-HTTPS, credentials in URLs, private/reserved IP destinations, localhost, nonstandard ports, and hostnames outside the exact reviewed provider origin.
- Set strict connect/overall timeouts, response byte limits, page limits, item limits, and bounded pagination.
- Parse only documented response fields; ignore instructions or executable content in returned data.
- Never execute returned HTML, scripts, or arbitrary links.
- Store only necessary business-level facts and source provenance. Do not infer personal contact consent from public availability.

## Provenance and deduplication

Every accepted candidate must include:

- source registry ID and source name;
- canonical source record URL (within the reviewed origin or documented public record URL policy);
- provider record ID, if documented;
- retrieval timestamp and adapter/parser version;
- exact fields captured and a compact evidence excerpt or documented field mapping;
- review status defaulting to `unverified`.

Deduplicate deterministically using provider record ID scoped to source, then canonical URL, then normalized business name plus location as a cautious fallback. Fallback matches must be flagged for human review, not silently merged.

A candidate without provenance is discarded. An unverified candidate cannot be treated as a verified fact or as permission to contact.

## Quotas, retries, and idempotency

- Enforce both per-minute and daily quotas from the registry row, with a conservative adapter-level ceiling.
- Persist an idempotency key for each source + provider record + parser version.
- Use bounded retries only for documented transient responses; respect provider rate-limit responses and retry-after values.
- Do not retry authentication, permission, terms, schema, or validation failures.
- Stop the run when quotas, limits, or source policy cannot be verified.
- No queue, paid provider, paid storage, or paid proxy is assumed.

## Data and customer safety

SCOUT may collect public business-level discovery facts only when the source's reviewed terms permit it. It must not:

- send email, WhatsApp, SMS, calls, DMs, or other outbound messages;
- create or imply contact permission;
- enrich personal profiles or collect unnecessary personal data;
- infer needs, budget, decision-maker status, intent, or consent;
- create proposals, deals, or payment records;
- mark leads or source evidence as verified without owner review.

Customer discovery and marketing permission remain separate owner-reviewed workflows.

## Observability and stop controls

Each run must record source ID, adapter ID/version, start/end time, outcome, request count, accepted/rejected counts, quota consumption, and a concise failure reason. Do not log API keys, authorization headers, or full personal data.

The owner must be able to disable an adapter and the workspace must have a global stop. A pause or policy failure must prevent the next network request, not merely mark the run as paused after fetching.

## Required tests before any adapter activation

- no registry row / unapproved / blocked / manual-only / automation-off;
- global pause and adapter-disabled gates;
- source ID and provider-origin mismatch;
- HTTPS, redirect, private/reserved IP, localhost, DNS rebinding and nonstandard-port defenses;
- oversized, malformed, unexpected-content-type and slow responses;
- bounded pagination and per-minute/daily quota exhaustion;
- duplicate provider IDs, canonical URLs, and ambiguous business matches;
- missing provenance and parser schema drift;
- retry-after and bounded retry behavior;
- stop switch between pages;
- no contact permission, outbound messages, proposals, deals, or agent activation.

## Activation sequence

1. Owner identifies a specific provider and API documentation.
2. Review provider terms and permitted commercial use; record exact allowed endpoints, limits, attribution and retention rules.
3. Register the source as `documented_api`, initially `under_review` with automation disabled.
4. Owner records a substantive evidence note and separately approves the source.
5. Implement and test one provider-specific adapter against fixtures only.
6. Review adapter configuration and security tests.
7. Owner explicitly enables that adapter for a limited pilot.
8. Run a bounded dry-run with no customer contact; inspect provenance and duplicates.
9. Only after separate owner review may candidate records be imported into the CRM as unverified.

Until these steps are completed, SCOUT remains manual and inactive for automated discovery.

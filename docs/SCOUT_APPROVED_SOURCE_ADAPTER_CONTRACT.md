# SCOUT — approved-source adapter contract

## Status

Code status — 23 December 2026: one provider-specific adapter is implemented in the PR candidate and remains disabled by default. No live provider request has been made by this change. Migration `0011_scout_overpass_adapter` adds explicit adapter enablement, quota reservations, run audit and a separate unverified-candidate store. Production/Preview data has not been changed.

## Implemented first adapter candidate — OpenStreetMap via Private.coffee Overpass

The first code adapter is `osm_overpass_private_coffee_v1`, using the fixed endpoint:

- API: `https://overpass.private.coffee/api/interpreter`
- Provider Terms: `https://overpass.private.coffee/` (Terms of Use last updated 10 April 2026)
- Data licence / attribution: `https://www.openstreetmap.org/copyright`

Private.coffee's published Terms explicitly permit use in commercial projects, request optimized queries and limited concurrency, prohibit sending personally identifiable information, and require OSM attribution. It describes the service as best-effort / as-is and subject to termination. The public FOSSGIS endpoint `overpass-api.de` is not selected for automated commercial app use: its published usage policy discourages commercial applications. Re-check the chosen provider's terms and availability before any future activation.

Provider privacy detail checked 23 December 2026: the published Privacy Policy says request logs may retain, for up to 48 hours, the first three bytes of an IPv4 address or first eight bytes of an IPv6 address, request date/time, HTTP version and method, requested endpoint, Referer (if any) and User-Agent (if any). The adapter query contains only a fixed public-business category and Karachi bounding box; it does not send customer or personal contact details. Its User-Agent identifies only the application as `Brandwala-SalesHQ/1.0`; it does not include an individual GitHub handle, repository path or email address. Do not describe the provider as collecting no request metadata, and re-check its current policy before activation.

**Overpass language compatibility:** the query relies on `convert` (available since Overpass API v0.7.54) and the `lat()` / `lon()` evaluators (available since v0.7.56). The OpenStreetMap Wiki's current instance list identifies Private.coffee's endpoint as v0.7.62.11. Re-check the endpoint's current feature/version support during every Owner source review; if the provider version drops below v0.7.56 or the feature check is inconclusive, keep the adapter disabled. The converted output intentionally contains no original unrequested tag set and no source geometry payload.

The fixed query searches a broad Karachi metro bounding window (not a legal/municipal boundary) for named `restaurant` and `cafe` features only. It is a single POST request, maximum 50 elements, 20-second provider query timeout, 25-second Worker timeout and 1 MB response cap. The request uses Overpass JSON output with a `convert scout_candidate` statement that creates a new derived record containing only OSM type/ID, center latitude/longitude, name, amenity, cuisine, selected address fields and website. It does not copy all source tags and does not request `phone`, `email`, `contact:*`, opening hours, operator or other unlisted tags. The JSON parser requires a valid `elements` array, the exact derived record type, a positive safe integer OSM ID and only the fixed set of ten allowed tag keys; it rejects unexpected keys, malformed records, duplicates and excessive results, normalizes embedded whitespace within string fields, enforces Karachi coordinates and bounded values, and stores only the allowlisted fields plus OSM record provenance. JSON string escaping preserves record boundaries even when public tag values contain tabs or newlines. The response body is decoded with fatal UTF-8 validation; invalid byte sequences are rejected rather than silently replaced before JSON parsing. The request carries an identifying User-Agent and disallows redirects. Provider request metadata, including the User-Agent and truncated source IP, remains subject to the provider's published up-to-48-hour logging described above.

The application imposes stricter limits than the provider's public landing page: at most **one request per rolling minute and ten requests per Asia/Karachi calendar day per source**. The daily bucket follows the workspace's Karachi local date, not UTC midnight. Quota reservation is atomic, so concurrent owner clicks cannot bypass these limits. Rate-limit/provider errors fail closed; no automatic retry or pagination is performed.

The OpenStreetMap data is licensed under ODbL. Keep the required visible credit and link with all candidate views. Before exporting, publicly sharing or combining candidate data into a public dataset/product, obtain a separate licence review: ODbL share-alike and attribution obligations may apply to derivative databases. This app does not provide public export or redistribution.

Every accepted record is stored separately in `scout_candidates` with its OSM record URL, source ID, adapter ID, retrieval timestamps, attribution URL and `review_status='unverified'`. A run and its audit entry are committed before any network request. A candidate is not automatically inserted as a CRM business or contact, does not affect a lead score or pipeline stage, and never creates contact permission, a task, proposal or outbound message. It is only research data awaiting human review.

### Exact activation sequence for this adapter

1. Owner registers the exact API endpoint above as source type `open_dataset`, access method `documented_api`, with the exact Provider Terms URL and conservative quotas (1 request/minute, 10/day).
2. Owner opens the Provider Terms and OSM attribution/licence notice and records a substantive review note describing commercial-use permission, no-PII rule, low-volume operation, service reliability caveat and ODbL attribution.
3. Owner separately approves source automation in Source Registry.
4. Owner separately enables the SCOUT adapter. That toggle alone makes no request.
5. A single run remains blocked until global agent pause is explicitly lifted and the lead-discovery agent is individually enabled in assisted/dry-run mode. The run endpoint is Owner-only and rechecks the pause immediately before its one fixed-origin POST.
6. Review the unverified candidates and source records. Import into CRM only through a separately reviewed human action; never infer a decision-maker, need, budget or contact permission from map data.

The repo change does not register or approve a live source row, toggle the adapter, enable the agent, lift global pause, or issue a provider request. Preview migration / authenticated browser QA remains outstanding.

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

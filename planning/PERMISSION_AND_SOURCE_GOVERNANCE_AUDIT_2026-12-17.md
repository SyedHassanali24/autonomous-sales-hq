# Permission and source-governance code audit — 17 December 2026

**Status:** read-only audit with one focused draft-eligibility fix on the integration branch  
**Branch:** `integration/sales-hq-owner-review-candidate`  
**Scope:** contact permission recording, source evidence and registry gates, customer discovery, proposal creation, and ECHO manual/scheduled draft eligibility.  
**Not in scope:** live customer records, Production/Preview D1, sending messages, external source requests, legal advice, or deployment.

## Executive finding

The inspected paths preserve the intended separation between public business research, contact permission, customer discovery, proposal readiness and customer communication. Public listing data does not itself grant permission. Permission creation is owner-only and requires an explicit owner attestation for an exact contact/channel/purpose. ECHO requires a separate current permission record and creates internal drafts only.

One consistency gap was found and fixed in this branch: the manual ECHO draft endpoint previously accepted any inbound message in a conversation even when that conversation was closed or a newer inbound message existed. The scheduled ECHO digest already limited itself to open conversations and each conversation's latest inbound message. The manual endpoint now enforces the same two conditions.

## Verified safeguards

### Contact records and permission

- Contact creation sets `contact_permission: 'unknown'`; adding a public email, phone number or public source URL is not consent.
- Permission grant route is owner-only and requires `owner_confirmed_explicit_permission === true`, a supported channel, a purpose, and an evidence reference. It checks that the corresponding channel detail exists on the contact.
- A grant is stored against the exact contact, channel and purpose. Duplicate current grants are blocked; grant and audit/event records are written in one conditional D1 batch.
- Withdrawal marks the selected grant withdrawn and writes its event/audit records atomically.
- Website-chat eligibility checks for a recorded public source URL as a channel detail, but that URL is not used as a substitute for the explicit owner-attestation gate or the permission record.

### ECHO

- Both scheduled and manual draft paths require the exact `customer_requested_service_response` purpose, matching contact and channel, `granted` status, no revocation, no expiry, and a non-empty evidence reference.
- Draft eligibility also requires an inbound message, a linked contact, channel details, and no existing outbound reply.
- Manual ECHO drafting additionally checks the agency's Owner identity attestation.
- Drafts quote the inbound message, use deterministic text, invent no price/scope/timeline, remain `internal_draft_only`, and have `send_enabled: false`.
- The scheduled digest is read-only. The manual endpoint is a GET that returns a draft; neither path sends or queues a message.

### Sources and discovery

- New CRM sources start `unverified`. Only the owner can review a source row, and the review note plus documented evidence summary are required before a row can be marked verified. Verification supports only the specific factual statement documented by the owner.
- Source-registry entries start `under_review` with automation disabled. Automated use is gated to an approved documented API, HTTPS terms, owner review and quotas; provider approval is not adapter activation.
- SCOUT readiness reads the saved registry only; it does not fetch sources or create leads. The adapter contract separately prohibits inferring consent from public availability.
- Discovery records are manually entered by an authorized workspace role. The schema stores interaction facts, but it does not independently authenticate the customer or verify that the recorded statements were actually made.
- A proposal request is a discovery fact, not marketing permission. Recording discovery returns `proposal_created:false` and `message_sent:false`.

### Proposals and agency identity

- Proposal creation is owner-only and requires an Owner-attested agency identity, a saved discovery record with a confirmed decision-maker and proposal-request evidence, and an active package linked to an active service.
- Proposal inserts recheck these gates inside the SQL statement and set `internal_only=1`; the API response is explicit that no message is sent and no customer is notified.
- Internal approval requires a separate owner note and an evidence-backed tax-review attestation. The app does not determine service classification or tax rate.
- The app's `identity_verified` flag is an Owner attestation supported by an evidence reference; it is not independent government/third-party certification or proof of phone/email/domain ownership.

## Focused fix made

The manual route `GET /crm/messages/:messageId/echo-draft` now:
1. loads conversation status and rejects anything other than `open`;
2. checks the selected message is the latest inbound message in that conversation using the same `created_at DESC, id DESC` ordering as the scheduled digest; and
3. continues to enforce contact linkage, exact-channel permission, identity attestation and no prior outbound reply.

This aligns manual ECHO with the scheduled digest and prevents an owner from accidentally preparing a response to a closed conversation or a superseded inbound message. It does not change any message state or send capability.

## Residual limitations — do not overstate verification

- The permission evidence reference is validated as text (8–500 characters), not independently fetched or authenticated by the application. The owner must actually inspect the evidence and confirm it supports explicit, current permission for that exact contact, channel and purpose. A public listing URL is not sufficient.
- Discovery statements, decision-maker status and proposal-request evidence are manually recorded facts. Their presence in a CRM field is not independent proof. The owner must check the underlying meeting/message record before preparing a proposal.
- The source review's `verified` state means owner-reviewed support for one narrowly documented claim, not certification of the entire business, current status, source authority or marketing permission.
- An Owner identity attestation and an owner-reviewed tax-evidence reference do not replace qualified legal/tax advice or independent document verification.
- These controls are safeguards in the inspected application paths; this audit is not a live penetration test, deployment-health check, or legal compliance certification.

## Tests

The existing suite contains targeted checks for:
- contact creation defaulting to unknown permission and requiring owner attestation for grants;
- exact-channel/current permission and inbound-only ECHO eligibility;
- source registry automation gates and narrow LENS evidence claims;
- explicit proposal request, confirmed decision-maker, active service/package and tax review;
- internal-only proposal creation and no customer notification.

New `tests/echoManualDraftSafety.test.ts` asserts that the manual ECHO route requires an open conversation, the latest inbound message, exact-channel current permission, and read-only draft behavior.

The exact-head CI result for the completed fix and regression test is recorded in the PR and Master Roadmap after it finishes.

## No operational changes

No Production or Preview D1 query/write was required for this audit. No source row, permission, discovery, proposal, service, package, agent, scheduler task or customer record was created or changed. No external source was fetched. No email, WhatsApp, phone call or customer notification was sent. No Preview/Production deployment, migration, rollback or merge was performed. AFSANA resources were not accessed.

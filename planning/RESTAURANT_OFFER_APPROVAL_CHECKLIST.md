# Restaurant Digital Starter — Owner Approval Checklist

## Current execution status — 29 December 2026

This section is the current operational reference. Dated snapshots later in this file are historical evidence and must not be treated as live deployment or migration status.

- PR #30 is open, Ready for Review and unmerged. Candidate head before this documentation update: `c6ba1c9f89c61ee03e1daf5976708bf1f539b75c`.
- Exact-head CI #52501652295 passed: 82/82 test files and 696/696 tests passed; dependency audit, Worker type generation/type-check and build passed.
- Isolated Preview runtime is deployment #11 from application-code candidate `aa5721d64a281b3ac19bd461c5965cad12c80c8d`. Preview D1 migration ledger is 0001–0011; migration 0011 was applied on 26 December 2026 with checksum `aa4a0def8bf5429b94327e02a11f07ac54cb2b7e`.
- Production D1 remains at migrations 0001–0009. Migrations 0010 and 0011 are not applied to Production.
- Preview and Production each have ten agents, all disabled/paused. Both global agent and outbound pauses are true. Preview has one completed internal BEACON snapshot and no queued/running tasks; Production has zero tasks. The BEACON result recorded zero AI calls and zero outbound messages.
- OpenStreetMap / Private.coffee Overpass is approved only as a manual research reference: automation is off, the adapter is disabled, and SCOUT tables have zero rows.
- Saddar manual research currently lists Cafe Jabees, Cafe Iranian and Cafe Capital for in-person identity verification. Cafe Oriental is held due to conflicting addresses; Cafe Hassan is held pending branch identity. None is a CRM-approved lead, customer consent or sale.
- The first-visit discovery card now expressly treats PKR 45,000 as an internal planning anchor only. No customer price or delivery window may be quoted until this checklist is approved and the final scope, economics, capacity and tax treatment are verified.
- Independent PR reviews: zero. GitHub `main` branch protection was last verified disabled. No first sale is verified.

No Production migration/deployment, merge, CRM import, campaign, call, email, WhatsApp outreach or agent activation was performed during this update.


**Purpose:** prevent an unapproved, underpriced or undeliverable offer from being published or quoted. This checklist is an internal decision record, not a customer contract.

**Current state:** draft / not approved. The existing PKR 45,000 and 10–14 working-day values are planning placeholders only. Do not quote them as a firm offer until every required decision below is completed.

**Historical Production readiness — read-only audit, 24 December 2026 (superseded by the execution status above):** five business records and five contacts exist; contact permissions, discovery records, conversations, proposals and deals are all zero. All five services are Draft with no published prices or delivery windows. One `Restaurant Digital Starter` package is Draft at PKR 45,000 / 10–14 working days; these remain planning placeholders only. Agency legal name and website are blank; `identity_verified=0`. All ten agent roles are paused/disabled, global and outbound pauses are true, automation is assisted, and there are zero tasks. Production migration ledger is 0001–0009. Isolated Preview ledger is 0001–0010; migration 0011 and all SCOUT schema objects remain absent. Latest native Preview deployment #7 is older than the current PR #30 candidate. CI #1324 passed on the current PR head (80/80 test files, 643/643 tests, 0 dependency vulnerabilities). Every successful Production and Preview D1 query in this audit was read-only and reported `rows_written=0`. No first sale is verified.

## 1. Identity and business readiness

- [ ] Confirm the exact trading name to appear on proposals and invoices.
- [ ] Verify ownership/access for the agency email and business phone/WhatsApp.
- [ ] Decide whether a public agency website is needed before selling; enter only a real, controlled URL.
- [ ] Confirm any applicable sole-proprietor registration and invoice identity with a qualified adviser.
- [ ] Obtain service-tax classification guidance for the actual deliverables and customer location.
- [ ] Confirm the applicable tax treatment and invoice wording; do not assume an exemption or insert a guessed rate.

**Evidence / adviser / date:** 

### What the in-app identity flag means

The Agency Profile verification action records an **Owner attestation**: the owner states that the exact legal name matches the referenced official document and that they are authorised to attest for the agency. The app validates that the evidence reference is HTTPS and stores an audit record; it does **not** independently inspect or certify the document, confirm government registration, or verify control of the agency email, phone or website. Review the official evidence yourself before making the attestation. Do not describe the flag as third-party certification or proof of channel ownership.

## 2. Deliverables — define the boundary

Proposed base scope to review:

- [ ] Responsive restaurant website, with exact page/section count stated.
- [ ] Digital menu with customer-supplied item names, descriptions and prices.
- [ ] Gallery using customer-supplied, authorized images.
- [ ] Location, opening hours and contact information.
- [ ] One agreed enquiry route (define whether WhatsApp link, contact form or reservation link).
- [ ] Basic on-page metadata and search-engine indexability setup.
- [ ] Mobile and desktop QA, deployment and handover.

For every selected item, write the acceptance test. Avoid vague promises such as “SEO guaranteed”, “unlimited edits” or “more customers guaranteed”.

## 3. Explicit exclusions

Confirm each exclusion in the package and customer proposal:

- [ ] Online ordering, checkout or payment gateway.
- [ ] POS, inventory or delivery-platform integrations.
- [ ] Native mobile application.
- [ ] Professional photography, video production or paid stock assets.
- [ ] Extensive copywriting, translation or menu data entry beyond the agreed limit.
- [ ] Paid ads, ad spend, social-media management or guaranteed rankings/sales.
- [ ] Domain, hosting, email, third-party subscriptions and renewal charges unless specifically listed.
- [ ] Ongoing maintenance, security monitoring or content updates after the stated support period.

## 4. Delivery and change control

- [ ] Confirm the solo delivery capacity and any subcontractor responsibilities.
- [ ] State the project start trigger (for example, cleared deposit plus receipt of all required content).
- [ ] Define milestones and customer review/approval windows.
- [ ] Define how delays caused by missing customer content or approvals affect delivery dates.
- [ ] Set the number of consolidated revision rounds and define what counts as a revision.
- [ ] Define a written change-request process and how out-of-scope work is priced.
- [ ] Define testing, acceptance and handover criteria.
- [ ] Define the post-launch support period and what it covers.

## 5. Price and payment

- [ ] Calculate actual labour hours by design, development, content setup, QA and project management.
- [ ] Calculate direct costs, payment fees, third-party costs, contingency and desired margin.
- [ ] Check whether the final price covers revisions and support.
- [ ] Approve one fixed project price and its validity period.
- [ ] Approve payment milestones and the rule for starting work.
- [ ] State the treatment of taxes only after qualified classification advice.
- [ ] Define cancellation, refund and work-in-progress treatment before accepting deposits.

**Price calculation / assumptions:** 

**Approved amount and currency:** 

**Payment schedule:** 

## 6. Proposed delivery window

The current 10–14 working-day entry is not approved. Before publishing:

- [ ] Estimate the work from the final scope, not a generic template.
- [ ] Include customer content/approval dependencies.
- [ ] Confirm available start date and delivery capacity.
- [ ] Publish a realistic working-day range with a clear start trigger.

## 6A. Preliminary Sindh Revenue Board classification research — 17 December 2026

**Status: research aid for an SRB-qualified tax adviser; not a tax opinion, classification decision or approval to quote.** The SRB website lists the Sindh Sales Tax on Services Act and Rules consolidated through 1 July 2026. The current Rule 42I text classifies software/IT-based system development consultant services under CPC Codes **7331, 8313, 8314, 8315, 8316 and 843**, related to tariff heading 9815.6000 as at 30 June 2025.

For that defined category, Rule 42I states a **15% standard rate** and permits an eligible provider to elect the **3% reduced rate** by electronically submitting Form S to the SRB portal within 21 days from commencement of a financial year. A person commencing this economic activity for the first time may submit the election at least 14 days before the activity starts. A valid election remains in force for the whole financial year and subsequent financial years until withdrawn electronically at least 21 days before the financial year from which the provider wishes to revoke it. Therefore, a previously valid 3% election is **not automatically lost** merely because the next 21-day window has passed.

The normal 21-day window for a *new ordinary election* for the financial year beginning **1 July 2026** has passed as of this research date (**17 December 2026**). The 14-day route is specifically for a provider commencing the covered economic activity for the first time; do not assume it can be used to make a late election for an activity already underway. Before relying on 3%, first establish whether Brandwala has any valid pre-existing election, when the covered activity actually commences, whether Form S was accepted by SRB, and whether the specific deliverables fall within the CPC codes. Obtain written SRB/adviser confirmation; do not assume that the 15%/3% framework applies to every service in a mixed package.

The SRB's 30 June 2026 Rules amendment (effective 1 July 2026) lists amendments to Rules 12, 31, 42A, 42B, 42C, 42CC and 42L; it does **not** list Rule 42I among the rules amended by that notification. The SRB notification index now lists subsequent notices through 8 December 2026; no later Rule 42I amendment was identified in that index during this review. This is a dated desk check, not a legal opinion or a guarantee that no case-specific order applies.

The statutory definition of the software/IT consultant category includes software, network or IT-system development and maintenance; analysis, design and programming; adaptation, upgrades, customization, enhancement, integration and implementation; web-hosting/cloud; IT advice/consultancy; and database design/management/security.

**Do not assume that the entire Brandwala service menu qualifies for Rule 42I.** Website/e-commerce development and a technically implemented chatbot may need a deliverables-based review against the CPC definitions. Graphic design, SEO, digital advertising, campaign management and other non-development work can fall under different service headings. Mixed packages may require separate service lines and separate tax treatment rather than applying the 3% option to the whole invoice.

Before activating any service or publishing a price, obtain written adviser confirmation of:
- the correct tariff/CPC classification for each actual deliverable and customer contract;
- whether the agency must register with SRB before supplying the service and which service activities must be listed;
- eligibility for the 3% Rule 42I election, the first-activity timing and whether the election is appropriate;
- treatment of mixed/composite contracts, customer location/place of provision, withholding or collection-agent rules, and the correct invoice/return treatment.

**No election, registration, tax rate, exemption or invoice treatment has been selected for Brandwala.** Keep the tax decision pending until the adviser has reviewed the exact scope and the owner has recorded the decision and evidence.

**Official-notification recheck — 24 December 2026:** SRB's public Notifications register now lists **No. SRB-OPS/T&P/66/2026 dated 23 December 2026**, with the subject shown only as “NOTIFICATION” in the register. The accessible listing/search result does not expose the notification's text, so its effect on Rule 42I or the classification discussion above is **not verified**. SRB's Acts, Rules & Amendments page still labels the consolidated Sindh Sales Tax on Services Rules as amended up to 1 July 2026. Accordingly, the 17 December desk research below is preliminary, not a complete current-law clearance. Before any customer quote or tax decision, obtain and review Notification 66/2026 and confirm the exact deliverables, service category, registration and invoice treatment with a qualified SRB adviser.

Official sources checked on 24 December 2026:
- [SRB Notifications register](https://www.srb.gos.pk/srb/notification/) — latest listed entry No. SRB-OPS/T&P/66/2026, dated 23 December 2026.
- [SRB Acts, Rules & Amendments](https://www.srb.gos.pk/srb/acts-rules-amendments/) — consolidated Rules page is still labelled amended up to 1 July 2026.


**Sources checked (17 December 2026):**
- [SRB — Acts, Rules & Amendments](https://www.srb.gos.pk/srb/acts-rules-amendments/) — SRB lists the consolidated Act and Rules as amended up to 1 July 2026.
- [SRB — Sindh Sales Tax on Services Rules, 2011 (2025–26 rules PDF)](https://www.srb.gos.pk/srb/wp-content/uploads/2025/11/Sindh-Sales-Tax-Rules-2011-25-26-1.pdf) — Rule 42I and Form S specify CPC Codes 7331, 8313, 8314, 8315, 8316 and 843, a 15% standard rate, the 3% election option and the election timing. Its footnotes show the CPC wording was inserted by Notification SRB-3-4/41/2025 dated 16 July 2025.
- [SRB Notification SRB-3-4/27/2026, dated 30 June 2026](https://tnc.com.pk/media/upload/amendments/downloads/2026-06-30/2026_No.SRB-3-4-27-2026_Dated_30-06-2026.pdf) — effective 1 July 2026; it changes Rules 12, 31, 42A, 42B, 42C, 42CC and 42L, and does not list Rule 42I among the amendments.
- [SRB — Sindh Sales Tax on Services Act, 2011, 2025–26 compilation](https://www.srb.gos.pk/srb/wp-content/uploads/2026/01/Sindh-Sales-Tax-Act-2011-25-26-2.pdf) — statutory definition and tariff schedule; confirm all later notifications and the final classification with an adviser before using any rate.

## 7. Final owner decision

All required boxes above must be checked, supporting evidence recorded, and unresolved legal/tax questions answered before activation.

- [ ] Scope approved.
- [ ] Exclusions approved.
- [ ] Price and margin approved.
- [ ] Payment/cancellation terms approved.
- [ ] Delivery capacity and schedule approved.
- [ ] Support and handover terms approved.
- [ ] Legal identity and invoice wording checked.
- [ ] Tax classification and treatment checked.
- [ ] Customer-facing proposal template checked.
- [ ] Owner authorizes service activation and package publication in Sales HQ.

**Owner decision:** Pending

**Decision date:** 

**Evidence / notes:** 

## Hard stop rules

Do not activate or publish if any required decision is blank, any tax treatment is assumed, capacity is unavailable, or the scope cannot be delivered profitably. Do not send a quote merely because a prospect asked for “details”; first confirm the decision-maker, actual need and requested scope through a real discovery record.

A checklist completion is not itself proof of customer consent, proposal delivery, customer acceptance, cleared payment or a sale.


## Live readiness snapshot — read-only production audit, 16 December 2026

This is a dated internal state check from production D1. It is not a customer-facing claim or an approval.

- Agency display name is `Brandwala Digital Studio`; legal name is blank, public website URL is blank and `identity_verified=0`.
- A business email and phone are present in the profile, but the live profile does not certify legal identity or ownership of those channels.
- Five services are still `draft`; one service package is still `draft`; none are active/published.
- Five business prospects and five contact records exist. Their existence does not establish a confirmed decision-maker, a customer need, permission, proposal request or buying intent.
- Contact-permission records: zero.
- Discovery records, conversations, proposals and deals: zero.
- Workspace members: one active owner; no staff member is active.
- All ten seeded agent roles remain disabled and globally paused; outbound remains globally paused; automation remains assisted.
- The BEACON production snapshot is read-only. These values were not changed during this check; Cloudflare D1 read-only query metadata reported zero rows written.

### Practical decision

The next safe commercial action is not a quote, proposal, agent activation or outbound campaign. First resolve the business/legal identity and service-tax treatment; finalize the actual deliverables, capacity, price, payment/cancellation/support terms; then activate the service and publish one package. Separately, carry out one respectful problem-first discovery conversation with a verified owner/authorized manager, and record customer statements and channel-specific permission only if explicitly granted.

**Do not quote the draft PKR 45,000 / 10–14 working-day placeholder. Do not claim the agency is identity-verified or the offer is active.**


### Additional Sales HQ readiness UI — draft PR #30, 16 December 2026

- The owner-only Agency Profile now offers an optional `Registered legal name (exact wording)` field. It is blank by default. Enter a value only when it exactly matches official registration/tax documents. Saving the profile still resets/keeps `identity_verified=0`; the field is not evidence and does not verify the agency.
- BEACON Analytics now has a separate read-only First-Sale Readiness panel. It separates setup gates (legal name present, identity verified, active service, active package) from real customer milestones (confirmed discovery, proposal, accepted project, verified paid deal).
- The production D1 values are unchanged and were checked read-only on 16 December 2026: legal name and website blank, identity unverified, zero active services/packages, zero confirmed discoveries/proposals/accepted projects/verified paid deals, zero enabled agents and global pause true.
- These changes are in draft PR #30 only; the UI and report have **not** been deployed to Production or the integrated Preview.

The standard add-business form already allows website URL to remain blank. Do not fabricate a website for a restaurant that has no website; save an empty URL and record any public-site observation separately as evidence.

## Live readiness refresh — read-only Production audit, 17 December 2026

This dated refresh supersedes the 16 December aggregate counts above where they differ. It is not an approval or a customer-facing claim.

- Agency legal name and public website URL are blank; `identity_verified=0`.
- Five businesses and five contacts are present. All five businesses are at `researched`.
- Sixteen saved source rows exist; all sixteen remain `unverified`. The owner-reviewed source registry has zero entries.
- Contact-permission rows: zero. Discovery records: zero. Conversations: zero. Proposals: zero. Deals: zero.
- Five services are Draft and none are active. One service package is Draft and none are active.
- All ten seeded agent roles are disabled and paused. `agents_globally_paused=true`; `outbound_globally_paused=true`. No scheduler task rows are present.
- These checks used aggregate counts and boolean/status fields only. They did not retrieve contact details or message content; Production D1 reported zero rows written.

### Decision remains unchanged

Do not quote the draft PKR 45,000 / 10–14 working-day placeholder. Do not publish a service or package until legal/trading identity, applicable tax treatment, scope, exclusions, delivery capacity, price and payment/cancellation/support terms are owner-approved. The 16 source rows are not verified evidence, and no public contact detail establishes permission. The next real-world sales milestone remains a respectful discovery conversation with an owner/authorized manager, followed by accurate CRM recording and separate channel-specific permission only if explicitly granted.

No CRM state, Production data, agent state or outbound setting was changed by this audit.


## Live release-gate refresh — read-only verification, 23 December 2026

This refresh supersedes older code/CI references and dated database snapshots above where they differ. It does not approve an offer, database migration, deployment or customer contact.

- Application-code commit `b3db28b54c108247090b7fc90599c89eca714863` passed exact-head CI #1261: **79/79 test files, 581/581 tests**, 0 dependency vulnerabilities, TypeScript/Worker checks and Cloudflare build.
- The documentation-only PR #30 head `99dd7153cc0726771185455e72488eb7458abc68` passed CI #1263 with **79/79 files and 581/581 tests**. PR #30 remains Draft/open/unmerged. Safety PR #33 is merged; GitHub still reports `main` as unprotected.
- Fresh read-only D1 verification: Preview has migrations 0001–0010 with matching stored checksums; Production has migrations 0001–0009. SCOUT migration 0011 and its three tables are absent from both environments. All queries reported `rows_written=0`.
- Preview and Production each still contain ten agent roles, zero enabled, ten paused and zero tasks. `agents_globally_paused=true`, `outbound_globally_paused=true` and `automation_mode=assisted` in both environments.
- The latest application candidate has not been deployed to integrated Preview. Preview migration 0011, authenticated Owner/non-owner browser checks, responsive/mobile/keyboard/accessibility QA, Production migrations/release, and branch protection remain pending.
- Five Production businesses and five contacts remain the last recorded CRM baseline; no contact-permission, discovery, conversation, proposal or deal records were verified in the 23 December first-sale audit. All five services remain Draft; the sole Restaurant Digital Starter package remains a draft planning placeholder at PKR 45,000 / 10–14 working days.
- No offer is ready to quote and no first sale is verified. Do not quote the placeholder or treat public business data as contact permission. No migration, deployment, agent activation, customer contact, outbound message or payment was made during this refresh.


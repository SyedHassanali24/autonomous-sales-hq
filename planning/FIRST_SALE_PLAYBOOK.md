# Brandwala Digital Studio — First Verified Sale Playbook

## Current Production readiness snapshot — 22 December 2026

This read-only Production D1 audit supersedes the older snapshot below. The query reported `rowsWritten=0`.

### What is actually recorded
- Five business records and five contact records.
- Zero contact-permission records, customer discovery records, conversations, proposals or deals.
- Zero active services; one service package remains a draft and no package is published.
- Agency identity attestation is not verified (`identity_verified=0`). Do not present the agency identity as externally verified.
- No approved source-registry entries were found in the Production audit. Public contact details are not marketing consent.
- All ten agent roles are in `paused` status and none is enabled. `agents_globally_paused=true`, `outbound_globally_paused=true`, `automation_mode="assisted"`; zero task rows exist.
- Production application migrations are `0001`–`0009`; migration `0010` and `proposals.tax_evidence_ref` are Preview-only and are not applied in Production.

### Current code and release evidence
- PR #30 remains open, Draft and unmerged; see the [live PR](https://github.com/SyedHassanali24/autonomous-sales-hq/pull/30) for its current head SHA.
- Exact application-code head `770843cddda4cadc9d57b1053c39cf999c4a7bb5` passed CI [#1116](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50983788976): **76/76 test files and 529/529 tests passed**, high/critical dependency audit found **0 vulnerabilities**, and Worker TypeScript/type-generation/build plus D1 integration tests passed.
- Pre-refresh PR #30 candidate `5939fd4f09482aeaf9263187f81ee2472f63637b` passed CI [#1120](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50991471885): 76/76 test files and 529/529 tests, including Worker type/build and D1 integration checks. Subsequent commits refreshed release documentation; check the live PR and latest exact-head CI before release. This is not a deployment or customer-sale verification.
- CRM Business Profiles now include a printable A4 First-visit conversation card and a **Field Visit History** form. A visit result is audit-logged and can be read back without creating discovery, permission, scores, tasks, proposals, messages or customer outreach.
- Field visit outcomes are factual visit-attempt records only. If an owner/manager confirms an actual need, save it separately through Customer discovery. Record exact-channel follow-up permission only through the separate permission form when explicitly granted.
- The field card and visit log are code-only. They have not been deployed or browser-tested in Preview.
- Preview D1 has migrations `0001`–`0010` and the verified `0010_proposal_tax_evidence` checksum `6c66ece7007e3283ccb6b5cadc6769c74d69cc67`; the Preview column is `TEXT NOT NULL DEFAULT ''`.
- The integrated PR #30 Worker has not been deployed to Preview. The existing Harbour Table Preview is an older demo deployment, not the current candidate. The last integrated Preview workflow attempt failed at the read-only D1 preflight with HTTP 403; a later successful integrated Preview deployment has not been verified.

### Commercial decision
There is **no approved, ready-to-quote offer and no verified first sale**. The PKR 45,000 and 10–14 working-day values remain unapproved planning placeholders. Before any quote, the Owner must finalize agency/trading identity, exact scope and exclusions, delivery capacity, price/economics, payment/cancellation/support terms and applicable tax treatment. A real owner/authorized-manager discovery conversation is separately required to capture the customer's confirmed need and proposal request. Follow-up permission must be recorded only when explicitly granted for the exact channel and purpose.

Do not interpret seeded agent roles, researched prospects, a draft package, passing CI or an internal readiness result as customer acquisition, consent, a sale or permission to contact.


**Goal:** convert one real Karachi restaurant prospect into one clearly scoped, customer-approved and paid project. This is a manual, owner-supervised process. It is not a promise that a sale will happen within a fixed number of days.

## Live gate before any customer-facing quote

The Sales HQ currently has five researched business records. It has no saved customer discovery records, contact permissions, conversations, proposals or deals. The ten agents are paused and global outbound remains paused.

The five service categories and the Restaurant Digital Starter package are still drafts. The current PKR 45,000 / 10–14 day package entry is a planning draft only, not an approved public price or delivery commitment. No service or package may be activated until the owner approves the scope, capacity, price, terms and applicable tax treatment.

The agency profile also still requires final identity/business details to be verified. Do not invent a legal name, registration number, website, tax status or proof of contact ownership. The SRB classification question is not considered resolved until an authoritative answer or qualified tax advice is obtained.

## Stage 0 — owner readiness

Complete these before promising a deliverable or sending a quote:

1. Confirm the business name to be used on a customer proposal and invoice, and separately verify any required legal/registration details.
2. Confirm ownership and access for the agency email, phone/WhatsApp and public website/domain. Do not publish unverified details as verified.
3. Have the service-tax classification and invoice treatment checked for the actual service mix. Until then, do not state a tax rate, tax exemption or tax-inclusive amount.
4. Finalize the Restaurant Digital Starter scope, price, delivery window, revision limit, support period, customer inputs, payment milestones, exclusions and cancellation/refund terms.

For the tax discussion, use the [Owner Approval Checklist — preliminary SRB Rule 42I research](RESTAURANT_OFFER_APPROVAL_CHECKLIST.md#6a-preliminary-sindh-revenue-board-classification-research). It is only a research aid: the 15% standard rate / possible 3% Form S option applies only if the actual service and CPC classification qualify. The normal FY 2026–27 election window has passed; the first-time-activity timing needs written adviser/SRB confirmation. Do not quote a rate, apply for an election or commence a taxable service on the basis of this note alone.
5. Confirm available delivery capacity and who will do design, development, testing, client review and handover.

**Owner decision gate:** activate the relevant service and publish the package only after the above are approved. Until then, the CRM and proposal desk must continue to show the package as draft.

## Stage 1 — choose and prepare one prospect

Start with the five researched Karachi restaurant/cafe records already in the CRM. Research is only a starting point; it does not prove a customer need, decision-maker, budget or permission to contact.

For each visit, prepare only:
- business name and location from the CRM;
- what is publicly observable about its current online presence, clearly labelled as an observation;
- one or two relevant questions, not a fabricated diagnosis;
- a short explanation of the kind of website/menu service Brandwala is considering.

Do not mass-message, scrape personal contacts, or treat a public phone number or email address as marketing consent. Prefer a respectful in-person introduction or a customer-initiated enquiry. Do not claim to represent the restaurant or imply an existing relationship.

## Stage 2 — first conversation and discovery

Ask politely to speak with the owner or the person responsible for the restaurant's marketing/online presence. A suitable opening is:

> Assalam-o-Alaikum. Main Brandwala Digital Studio se hoon. Hum restaurants ke liye professional websites aur digital menus banate hain. Main aapka current online setup samajhna chahta hoon. Kya owner ya online presence dekhne wale manager se 5–10 minute baat ho sakti hai?

If they are busy or uninterested, thank them and stop. Do not pressure staff to disclose a decision-maker's private number.

In a discovery conversation, ask only what is useful and let the customer answer in their own words:

1. Customers abhi menu, location, timings aur contact details kahan se dekhte hain?
2. Kya aapki apni website ya digital menu maujood hai? Us mein kya theek chal raha hai aur kya mushkil hai?
3. Customers ke sab se common online sawalat ya requests kya hain?
4. Enquiry, booking ya reservation kis process se handle hoti hai?
5. Aap sab se pehle kis cheez ko improve karna chahenge, aur kyun?
6. Is kaam ke liye final decision kaun karega?
7. Aap is improvement ko kab tak chahte hain? Kya koi budget range pehle se sochi hui hai? (Budget ka jawab dena optional rakhein.)
8. Kya aap chahte hain ke Brandwala is need ke mutabiq written proposal tayyar kare? Agar haan, kis specific scope ke liye?

A conversation is **not** a proposal request unless the customer/authorized decision-maker explicitly asks for a proposal and the requested scope plus evidence are recorded. “Send details sometime” or a staff member's guess is not enough.

### Permission before follow-up

Ask separately whether the customer agrees to follow-up, and record the exact channel (for example, WhatsApp or email), purpose, date/time and evidence in the CRM. Permission for one channel or purpose does not authorize another. If permission is declined or unclear, do not send a follow-up message. A public business contact detail alone is not permission. For the existing 16 source rows, use the [Source Evidence Review Runbook](SOURCE_EVIDENCE_REVIEW_RUNBOOK_2026-12-17.md) before changing any source status. It separates individual claim review from source-provider registry approval and identifies two CSV-import provenance rows that must not be treated as independent business evidence.

### Save the discovery record

Immediately after the meeting, record only customer-confirmed facts in the CRM:
- interaction date and type;
- the person's role and whether they are the decision-maker;
- interest level;
- the customer's stated need and current setup;
- requested scope and timing;
- budget only if voluntarily provided;
- explicit proposal request and the customer's words/evidence;
- agreed next action and follow-up date;
- any channel-specific permission and its evidence.

Keep public observations separate from customer statements. Never fill a missing budget, timeline, decision-maker or permission with an assumption.

## Stage 3 — qualify or close the loop

Proceed only when all are true:
- there is a real, relevant need stated by the business;
- the decision-maker is identified or a meeting with them is agreed;
- the customer has requested a proposal for a sufficiently clear scope;
- the requirements fit a service Brandwala can responsibly deliver;
- there is a realistic timeline and a viable budget discussion;
- any permitted follow-up is recorded for the correct channel.

If one is missing, record the actual next step (for example, speak to owner, customer to review internally, or no current need). Do not create a proposal just to make the dashboard look active.

## Stage 4 — approve the offer before quoting

Before finalizing the offer, use the internal [Restaurant Digital Starter Scope Template](RESTAURANT_DIGITAL_STARTER_SCOPE_TEMPLATE.md) to record exact deliverables, acceptance criteria, customer responsibilities, exclusions, capacity, payment and support terms. Every unresolved field remains an owner decision; the template is not a customer quote or approved package.



The Restaurant Digital Starter is currently a draft. The following is an offer hypothesis, not a binding promise:

**Possible core scope:** responsive restaurant website, digital menu, photo/gallery section, location/map information and an enquiry/reservation route.

**Potential exclusions unless separately specified and priced:** online payment, POS, delivery-platform integration, inventory, mobile app, professional photography, extensive copywriting, paid ads and third-party subscription fees.

Before activation, write down:
- exact pages, sections, features and supported devices;
- who supplies menu text, prices, photos, logo and approvals;
- number of design/content revision rounds;
- what “enquiry/reservation route” means and which third-party tool (if any) is included;
- domain/hosting ownership, recurring charges, renewal responsibility and access handover;
- delivery milestones, start date trigger and what pauses the schedule;
- payment milestones and late/non-payment handling;
- support/maintenance duration and exclusions;
- acceptance criteria, change-request pricing and validity of the quote;
- cancellation/refund terms and relevant tax treatment.

The draft PKR 45,000 price and 10–14 day window must not be represented as approved until the owner explicitly confirms them and the package is published in Sales HQ. Do not quote a tax amount until its treatment is confirmed.

## Stage 5 — create and review the proposal

The Proposal Desk requires a saved discovery record with a confirmed decision-maker, an explicit proposal request and evidence, plus an active service and published package. It stores scope, exclusions, assumptions, payment terms, validity and a tax note.

Owner review must check:
- every deliverable maps to the discovery request;
- assumptions and customer responsibilities are visible;
- exclusions prevent scope creep;
- price, schedule, milestones and capacity are approved;
- legal and tax wording is checked;
- the proposal is approved with a meaningful review note.

**Important current product limitation:** Sales HQ proposals are internal-only. The tool does not email, WhatsApp, notify the customer, export a customer PDF or share a proposal link. Internal approval is not proof that a proposal was sent. Do not claim otherwise. A customer-facing proposal may only be issued separately after owner approval, using an independently checked document and a channel the customer has permitted. Record the actual issue date and customer response in the appropriate records when those capabilities are available.

## Stage 6 — acceptance and deal record

A verbal positive response is not enough. Before treating the work as accepted, obtain clear written confirmation from the authorized customer that states:
- accepted scope and exclusions;
- total price and tax treatment;
- schedule and customer dependencies;
- payment milestones;
- support, handover and change-request terms.

Only then create/update the deal to reflect customer acceptance. Acceptance is still **pending payment**. Do not describe it as a paid sale or revenue.

## Stage 7 — verify payment and count the sale

Verify cleared funds against an independent bank/payment-provider record. Check the credited account, amount, date, payer/reference and that the funds are not merely pending, reversed or a customer-supplied unverified screenshot.

Only the owner should mark payment verified with the evidence reference. Only an accepted deal with independently verified payment can be marked Won and counted as revenue. A proposal, verbal commitment, invoice, payment promise or pending transfer is not a sale.

## Stage 8 — deliver, hand over and learn

After the agreed start/payment condition is met:
1. Hold a kickoff and confirm one customer decision-maker.
2. Collect approved brand assets, menu data, prices, photos, location, contact routes and legal notices required for the agreed scope.
3. Confirm domain ownership and access without taking ownership away from the customer.
4. Build against the signed scope and track changes separately.
5. Share review milestones; log customer feedback and approvals.
6. Test mobile and desktop layouts, links, menu accuracy, forms/enquiry route, page speed basics, accessibility basics and security settings.
7. Obtain customer acceptance, hand over credentials/documentation and explain recurring costs and maintenance boundaries.
8. Close the project with a final handover record. Ask for a testimonial or referral only with permission.

A monthly maintenance or marketing retainer is a separate offer. Do not imply it is included unless it is written into the accepted scope.

## Suggested working rhythm and time estimates

These are planning estimates for a solo operator, not promises to a customer:
- Prepare for one visit: 15–30 minutes.
- Discovery conversation: usually aim for 5–15 minutes, only with the person's agreement.
- Enter and review the CRM record: 10–20 minutes after the conversation.
- Internal scope and package review: allow 1–2 focused working days once the owner has all pricing, capacity and tax answers.
- Prepare an internal proposal draft: allow about 1 working day after the discovery is complete and the package is active.
- Customer decision and payment: variable; it depends on the restaurant's process and cannot honestly be forecast from the current data.
- Delivery: use only the delivery window published in the approved package. The current 10–14 day entry remains draft.

## Current next action

The next real-world action is **one respectful customer discovery conversation with an owner/authorized manager**, followed immediately by an accurate CRM record. Until that happens, no proposal can legitimately pass the current gate. Before any customer quote, the owner must also resolve and approve the package, terms, capacity and applicable tax treatment.

## First verified sale definition

A first sale is achieved only when the customer has accepted the written scope and commercial terms, the agreed payment has cleared and been independently verified, and the owner has recorded the deal as Won. Everything before that is a lead, conversation, proposal or pending deal—not revenue.


## First-visit field card

For a short mobile-friendly prompt during an actual restaurant visit, use [RESTAURANT_FIRST_VISIT_FIELD_CARD_2026-12-16.md](prospects/RESTAURANT_FIRST_VISIT_FIELD_CARD_2026-12-16.md). It preserves the same rules: public observations are not customer-confirmed needs, proposal request is separate from follow-up permission, and no quote is given before the owner approves the offer.

## Updated prospect and readiness snapshot — 16 December 2026

The live production CRM still contains five Karachi restaurant/cafe prospects: Cafe Momin (Rampart Row), Cafe Mubarak, Cafe Karam Khan, Hotel Al-Khairabad & Tea House and Cafe Darakhshan. A separate public-directory verification note is saved at `planning/prospects/RESTAURANT_PROSPECT_PUBLIC_VERIFICATION_2026-12-16.md`.

The public-listing check supports plausible name/location matches, but does not confirm owner identity, customer need, decision-maker, budget, a request for a proposal or channel permission. Published hours conflict for some records and must be confirmed on the visit date. The CRM website fields are blank, but no official domain was verified by the directory check; say **“website not verified in our records”**, not **“the restaurant has no website.”**

A read-only production D1 check on 16 December 2026 found:
- Agency legal name and public website are blank; identity remains unverified.
- No service or package is active/published.
- No confirmed discovery, permission grant, conversation, proposal, accepted project or verified paid deal is recorded.
- All ten production agent roles remain disabled; global pause remains true; outbound remains paused.

Draft PR #30 adds an owner-only optional legal-name field and BEACON's read-only first-sale setup/milestone panel. Neither is deployed. The legal-name field is blank by default; saving a name does not verify it. These are product changes, not proof of readiness or approval to quote.

No phone/WhatsApp/email contact or CRM update was made as part of the public-listing research. The next valid commercial milestone remains one real, respectful discovery conversation with an owner/authorized manager, followed by a separately recorded channel-specific permission only where the customer explicitly grants it. Do not quote any draft package until the owner approval checklist and tax/identity gates are complete.

## Current first-sale readiness refresh — 17 December 2026

Public-listing cross-check refreshed on 17 December 2026: see [RESTAURANT_PUBLIC_LISTING_REFRESH_2026-12-17.md](prospects/RESTAURANT_PUBLIC_LISTING_REFRESH_2026-12-17.md). It adds branch-level location checks, flags the Cafe Karam Khan address conflict, and keeps all third-party findings unverified until owner review.

This refresh supersedes the 16 December aggregate snapshot above where it differs. The production D1 checks were read-only and reported zero rows written.

- Five businesses and five contacts are present; all five businesses remain at the `researched` stage.
- Sixteen saved source records exist, but all sixteen are `unverified`; the source registry has zero entries.
- No contact-permission records, discovery records, conversations, proposals or deals exist.
- Agency legal name and website are blank; identity remains unverified.
- Five services and one package remain Draft; no active/published offer exists.
- All ten Production roles remain disabled and paused. Global agent pause and outbound pause are both true; no scheduler tasks are present.
- Existing public-directory research establishes plausible business/location matches only. It does not prove a need, decision-maker, budget, permission or proposal request.

The immediate commercial gates remain: confirm the legal/trading identity and relevant tax treatment; finalize deliverables, exclusions, delivery capacity, price, payment/cancellation/support terms; owner-review and approve any source before marking evidence verified; then conduct one respectful, problem-first conversation with an owner or authorized manager. Record only confirmed facts. Obtain separate permission for a specific follow-up channel and purpose only if explicitly granted. Do not quote the draft PKR 45,000 / 10–14 day placeholder.

No customer contact, CRM mutation, Production database write, deployment or agent activation was performed during this refresh.

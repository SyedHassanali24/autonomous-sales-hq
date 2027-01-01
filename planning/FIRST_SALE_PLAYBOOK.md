# Brandwala Digital Studio — First Verified Sale Playbook

## Current execution note — 29 December 2026

This note is the current operational reference and supersedes the dated 24 December snapshots below.

### Current release and runtime facts
- PR #30 is **Ready for Review / open / unmerged**, current candidate head before this documentation update: `c6ba1c9f89c61ee03e1daf5976708bf1f539b75c`.
- Exact-head CI #52501652295 passed: **82/82 test files and 696/696 tests passed**; dependency audit, Worker type generation/type-check and build passed.
- Isolated Preview runtime is deployment **#11**, deployed from application-code candidate `aa5721d64a281b3ac19bd461c5965cad12c80c8d`. Later prospect/runbook documents are not runtime changes and have not been redeployed.
- Preview migration ledger is `0001`–`0011`; `0011_scout_overpass_adapter` was applied on 26 December 2026, with checksum `aa4a0def8bf5429b94327e02a11f07ac54cb2b7e`.
- Production migration ledger remains `0001`–`0009`; migrations `0010` and `0011` have **not** been applied to Production.

### Current safety state
- The owner-triggered one-time Preview BEACON snapshot succeeded; its result recorded `ai_calls=0` and `outbound_messages=0`.
- Preview: ten agents, all disabled/paused; one completed BEACON task only, zero queued/running tasks. Production: ten agents, all disabled/paused; zero tasks. Global agent and outbound pauses are true in both environments.
- OpenStreetMap / Private.coffee Overpass is a manual-only research reference: automation is disabled, adapter is disabled, and the three SCOUT tables contain zero rows.
- No Production migration, merge, deployment, AI-provider call, CRM import, campaign, customer call, email or WhatsApp outreach was performed.

### Current first-sale preparation
- Manual Saddar verification candidates: Cafe Iranian (7338 Saddar Town / Artillery Maidan), Cafe Capital (public listings conflict between Albert Road and nearby Tapp Street), Cafe Mubarak (Garden Road), Cafe Tanveer (Bahadur Yar Jang Road / Soldier Bazaar) and Cafe Shah (121 Soldier Bazaar Road). Cafe Jabees is now on hold because Hotel Jabees has an official Abdullah Haroon Road website and it is unclear whether the cafe listing is a separate business or the hotel's food outlet. Cafe Oriental remains on hold because directories conflict on Clarke Street versus FIA office / Shahrah-e-Iraq. Cafe Hassan remains on hold until its branch identity is resolved. Bangali Cafe is excluded from the digital-gap shortlist because a directory attributes a website domain to it.
- `planning/prospects/KARACHI_SADDAR_MANUAL_PROSPECT_SHORTLIST_2026-12-29.md` records sources and verification caveats.
- `planning/prospects/RESTAURANT_FIRST_VISIT_DISCOVERY_CARD.md` contains the permission-first Roman Urdu conversation and qualification flow. **PKR 45,000 is an internal planning anchor only, not an approved quote.** Do not quote it, or a delivery window, until the Owner Approval Checklist is completed.
- No first sale is verified. Researched candidates are not CRM-approved leads or marketing consent.

### Remaining release gates
- PR #30 has zero independent formal reviews.
- GitHub `main` branch protection was last verified as disabled, with no required status checks.
- Production release remains separately gated by exact merged commit, independent non-author approval, explicit Owner attestations and live Production schema checks.


## Historical Production readiness snapshot — read-only audit, 24 December 2026 (superseded by the current execution note above)

This was a dated read-only Production and Preview D1 snapshot as of 24 December 2026. It is retained for historical context only; migration, Preview deployment and release facts have since changed as documented in the current execution note above. Every successful SQL query at that time reported `rows_written=0`; no database state was changed.

### What is actually recorded in Production
- Five business records and five contact records.
- Zero explicit contact-permission records, discovery records, conversations, proposals or deals.
- Five service catalogue records; **all five are Draft**, with no published prices or delivery windows.
- One `Restaurant Digital Starter` package is **Draft** at PKR 45,000 and 10–14 working days. These are planning placeholders only, not an approved quote, public price or delivery commitment.
- Agency profile display name is Brandwala Digital Studio; legal name and website fields are blank, and `identity_verified=0`.
- All ten agent roles are `paused` and `enabled=0`; `agents_globally_paused=true`, `outbound_globally_paused=true`, `automation_mode="assisted"`; zero task rows exist.
- Production application migration ledger is `0001`–`0009`; migrations `0010` and `0011` are not applied.

### What is actually recorded in isolated Preview
- Preview ledger is `0001`–`0010`; checksums match the repository migration artifacts. `proposals.tax_evidence_ref` is `TEXT NOT NULL DEFAULT ''`.
- SCOUT migration `0011`, `source_registry.adapter_id` / `adapter_enabled`, and all three SCOUT tables are absent. No migration 0011 write has been performed.
- Latest native Preview is `harbour-table-demo` deployment **#7**, source `7dad6ab7e5d899e2c5a8030b77dc73d7cbd5414a`; it is older than the current application-code baseline and does not run the current PR candidate.
- Preview contains zero businesses, contacts, permissions, discovery records, deals, proposals and tasks; members contains one active Owner. All ten agent roles are paused/disabled; both global pauses are true and automation is assisted.
- The Preview Access app has one Owner-only Allow policy configured; actual browser Owner sign-in and non-Owner denial remain untested.

### Historical code and release evidence — 24 December 2026 snapshot
- PR #30 remains open, Draft and unmerged; see the [live PR](https://github.com/SyedHassanali24/autonomous-sales-hq/pull/30) for the live branch state.
- Current candidate head `0298af3a862e7bac4703ddc8a42893f2858a9fce` passed exact-head CI [#1324](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/51318006242): **80/80 test files and 643/643 tests passed**, dependency audit found **0 vulnerabilities**, and Worker TypeScript/type-generation/build plus D1 integration tests passed.
- The latest application-code baseline is `6108d78cc5da42969563c05923650352e46df214`; subsequent commits through the current PR head are release-documentation-only. The integrated candidate remains undeployed to Preview and Production.
- PR #33's Production manual-only safety change is merged. `main` still requires separately configured branch protection / required checks; a green CI run is not a merge or deployment.
- Server-side safeguards keep Draft services out of the non-privileged catalogue, require Owner activation for packages, and expose proposal readiness only from a confirmed customer discovery/proposal request plus an active, priced package. Proposal creation is blocked until agency identity is Owner-attested with documentary evidence.
- CRM Business Profiles include a printable A4 First-visit conversation card and Field Visit History form. Visit logs are factual attempt records; they do not create discovery, permission, scores, tasks, proposals, messages or outreach.

### Commercial decision
There is **no approved, ready-to-quote offer and no verified first sale**. The PKR 45,000 and 10–14 working-day values remain unapproved planning placeholders. Before any quote, the Owner must finalize agency/trading identity, exact scope and exclusions, delivery capacity, price/economics, payment/cancellation/support terms and applicable tax treatment. A real owner/authorized-manager discovery conversation is separately required to capture the customer's confirmed need and proposal request. Follow-up permission must be recorded only when explicitly granted for the exact channel and purpose.

Do not interpret seeded agent roles, researched prospects, a draft package, passing CI or an internal readiness result as customer acquisition, consent, a sale or permission to contact.


# Brandwala Digital Studio — First Verified Sale Playbook

## Current Production readiness snapshot — read-only audit, 24 December 2026

This fresh read-only Production and Preview D1 audit supersedes earlier snapshots in this playbook. Every successful SQL query reported `rows_written=0`; no database state was changed.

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

### Current code and release evidence
- PR #30 remains open, Draft and unmerged; see the [live PR](https://github.com/SyedHassanali24/autonomous-sales-hq/pull/30) for the live branch state.
- Current candidate head `0298af3a862e7bac4703ddc8a42893f2858a9fce` passed exact-head CI [#1324](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/51318006242): **80/80 test files and 643/643 tests passed**, dependency audit found **0 vulnerabilities**, and Worker TypeScript/type-generation/build plus D1 integration tests passed.
- The latest application-code baseline is `6108d78cc5da42969563c05923650352e46df214`; subsequent commits through the current PR head are release-documentation-only. The integrated candidate remains undeployed to Preview and Production.
- PR #33's Production manual-only safety change is merged. `main` still requires separately configured branch protection / required checks; a green CI run is not a merge or deployment.
- Server-side safeguards keep Draft services out of the non-privileged catalogue, require Owner activation for packages, and expose proposal readiness only from a confirmed customer discovery/proposal request plus an active, priced package. Proposal creation is blocked until agency identity is Owner-attested with documentary evidence.
- CRM Business Profiles include a printable A4 First-visit conversation card and Field Visit History form. Visit logs are factual attempt records; they do not create discovery, permission, scores, tasks, proposals, messages or outreach.

### Commercial decision
There is **no approved, ready-to-quote offer and no verified first sale**. The PKR 45,000 and 10–14 working-day values remain unapproved planning placeholders. Before any quote, the Owner must finalize agency/trading identity, exact scope and exclusions, delivery capacity, price/economics, payment/cancellation/support terms and applicable tax treatment. A real owner/authorized-manager discovery conversation is separately required to capture the customer's confirmed need and proposal request. Follow-up permission must be recorded only when explicitly granted for the exact channel and purpose.

Do not interpret seeded agent roles, researched prospects, a draft package, passing CI or an internal readiness result as customer acquisition, consent, a sale or permission to contact.


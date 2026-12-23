# Brandwala Digital Studio — First Verified Sale Playbook

## Current Production readiness snapshot — 23 December 2026

This read-only Production D1 audit supersedes earlier snapshots in this playbook. Every D1 query reported `rows_written=0`.

### What is actually recorded
- Five business records and five contact records.
- Zero explicit contact-permission records, customer discovery records, conversations, proposals or deals.
- Five service catalogue records exist; **all five are Draft**, with no published prices or delivery windows.
- One `Restaurant Digital Starter` package exists as **Draft** at PKR 45,000 and 10–14 days. These are planning placeholders, not an approved quote, public price or delivery commitment.
- Agency profile display name is Brandwala Digital Studio; legal name and website fields are blank, and `identity_verified=0`. Do not invent a registered identity or mark it verified without exact documentary evidence.
- All ten agent roles are `paused` and `enabled=0`. `agents_globally_paused=true`, `outbound_globally_paused=true`, `automation_mode="assisted"`; zero task rows exist.
- Production application migrations are `0001`–`0009`; migrations `0010` and `0011` and their schema changes are absent from Production.
- Preview D1 has migrations `0001`–`0010`; all ten checksums match current migration-file Git blob SHAs. SCOUT migration `0011` is not applied there.

### Current code and release evidence
- PR #30 remains open, Draft and unmerged; see the [live PR](https://github.com/SyedHassanali24/autonomous-sales-hq/pull/30) for its exact current head.
- Latest verified application-code/test baseline `57bfb265f34d9fb381f4b5b49a558cbf83c90b52` passed exact-head CI [#1277](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/51270612242): **79/79 test files and 582/582 tests passed**, dependency audit found **0 vulnerabilities**, and Worker TypeScript/type-generation/build plus D1 integration tests passed. This includes the SCOUT allowlisted JSON parser, strict UTF-8 validation and request-metadata minimization.
- Subsequent rate-limit hardening changes the configured binding error and missing identity-key behavior to fail closed, with regression tests. That newer code is awaiting exact-head CI; do not treat CI #1277 as validation of these latest changes. PR #30 remains Draft/open/unmerged; PR #33's Production manual-only safety fix is merged, but `main` remains unprotected.
- This remains code-only; the integrated PR #30 candidate is not deployed to the current Preview. Fresh read-only D1 checks on 23 December confirm Preview migrations 0001–0010 and Production migrations 0001–0009; SCOUT migration 0011 is absent from both. Every query wrote zero rows. The previously deployed Preview #12 serves an older source commit. Owner-authenticated browser QA, non-owner denial, responsive/mobile, keyboard and accessibility QA remain outstanding.
- Server-side safeguards keep Draft services out of the non-privileged service catalogue, require Owner activation for packages, and expose proposal readiness only from a confirmed customer discovery/proposal request plus an active, priced package. Proposal creation is also blocked until the agency identity is Owner-attested with documentary evidence.
- CRM Business Profiles include a printable A4 First-visit conversation card and a Field Visit History form. Visit logs are factual attempt records; they do not create discovery, permission, scores, tasks, proposals, messages or customer outreach.

### Commercial decision
There is **no approved, ready-to-quote offer and no verified first sale**. The PKR 45,000 and 10–14 working-day values remain unapproved planning placeholders. Before any quote, the Owner must finalize agency/trading identity, exact scope and exclusions, delivery capacity, price/economics, payment/cancellation/support terms and applicable tax treatment. A real owner/authorized-manager discovery conversation is separately required to capture the customer's confirmed need and proposal request. Follow-up permission must be recorded only when explicitly granted for the exact channel and purpose.

Do not interpret seeded agent roles, researched prospects, a draft package, passing CI or an internal readiness result as customer acquisition, consent, a sale or permission to contact.


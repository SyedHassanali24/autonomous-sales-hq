# Isolated preview provisioning runbook

Status: preparation only. This document does not create or change Cloudflare resources.

## Safety boundary

The existing `autonomous-sales-hq` Worker, its owner-only Access application and its D1 database are production resources. Never point a preview hostname at the production Worker or bind preview code to the production D1 database.

No preview resources should be created until the owner explicitly approves the resource creation step. Keep production unchanged, keep all agents disabled, and keep global outbound paused throughout preview work.

## Verified starting point (2026-12-15)

- Production Worker: `autonomous-sales-hq`.
- Production D1: `autonomous-sales-hq`, UUID `dfbfb388-1e4a-454c-975f-9d66e3dc8428`.
- A production Access application named `Autonomous Sales HQ — Owner Only` protects the existing Worker.
- No separate preview D1 database was found in the account inventory.
- No separate preview Access application was found.
- The existing Worker does not have a Cloudflare Workers Builds configuration, preview branches or preview build triggers.
- The current preview implementation work is in GitHub PR #22. Its CI build is not proof of a deployed preview.

## Required isolated resources

Only after owner approval, create:

1. A separately named Worker, for example `autonomous-sales-hq-preview`, with a distinct `workers.dev` hostname.
2. A new D1 database, for example `autonomous-sales-hq-preview`. Record its database UUID and region; do not reuse the production UUID.
3. A separate Cloudflare Access self-hosted application targeting only the preview Worker hostname.
4. An owner-only Allow policy for the preview Access application. Do not use Everyone or a broad email-domain rule.
5. Preview Worker bindings:
   - `DB` → preview D1 database only.
   - `ACCESS_ISSUER` → preview Access team's issuer URL.
   - `ACCESS_AUDIENCE` → preview Access application's audience tag.
   - Static assets → the preview build's own assets.
6. A separate deployment credential or least-privilege token if the chosen release workflow requires one. Never place credentials in source control or chat.

Do not copy production users, sessions, contacts, prospects, messages, proposals, deals, secrets or other customer data into preview. Use synthetic test records only.

## Provisioning and verification order

1. Confirm the owner approved creation of the preview Worker, D1 database and Access application.
2. Create the preview D1 database and record its UUID.
3. Create the preview Worker with a distinct name and hostname.
4. Create the preview Access application and owner-only policy for that exact hostname.
5. Set the preview-only issuer and audience bindings from the preview Access application. Do not modify production bindings.
6. Bind the preview Worker to the preview D1 database and its own static assets.
7. Reconcile the Preview application migration ledger only after explicit owner approval. The current Preview is missing the 0002_migration_tracking row and has literal pending checksums for migrations 0003–0009, even though the expected schema objects are present. Insert 0002 with the verified migration file hash and update 0003–0009 only after checking their exact current Git blob SHAs. Verify all eight rows. This ledger reconciliation is separate from schema migration.
8. After a separate explicit owner approval, apply only the reviewed 0010 tax_evidence_ref column change and its exact ledger row. Never use a blanket migrations command or target production D1.
9. Deploy the integrated Preview only through the manual owner-gated workflow after the ledger reconciliation and migration 0010 have both been independently verified. The workflow requires dispatch on main, the owner account, a release reference, and the three boolean inputs preview_ledger_reconciled, preview_migration_0010_applied, preview_deploy_approved. It does not execute migrations.
10. Verify the preview URL redirects unauthenticated users to Access and allows only the approved owner identity.
11. Verify preview JWTs are accepted by preview and rejected by production; production JWTs are rejected by preview.
12. Verify the preview Worker is bound to the preview D1 UUID and that no production database binding is present.
13. Verify demo routes and smoke tests. Confirm no CRM mutations, no real outbound integrations, no scheduled agent activity and no public exposure.
14. Record resource IDs, timestamps, test results and rollback steps in the release record.

## Required negative tests

- Unauthenticated preview API request → 401 or Access sign-in challenge.
- Authenticated identity without preview membership → 403.
- Production Access token presented to preview verifier → rejected.
- Preview Access token presented to production verifier → rejected.
- Preview write attempt against a production database → impossible by binding configuration.
- Preview agent/outbound activation → blocked.
- Demo route request must not create CRM leads, conversations, proposals or deals.
- Preview deployment must not change the production Worker version, production Access application or production D1.

## Rollback

If any isolation test fails, stop preview testing and do not loosen Access policies. Disable or delete only the preview resources after recording evidence and confirming no production resource is referenced. Never roll back by changing production Access, production D1 or production Worker bindings.

## Exit criteria

Preview is ready for owner review only when all positive and negative tests pass, the preview resource IDs are recorded, the owner-only policy is confirmed, and the production Worker/version/database are unchanged. Preview readiness does not authorize merging PRs, production deployment, sales outreach, or agent activation.

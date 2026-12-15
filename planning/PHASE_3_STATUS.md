# Phase 3 implementation status

## CRM and research
- Businesses can be created, searched, updated and moved through a pipeline.
- Business detail includes contacts, sources and activity.
- Contacts are separate from marketing permission.
- Owner can record explicit contact permission evidence; Owner/Admin can withdraw an existing permission.
- Channel matching is enforced: email permission needs an email contact; phone/WhatsApp needs a phone; website chat needs a public source reference.
- Lead score is explainable and records individual weighted factors.
- Source registry defaults to under review and automation disabled. Owner-only approval; automation only for documented API sources with HTTPS terms.
- Sources can only be linked to a business when the registry entry is approved and the source URL host matches.

## Sales record integrity
- Customer acceptance is recorded separately from payment.
- A deal starts in pending_payment.
- The business cannot be manually marked Won.
- Only Owner can record payment evidence and verify a sale.
- The system marks Won only after accepted-scope reference, payment evidence reference and valid paid date are present.
- This records an owner-verified event; it is not a payment processor.

## Live D1
- Migration 0004 (source registry) applied and verified.
- Migration 0005 is not yet applied.
- Agents remain disabled.
- Services remain draft.
- Global outbound pause remains enabled.

## Remaining
- GitHub CI for the latest payment workflow commit.
- Apply migration 0005 after its CI passes.
- Cloudflare Worker deployment and Access Worker application/policy.
- Source adapter, dry-run discovery schedule, campaign controls and actual sales outreach remain disabled until separately implemented and verified.
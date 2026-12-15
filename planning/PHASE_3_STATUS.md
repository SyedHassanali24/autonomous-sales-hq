# Phase 3 implementation status

## Source registry foundation
- D1 source_registry table added.
- Source records carry type, terms URL, collection method, review status, rate limit and daily quota.
- New sources default to under_review and automation_allowed=0.
- Only an owner may approve or block a source.
- Automated use is permitted only for an owner-approved documented API with an HTTPS terms URL and explicit automation_allowed=true.
- Manual research, referrals and owner-provided sources are not treated as automated scraping permission.
- Existing business research records can optionally link back to a registry entry.

## Next
- Connect one data source only after its terms and allowed use are reviewed.
- Build a dry-run lead discovery adapter with quotas, deduplication and provenance.
- No external communications are enabled.

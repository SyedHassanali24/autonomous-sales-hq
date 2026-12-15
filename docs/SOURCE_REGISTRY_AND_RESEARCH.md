# Phase 3 — CRM, Services and Source Governance

This phase turns the dashboard shell into a usable manually operated CRM and establishes controls for future lead discovery.

## Included
- Business records with duplicate checks and pipeline stage changes.
- Contact records separate from businesses.
- Per-business source evidence, timestamps and review status.
- Owner-only contact permission evidence recording and withdrawal.
- Explainable weighted lead score and priority.
- Source registry with terms URL, access method, review status, quotas and explicit automation permission.
- Service catalog management with draft-first publication.

## Source policy
A public contact detail is not, by itself, consent to marketing. A source being publicly accessible does not automatically permit commercial automation. All new source registry entries start under review with automation disabled. Only an owner can approve a source. Automated adapters may later use only approved documented APIs for which permitted use and terms have been reviewed and recorded.

## Exit criteria
- Owner can create business, contact and source records manually.
- Duplicate detection and detail timeline work.
- Contact permission evidence can be recorded and withdrawn; no messaging is sent by these actions.
- Lead score is explainable and stored with factors.
- No automatic discovery runs until a registry item is explicitly approved and an adapter is separately enabled.

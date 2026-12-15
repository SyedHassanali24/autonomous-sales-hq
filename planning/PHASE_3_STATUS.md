# Phase 3 implementation status

## CRM and research
- Business create/search/detail/update and pipeline stages.
- Contact records and public source provenance are stored separately.
- Owner-only channel permission evidence recording and Owner/Admin withdrawal.
- Channel matching: email requires an email contact; WhatsApp/phone requires a phone; website chat requires a source reference.
- Weighted lead scoring is stored with its factors and explanation.
- Source registry: owner-reviewed terms, access method, quota and status; new sources default to under review with automation disabled.
- Business source records can link only to an approved registry source with a matching hostname.
- Compliance dashboard exposes the owner source registry and approval controls.

## Services
- Five starter service categories remain drafts.
- Service packages can be created as drafts with scope, price and delivery window.
- Only the owner can activate a service or publish a package; a service must be active before its package is published.

## Sales record integrity
- Accepted scope reference and payment evidence are stored separately.
- Deals remain pending_payment after acceptance.
- The business cannot be manually marked Won.
- Only the owner can verify payment evidence and paid date.
- Overview revenue metrics include only Won deals with verification_status='verified'.
- The app stores evidence references, not card/bank credentials; owner is responsible for independent verification.

## Live D1
- Database: autonomous-sales-hq, APAC.
- Migrations 0001–0005 applied and recorded.
- Application tables include members, source_registry, service_packages, payment-verification columns and migration records.
- No members/owner bootstrapped yet; owner bootstrap requires Cloudflare Access sign-in.
- Ten agents disabled; services/packages remain drafts; global outbound pause enabled.

## CI and deployment
- GitHub Actions run 49482739373 (commit 0c811d7): success across install, typecheck, tests and Cloudflare build.
- Dedicated Cloudflare Access organization and Email One-Time PIN provider are configured.
- Worker is not deployed. GitHub Actions deployment requires CLOUDFLARE_API_TOKEN repository secret and manual workflow run.
- Worker-specific Access app and owner exact-email Allow policy are pending deployment and owner-email selection.

## Not yet active
- No lead-discovery adapter or agent scheduler is running.
- No outbound email/WhatsApp messaging is connected.
- No real prospect/contact data has been loaded.
- No customer payment or sale is recorded.

## Next gates
1. Add CLOUDFLARE_API_TOKEN to GitHub Actions secrets and run Deploy to Cloudflare.
2. Create a Worker Access application with an Allow policy for the owner's exact sign-in email.
3. Sign in and bootstrap the first owner.
4. Configure owner-approved services and packages.
5. Build the idempotent scheduler and dry-run tasks.
6. Select/review one permitted business data source and build its adapter.
7. Implement inbound conversations and consent-checked outreach.
8. Run a small first-sale pilot through accepted scope and verified payment.
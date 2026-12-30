# Integrated Preview — Owner and Access QA checklist

**Status:** Prepared; not an approval to deploy, change Cloudflare Access, apply D1 migrations, enable SCOUT, or contact customers.

**Live release snapshot — 30 December 2026:** Last PR #30 head with completed exact-head CI is `991a528484f2b88f9f450992ac6732bb672d5c84`; CI #1498 passed on that exact SHA. The Worker runtime candidate is `4fae41029c206f1ed98d98317a7eb0a8b67c19bb`. Subsequent status-documentation commits are docs-only and must complete their own CI before that latest PR head is treated as revalidated. The stable Preview is still deployment #11 on older source `aa5721d64a281b3ac19bd461c5965cad12c80c8d`; the candidate is **not deployed**. Do not perform the browser steps below against deployment #11 as evidence for the integrated candidate. First complete independent PR review and the separately owner-approved Preview workflow; then start this checklist against the exact new deployment SHA and its workflow URL. Owner browser sign-in, non-Owner edge denial and page/network checks remain **NOT RUN**.

**Live release snapshot — 30 December 2026:** PR #30 current head is `991a528484f2b88f9f450992ac6732bb672d5c84`; runtime candidate is `4fae41029c206f1ed98d98317a7eb0a8b67c19bb`. The stable Preview is still deployment #11 on older source `aa5721d64a281b3ac19bd461c5965cad12c80c8d`; the current candidate is **not deployed**. Do not perform the browser steps below against deployment #11 as evidence for the integrated candidate. First complete independent PR review and the separately owner-approved Preview workflow; then start this checklist against the exact new deployment SHA and its workflow URL. Owner browser sign-in, non-Owner edge denial and page/network checks remain **NOT RUN**.

Use this checklist only after a separately approved Preview deployment has completed successfully. It is specific to the isolated Harbour Table Preview, not the Production Worker or public AFSANA site.

## 1. Deployment identity gate

Before opening the browser, retain the successful manual Preview workflow summary and independently confirm:

- The deployed source SHA exactly matches the Owner-approved PR #30 head.
- The deployment is the `harbour-table-demo` Preview, not a Production Worker deployment.
- Cloudflare confirms `APP_ENV=preview`.
- The D1 binding is the dedicated Preview database `5498bec6-1d49-4ce7-89c5-f61761670ad2`.
- The Access audience and both isolated rate-limit bindings match the Preview workflow's expected values.
- The workflow's read-only migration/schema preflight passed. It must not apply migrations itself.

Stop if any identity, binding, source SHA, or environment value differs. Do not try Production URLs as a workaround.

## 2. Cloudflare Access policy confirmation

A read-only Cloudflare account inspection on 24 December 2026 found the Preview Access application named `Autonomous Sales HQ Previews — Owner Only`, with the dedicated Preview audience and a single Allow policy named `Allow only workspace owner`. Its Include rule is one exact-email selector; it has no Everyone selector, and its Exclude and Require lists are empty.

Before browser QA, inspect the Preview app's policy in Cloudflare and confirm its exact email value matches the intended Owner login identity. Do not assume the policy name proves the configured email is correct. Do not copy that email into public notes or screenshots. Also verify that the app's allowed identity provider is the intended one.

A further read-only reconciliation on 24 December 2026 compared the exact-email selector against the active Owner record in the dedicated Preview D1 database: exactly one active Owner exists and the selector matches that Owner. The Preview application allows exactly one identity provider, which resolves to **Email One-Time PIN**. The Access policy has one Allow rule, no Everyone selector, and empty Exclude/Require lists. No email address is reproduced here. This is a point-in-time configuration check; repeat the comparison and browser login test if either the Owner member or Access policy changes.

**Policy-maintenance note:** the live policy currently reports `reusable=false`, which Cloudflare documents as an older app-scoped (legacy) policy. It is not itself an access bypass. Do not convert it, replace it, or alter its selector as part of this QA; that requires separate explicit approval and a planned policy transition. See Cloudflare's current [Policy Management](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/policy-management/) documentation. The Production Access application also has a separate app-scoped legacy policy and must remain untouched.

## 3. Owner sign-in and read-only checks

1. Open the exact stable Preview URL from the successful workflow summary in a fresh browser profile.
2. Complete the Cloudflare Access login with the Owner identity that is explicitly allowed by the Preview Access application.
3. Confirm that the Sales HQ application loads and that the signed-in workspace identity resolves to the Owner role.
4. Open these read-only routes in the same authenticated profile:
   - `/api/health` — expect HTTP 200 and JSON showing `environment: "preview"`, `database: "ready"`, `outbound: "paused"`, and `agents: "disabled"`.
   - `/api/auth/me` — expect HTTP 200 and `member.role: "owner"`.
   - `/api/agents/scout/candidates?limit=1` — expect HTTP 200. An empty candidate list is acceptable; this is only a read.
   - `/api/agents/scout/runs` — expect HTTP 200. An empty run list is acceptable; this is only a read.
5. Refresh the app once and confirm the Owner identity remains valid. Do not change workspace settings or team membership as part of this QA.

A successful `/api/health` response alone is not proof that Owner authentication works. The Owner `/api/auth/me` response is a separate required check.

## 4. Owner UI — SCOUT quota presentation (read-only)

Only after the exact-current-head Preview is deployed and the Owner is signed in:

1. Open Compliance → Source Registry and inspect the Owner-only registration form.
2. Enter the exact SCOUT endpoint `https://overpass.private.coffee/api/interpreter` in Base URL, but **do not submit the form**.
3. Confirm the form displays/prefills a rate limit of **1 request per minute** and a daily item limit of **10**; labels/help text must identify the SCOUT safety ceiling.
4. If an exact SCOUT source row is already present, inspect its displayed rate/daily values and the Owner quota editor's maximums. Do not change or save them.
5. Confirm the ordinary non-SCOUT source form still advertises its generic configuration range (up to 60/minute and 1,000/day) without implying those values apply to SCOUT.

This section is presentation QA only. Do not click Register, Save quotas, Approve API automation, Enable SCOUT adapter, or Run SCOUT. Do not send any provider request. If the endpoint selection fails to show 1/10, record the screen and stop; do not attempt to correct live data during QA.

## 5. Non-Owner denial at the Access edge

The current Preview Access policy is intended to allow the Owner only.

1. Sign out of the Owner's Cloudflare Access session.
2. Use a separate private browser profile with an identity that is not on the Preview Owner allow policy.
3. Open the same exact Preview URL.
4. Confirm Cloudflare Access denies or challenges the identity before the Sales HQ application is served. The non-Owner must not see the app shell or authenticated workspace data.

Do not broaden the Preview Access policy just to make this test pass. If the intended non-Owner test identity is unexpectedly admitted, stop and review the Access policy before proceeding.

Application role checks are also covered by the automated Worker HTTP integration suite: authenticated non-Owner roles are denied Owner-only operations. The edge-denial check above independently confirms the Preview Access application policy.

## 6. Safety checks — no writes

During this QA, use GET/read-only views only. Do **not**:

- run or approve a SCOUT source, activate an agent, enable a schedule, or invoke a provider query;
- import a candidate, create a business/contact, change a member role, or alter source approval;
- send email, WhatsApp, campaign, proposal, or any customer message;
- modify Access policies, secrets, D1 data, Worker variables, or migration ledgers;
- dispatch another deployment or apply a migration.

Keep global scheduler and outbound pauses enabled. This checklist does not grant authority to enable anything.

## 7. Record evidence without secrets

Record only:

- Preview deployment ID, stable Preview URL, exact source SHA, and workflow run URL;
- timestamp in Asia/Karachi;
- `/api/health` HTTP status and the four expected JSON values;
- `/api/auth/me` HTTP status and role (do not copy the person's email into a public report);
- non-Owner edge result (blocked/challenged before app load);
- whether the UI loaded and refreshed successfully.

Never capture or paste Access JWTs, cookies, authorization headers, API tokens, or secret values. A screenshot must not expose them.

## 8. Pass criteria

Preview Owner-access QA passes only when all of the following are true:

- exact deployment/source/binding identity is verified;
- the Owner completes Access login and `/api/auth/me` returns `200` with role `owner`;
- Preview `/api/health` reports the Preview environment, ready database, paused outbound, and disabled agents;
- a non-Owner identity is blocked by the Owner-only Access policy before application access;
- the application remains usable after refresh; and
- no deployment, migration, agent activation, provider request, database mutation, or outbound message occurred during QA.

Any mismatch is a **fail/stop**, not a reason to relax authentication or continue with a different environment. Log the exact failed check and return to the Owner for a separate decision.

# Brandwala Client-First AI Agency Blueprint

**Status:** Proposed product design; not implemented or enabled by this document.
**Product:** Autonomous Sales HQ
**Customer-facing brand:** Brandwala Digital Studio
**Primary principle:** The client should describe an outcome in ordinary language. Brandwala should guide the client through the minimum necessary decisions, then prepare and deliver approved work with visible progress.

## 1. Product promise

> Tell Brandwala what you want to achieve. Get a clear plan, a working preview, transparent pricing and managed delivery.

Do not compete on generic website scans, SEO scores or AI chat alone. Those are supporting capabilities. The differentiator is a continuous, accountable service journey:

**Understand → Recommend → Demonstrate → Quote → Approve → Build → Test → Handover → Improve**

The platform must never promise that an AI can complete work that has not been built, tested or connected to a real provider. Show evidence and delivery status for each stage.

## 2. Client experience: one simple front door

The client-facing experience should start with one large prompt:

**“What would you like to improve in your business?”**

Suggested example prompts:
- “I need a professional website.”
- “I want to answer customer questions automatically.”
- “I want more enquiries from Google.”
- “I need better product or service graphics.”
- “I am not sure. Help me decide.”

The AI intake assistant then asks one short question at a time, remembers answers within the enquiry, and avoids technical jargon. It should collect only what is needed:
1. Business name and location (website or social link optional).
2. Desired business outcome and the current problem.
3. Who the service is for and the most important customer action.
4. Preferred deadline and budget range (both may be “not sure”).
5. Existing assets, access constraints and any must-keep details.
6. Permission to save the enquiry and the client's preferred reply channel.

At any point the client can ask for a human, edit an answer, pause, or request deletion according to the published retention policy. AI identity must be disclosed clearly.

## 3. Signature differentiator: Business Transformation Studio

This is not just an audit report. It turns the discovery into a concrete, reviewable work sample.

For an eligible request, prepare:
- A concise business brief based on client-provided facts and clearly labelled public observations.
- Three prioritized opportunities with reasons, effort and expected outcome (not guaranteed revenue).
- A tailored service recommendation with alternatives.
- A clickable or viewable concept/demo where feasible.
- A scope preview: deliverables, exclusions, dependencies, timeline assumptions and acceptance criteria.
- A transparent estimate or a request for missing information when pricing cannot safely be calculated.

A demo must be labelled as a concept, use synthetic/sample data where appropriate, avoid copying protected third-party assets, and never be published to the client's live systems without explicit authorization.

## 4. AI specialist roles and handoffs

Use a single orchestrator with bounded specialist tasks, not a collection of uncontrolled always-on agents.

| Specialist | Responsibility | Required output |
|---|---|---|
| Client Guide | Intake, plain-language questions, AI disclosure | Structured client brief |
| Strategy Planner | Translate goal into outcomes and service options | Prioritized plan and assumptions |
| Experience Designer | Draft page structure, content direction and visual concept | Reviewable design brief/prototype |
| Build Engineer | Implement only approved scope in an isolated workspace | Versioned build and change summary |
| Growth Specialist | Prepare SEO/content/analytics recommendations | Action plan with evidence |
| QA Reviewer | Test functionality, responsive behavior, accessibility and security basics | Pass/fail checklist and defects |
| Delivery Manager | Track milestones, blockers, client decisions and handover | Client-visible status and handover pack |
| Client Success | Handle support requests and improvement opportunities | Categorized support ticket and response draft |

Every task must have an owner, input evidence, expected output, status, retry policy and audit trail. A specialist cannot approve its own high-impact output.

## 5. Client portal: five simple areas

Keep navigation understandable for non-technical business owners:

1. **Home** — current status, next action and key dates.
2. **My Project** — scope, milestones, tasks and blockers.
3. **Messages** — AI-labelled conversation, human handoff and decision history.
4. **Files & Previews** — drafts, demos, deliverables and version history.
5. **Support** — request help, report a problem and request a change.

The client should see one clear next action at a time. Avoid exposing internal agent names, database states, technical logs or complex project-management terminology.

## 6. Commercial and approval workflow

The platform may prepare recommendations and drafts, but the following gates are mandatory:

- **Lead capture:** client consents to storing the enquiry and chooses a response channel.
- **Quote:** owner-approved price, currency, taxes, scope, exclusions, delivery capacity, payment terms and validity.
- **Contract:** approved terms and client acceptance are recorded before work begins.
- **Payment:** payment status is verified by an authorized person or trusted payment integration; never infer payment from a client message.
- **Scope changes:** client requests are estimated and approved before additional work starts.
- **Publishing/access:** separate explicit client authorization for domain changes, production deployment, account access or external integrations.
- **Outbound communication:** respect channel-specific permission, suppression and applicable platform rules; owner approval remains required until a separately reviewed policy explicitly permits a narrower automation.
- **Refunds, cancellations, legal/tax decisions and sensitive account changes:** human review.

No silent upgrades, hidden recurring charges, fabricated scarcity, guaranteed rankings or guaranteed revenue claims.

## 7. Delivery workflow and definition of done

Each project template should define:
- Approved scope and exclusions.
- Required client inputs and access.
- Milestones, estimates and dependencies.
- Build/test environments and rollback path.
- QA checks appropriate to the service.
- Client acceptance criteria.
- Handover items, credentials transfer method and support window.
- Post-delivery measurement plan.

A project is not “complete” merely because an agent task succeeded. It is complete only when required QA passes, deliverables are available, client acceptance is recorded where applicable, and handover is finished.

## 8. Differentiating service packages

Start with a small, honest catalogue rather than claiming to do everything:
- **Launch:** professional website or landing page with clear enquiry path.
- **Connect:** business-specific chatbot and supported integrations.
- **Grow:** SEO foundations, content plan and measurement setup.
- **Create:** brand graphics and campaign assets.
- **Care:** maintenance, updates, support and monthly improvement review.

Each package must have owner-approved scope, exclusions, pricing, capacity and delivery terms before it becomes purchasable. Combine packages only when dependencies and responsibilities are clear.

## 9. Trust, privacy and security requirements

- Clearly identify the assistant as AI; provide a human handoff.
- Collect the minimum data needed; publish retention, deletion and privacy terms.
- Do not request passwords in chat. Use scoped, revocable authorization flows.
- Keep client workspaces and files isolated by tenant and project.
- Separate demo, staging and production resources.
- Use least-privilege access, secret storage, audit events and rate limits.
- Treat uploaded files, websites and third-party content as untrusted input.
- Require human review for legal, tax, financial, security-sensitive and public-facing claims.
- Record provenance for facts, estimates and generated assets.
- Provide clear failure states and never claim an integration, deployment or message succeeded without confirmation.

## 10. Recommended implementation sequence

### Phase A — Simple client front door
- Public service explanation and one-question-at-a-time intake.
- AI disclosure, consent, save/resume and human handoff.
- Structured brief stored separately from the internal CRM.
- Owner inbox for reviewing enquiries.
- Tests for validation, consent, access control, privacy and tenant isolation.

### Phase B — Transformation Studio
- Convert approved brief into a plan, scope and demo request.
- Generate a reviewable concept in an isolated environment.
- Track source evidence and label assumptions.
- Owner approval before sending quote or sharing external links.

### Phase C — Quote-to-project
- Owner-controlled pricing and capacity rules.
- Proposal acceptance and payment verification.
- Project templates, milestones, client portal and change requests.
- Audit-safe project handover.

### Phase D — Assisted delivery specialists
- Integrate real build/design/SEO tools one at a time.
- Add isolated workspaces, CI checks, preview deployments and QA evidence.
- Human sign-off before production publishing.
- Usage limits, provider cost visibility and graceful fallback.

### Phase E — Client success and continuous improvement
- Support ticketing, service health and scheduled reports.
- Outcome metrics agreed with each client.
- Renewal/maintenance recommendations with explicit consent.
- Client feedback and post-project learning loop.

## 11. Acceptance criteria for the first client journey

The first end-to-end release is acceptable only when:
1. A new client can explain their goal without understanding technical service names.
2. The assistant asks concise, relevant questions and allows “not sure”.
3. The client can review, correct and submit their brief.
4. Consent and contact-channel preferences are recorded separately from public contact details.
5. The owner can review the enquiry and approve a tailored next step.
6. The client receives a clear scope/estimate only after owner approval.
7. A demo is isolated, labelled and cannot alter the client's live website.
8. Every message/action is traceable; no unapproved outbound action occurs.
9. The client can see progress, blockers and the next required decision.
10. QA evidence and a handover checklist are required before marking delivery complete.

## 12. Current reality and explicit non-claims

The existing Autonomous Sales HQ is a human-supervised internal sales operations candidate. Its ten role handlers are bounded deterministic workflows, not ten live autonomous AI workers. There is no enabled LLM provider, public client portal, live client-facing conversation channel, automatic project builder or production delivery pipeline in the current release. The roadmap above is a proposed product direction, not a claim that these capabilities already exist.

All implementation must preserve the existing default-off agent state, global outbound pause, separate Preview/Production environments and explicit owner approvals. No Production deployment, schema migration, external customer contact, provider spend or live client-system change is authorized by this document.

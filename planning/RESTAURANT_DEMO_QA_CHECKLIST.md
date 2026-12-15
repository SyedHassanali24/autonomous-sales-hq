# Restaurant Digital Starter Demo — QA Checklist

**Route:** `/demo/restaurant-starter`  
**Demo business:** Harbour Table (fictional)  
**Branch:** `feat/restaurant-starter-demo`

This checklist is a release gate. A checked item must be tested and observed; source inspection or a successful build alone is not evidence of browser behavior.

## 1. Access and isolation

- [ ] Open the demo route in a signed-out/private browser session. Confirm Cloudflare Access blocks the request or presents the configured Access sign-in flow.
- [ ] Sign in with an identity allowed by the existing Cloudflare Access policy. Confirm the existing Access gate completes before the demo renders.
- [ ] Confirm a signed-in but non-member identity is handled by the existing membership gate, if the workspace policy requires membership.
- [ ] Confirm navigating directly to `/demo/restaurant-starter` does not render the demo before authentication resolves.
- [ ] On a workspace with no owner member yet, confirm the first-time bootstrap gate appears instead of the demo; do not click its activation button as part of demo-only QA because bootstrap creates the initial owner record.
- [ ] Confirm the demo route does not trigger CRM workspace refresh/API calls after authentication.
- [ ] Confirm no demo interaction creates CRM records, analytics events, bookings, enquiries, payments, or outbound messages.
- [ ] Confirm no agent or scheduler is activated and global pause settings remain unchanged.

## 2. Desktop layout and interaction

- [ ] Check at 1280px and 1440px viewport widths; no horizontal overflow or clipped content.
- [ ] Check header links navigate to Home, Menu, Our Story and Visit sections.
- [ ] Check Explore menu and Plan your visit links land at the intended sections.
- [ ] Select each menu category and confirm only matching dishes render; All restores the full sample menu.
- [ ] Confirm selected category exposes the correct pressed state to assistive technology.
- [ ] Confirm keyboard users can reach all links and category controls and see a visible focus indicator.
- [ ] Confirm the disabled enquiry control cannot submit or navigate.

## 3. Mobile layout and interaction

- [ ] Check at 360px, 390px and 430px viewport widths; no horizontal overflow.
- [ ] Open and close the mobile navigation using its toggle; verify `aria-expanded` changes correctly.
- [ ] Follow a mobile navigation link; confirm the menu closes and the intended section is reached.
- [ ] Check menu filters wrap without clipping and remain comfortably tappable.
- [ ] Check dish names, descriptions and prices remain readable without overlap.
- [ ] Check footer content wraps cleanly and remains reachable.

## 4. Accessibility and resilience

- [ ] Verify heading order and landmark structure with browser accessibility tools.
- [ ] Verify text/background contrast for body text, muted text, buttons and active filters.
- [ ] Verify focus visibility and logical keyboard order.
- [ ] Enable reduced motion at OS/browser level; confirm no essential information or interaction depends on animation.
- [ ] Test at 200% zoom; content remains usable without two-dimensional scrolling for ordinary page content.
- [ ] Check browser console for runtime errors and failed requests.

## 5. Content and privacy

- [ ] Confirm the fictional-demo ribbon and disclaimers are visible.
- [ ] Confirm every dish, price, address, phone number and opening-hours statement remains clearly fictional/sample-only.
- [ ] Confirm no real prospect, customer or AFSANA branding/assets appear.
- [ ] Confirm no third-party font, image, analytics or tracking request is made by the demo.
- [ ] Confirm no working enquiry, reservation or ordering path is presented.

## 6. Release decision

- [ ] Automated CI passes on the final PR head SHA.
- [ ] Manual desktop and mobile checks above are completed and evidence recorded.
- [ ] Owner reviews the demo and explicitly approves any merge.
- [ ] Separate explicit owner approval is obtained before any public deployment.

**Source review note:** The route performs the `/api/auth/state` identity/member check first. When the member is ready, the `isRestaurantDemoRoute` condition skips `refreshWorkspace()`. A first-time `bootstrap_required` identity sees the workspace bootstrap gate, which is a separate state-changing owner setup action and must not be triggered during demo-only QA.

**Current status (15 Dec 2026):** GitHub Actions CI passed on commit `23d1ae4d0bd7cce23d1d8d98cbeef37cf1ffb1de` (run `49590816097`): dependency installation, TypeScript/Worker types, unit tests and Cloudflare production build all succeeded. Source review confirms the auth-state check and demo-route workspace-refresh bypass, but does not prove browser behavior. Manual browser/device QA, owner review, merge and deployment are outstanding. Do not describe the demo as live or production-ready until those gates are completed.

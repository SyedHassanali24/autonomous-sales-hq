# Internal Restaurant Demo — Build Specification & Acceptance Gates

**Project:** NEXORA Sales HQ / Brandwala Digital Studio  
**Date:** 2026-12-15  
**Status:** build-ready specification; not a customer deliverable  
**Demo identity:** "Harbour Table" — fictional restaurant name and invented sample menu. Do not use any real prospect's brand, logo, menu, photographs, contact details or reviews.

## 1. Objective

Build a self-contained demonstration of the proposed Restaurant Digital Starter so the owner can assess quality, measure actual build effort and test the agreed scope before approving a package or quoting a prospect.

The demo is not a live customer website, sales claim, production launch or proof of business results.

## 2. Repository and runtime boundaries

- Keep the demo inside the existing NEXORA Sales HQ repository and existing Cloudflare Workers + Static Assets architecture.
- Do not create a new Worker, D1 database, R2 bucket, paid service, external CMS or third-party integration.
- Do not alter the existing CRM, prospects, source registry, permissions, conversations, proposals, deals, owner identity, pricing, service activation or agent settings.
- Do not add demo records to D1. All demo content must be local static fixture data.
- No outbound links that send messages, forms that transmit personal data, analytics beacons, checkout or payments.
- Keep the existing owner-only Cloudflare Access boundary. Do not publish a public demo route without a separate owner decision.
- Prefer a clearly isolated route/component and styles. Do not replace or redesign the existing dashboard.
- No AFSANA assets, code, domain, database or Worker may be used.

## 3. Fictional demo content

Use a fictional Karachi restaurant called **Harbour Table**. Mark the demo discreetly as "Concept demo — fictional sample content".

Suggested sample sections:
- Home: short welcome, cuisine descriptor and opening-hours sample clearly labelled fictional.
- Menu: text-based categories and dish names with sample PKR prices; do not use photos as the only way to read a dish or price.
- Gallery: neutral generated/placeholder imagery only, with descriptive alt text; no scraped restaurant photos.
- About: concise sample story, labelled fictional.
- Contact: sample address and phone clearly labelled "Demo data — not a real location or number"; map is a non-interactive visual placeholder or omitted.
- Enquiry: show a disabled sample CTA or local-only confirmation preview; it must not send WhatsApp, email or form data.

Do not imply that the fictional restaurant exists, is a customer, or endorsed the agency.

## 4. UX and accessibility requirements

- Mobile-first, responsive from narrow 320 CSS-pixel viewports upward.
- Readable menu entries as selectable text; never make menu content available only in a PDF or image.
- Clear dish name, description (if provided) and price alignment.
- Simple, consistent navigation with visible labels and a clearly indicated current section.
- Semantic landmarks, ordered headings, keyboard operation, visible focus and meaningful link/button labels.
- Text alternatives for meaningful images; decorative images use empty alt text.
- Sufficient text/background contrast; don't rely on colour alone for state.
- Touch targets should be comfortably usable on mobile; aim for 44–48 CSS px.
- Allow browser zoom and text resizing; no fixed-width content causing horizontal scrolling.
- Respect reduced-motion preferences; no essential information conveyed only by animation.
- Avoid autoplay audio/video and heavy third-party scripts.
- Optimize image dimensions and loading; test on a throttled mobile connection.

Guidance references:
- W3C WAI menu structure: https://www.w3.org/WAI/tutorials/menus/structure/
- W3C WAI menu styling: https://www.w3.org/WAI/tutorials/menus/styling/
- MDN mobile accessibility: https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Accessibility/Mobile
- web.dev accessible responsive design: https://web.dev/articles/accessible-responsive-design

## 5. Functional acceptance criteria

The demo passes only when all applicable checks pass:

1. Home, Menu, About and Contact sections load and navigation works.
2. Menu category navigation/filter works without hiding content from keyboard or assistive technology.
3. Menu text and sample prices are readable at 320px width and at 200% zoom.
4. Contact details are visibly labelled as fictional demo data.
5. No real phone, email, address, customer data or prospect identity appears.
6. No form, button or link sends a real message, opens a real payment flow or writes to D1.
7. Every visible control has a meaningful action; otherwise it is clearly disabled or rendered as non-interactive text.
8. Images have appropriate alternatives and do not cause layout shifts.
9. No console errors, failed network calls, broken links or horizontal overflow at tested widths.
10. Existing dashboard routes, auth checks, CRM pages and API behaviour remain unchanged.

## 6. QA matrix

| Test | Viewports / method | Pass condition |
|---|---|---|
| Small mobile | 320×640 and 360×800 | No horizontal scroll; text and controls usable |
| Common mobile | 390×844 | Layout and menu navigation work |
| Tablet | 768×1024 | Layout adapts without awkward stretching |
| Desktop | 1366×768 | Content width remains readable |
| Zoom | 200% browser zoom | No clipped content or lost functionality |
| Keyboard | Tab, Shift+Tab, Enter, Space, Escape where relevant | Logical order, visible focus, controls usable |
| Reduced motion | OS/browser reduced-motion setting | Nonessential motion reduced/removed |
| Network | Mobile throttling | Core text content loads before optional imagery |
| Security | Network panel and D1 audit | No external sends, no D1 writes |
| Regression | Existing dashboard and API smoke tests | No unrelated route/API changes |

## 7. Time tracking

Record actual time per workstream:
- component and route setup;
- visual design and responsive layout;
- menu fixture and rendering;
- image preparation/optimization;
- accessibility and keyboard QA;
- responsive/device QA;
- regression checks;
- fixes and handover.

Do not backfill estimated hours as actual hours. Record start/end time and a short note for each workstream. Compare actuals with the 25–37 hour planning estimate in the costing model.

## 8. Definition of done

- Demo is isolated and owner-accessible only.
- Fictional content is clearly labelled.
- No CRM/D1/outbound side effects occur.
- All acceptance criteria and QA checks are recorded.
- Existing application regression checks pass.
- Actual effort is logged.
- Owner reviews the demo and explicitly approves any package scope, pricing, identity, support terms and customer-facing use.

## 9. Explicit non-goals

No customer outreach, prospect visit, lead creation, contact enrichment, consent inference, agent activation, package publication, proposal generation, domain purchase, paid hosting, R2 use, public deployment, or production customer handover is authorized by this specification.

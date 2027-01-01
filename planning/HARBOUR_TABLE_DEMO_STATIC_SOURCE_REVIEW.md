# Harbour Table Demo — Static Source Review

**Review date:** 15 December 2026  
**Branch:** feat/harbour-table-demo  
**Review type:** read-only source inspection; not a browser or assistive-technology test.

## Files inspected

- `src/client/HarbourTableDemo.tsx`
- `src/client/harbour-table-demo.css`
- `src/client/App.tsx`
- `planning/HARBOUR_TABLE_DEMO_QA_RECORD.md`

## Findings

### Positive source-level checks

1. The demo is clearly labelled as fictional in the top banner and throughout its location, hours, menu and contact copy.
2. Menu items and prices are sample data; the UI explicitly says a real owner must approve them.
3. Category filters use native buttons and expose the selected state with `aria-pressed`.
4. The filtered menu container uses `aria-live="polite"` to announce changed results.
5. The component includes a skip link, named navigation landmark, heading associations, decorative-image alternatives and visible `:focus-visible` styling.
6. A reduced-motion media query is present.
7. The enquiry preview only toggles a local notice; source inspection shows no message send, form submission, contact collection or payment action in this component.
8. The sidebar hides Demo Lab for non-owners, and rendering is separately guarded by `section==='Demo Lab' && myRole==='owner'`.
9. The feature is self-contained and imports only its own CSS; no AFSANA files or assets are referenced.

### Remaining risks / checks

- Role gating must still be verified with actual owner and non-owner test accounts. Client-side visibility is not a substitute for server-side authorization on sensitive data/actions.
- A source review cannot establish 360px/390px layout behavior, 200% zoom reflow, touch target comfort, screen-reader behavior, browser compatibility or real keyboard usability.
- The illustrative CSS artwork uses a labelled role-image. Verify that its accessible name is helpful and not overly verbose in the target screen reader.
- Verify the menu filter announcement and focus behavior in a real screen reader; do not rely on `aria-live` alone.
- Verify all anchor targets, sticky/fixed overlays from the host shell, and no horizontal overflow in the actual dashboard viewport.
- Check browser network activity and D1 audit records during demo use to confirm no unintended requests or writes.
- Confirm the owner-only route cannot be opened by a non-owner through direct navigation or stale client state.

## Decision

**No source-level release approval granted.** The inspected code has several positive accessibility and privacy patterns, but this is not equivalent to manual QA. Keep PR #27 in draft and do not merge/deploy until the existing manual checklist is completed in an isolated preview and owner approval is recorded.

No source code, production Worker, CRM data, customer records, permissions, agents or outbound settings were changed during this review.


## Integration candidate note — 16 December 2026

This static review covers the fictional Harbour Table demo component and its local-only interaction. PR #30 adds other App/Worker controls around it (configurable JWT, contact permissions, proposal tax review and sale verification) and passes consolidated CI #400 on head `eea86d9d4584181bb6c6fbacafb390577b8a01a2`. That CI does not substitute for interactive Preview QA. The named Preview #5 predates PR #30; no integrated Preview/browser test has been recorded.


## Current integration and scope clarification — 16 December 2026

- This document remains a **static source review of the fictional Harbour Table demo only**. It is not a whole-dashboard review and does not prove browser, identity-provider or assistive-technology behavior.
- Integrated PR #30 is currently at head `c4d020f8c817081c95768b1eeeaaf1daa35b4329`, remains draft/unmerged, and passed exact-head CI #407 (`49745293926`). The application/test-code head passed CI #405 (`49745109821`): 24 test files / 116 tests, type-check and Cloudflare build.
- The named Preview #5 is still the older demo-only deployment; it is not the integrated candidate. Preview D1 migration 0010 is absent, so integrated Preview deployment remains blocked pending explicit owner approval for the Preview-only schema step.
- The actual owner/non-owner sign-in test, keyboard/screen-reader checks, viewport/zoom checks, network inspection and dashboard regression remain NOT RUN.
- The Live Agent Office / animated AI-agent floor visual is expressly deferred and is not part of the current code or release candidate.

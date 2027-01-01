# Source evidence review runbook — 17 December 2026

**Purpose:** prepare the owner to review the existing 16 prospect-source rows without turning public-directory claims into customer facts, marketing permission, or automated collection approval.

**Current live state:** Production has 16 source rows, all `unverified`; none has a `registry_id`; the source registry has zero entries. This document is a review guide only. It does not change CRM records, approve a source, grant permission, trigger automation or contact a customer.

## Two different review decisions

Sales HQ has two separate review layers. Do not confuse them.

1. **A business source row** is one URL attached to one prospect. The owner may set it to `verified` only after opening the exact page and recording the specific factual claim it supports. In the application, verification requires an evidence summary of at least 20 characters and a review note of at least 12 characters. The `verified` state means **owner-reviewed evidence for the documented claim**, not independent certification, owner endorsement, current operating status, or proof that a listed contact welcomes marketing.
2. **A source-registry entry** describes a source provider and its allowed access method/terms. It is a separate owner decision. Registry approval requires an evidence review note of at least 40 characters. Automated collection can be allowed only for an approved `documented_api` source with an HTTPS terms URL. Manual research, a public HTML directory, or an import file must never be marked automation-allowed merely because an individual listing was reviewed.

A source row can be reviewed for a narrow manual-research claim while the provider remains unregistered and automation remains disabled. Do not create an approved registry entry merely to clear the CRM queue.

## Review standard for every row

Before marking a row verified, the owner should:

- Open the exact URL and confirm it resolves to the intended page, not just a search result, redirect, generic directory home page or unrelated branch.
- Record the exact claim being reviewed: for example, the displayed address, branch name, visible menu page or date-stamped article content.
- Record what the page does **not** establish. A third-party phone number is not proof the person answering is the owner; a directory badge is not an owner endorsement; a rating is not buying intent; a missing menu link is not proof that no menu/website exists.
- Check publication/update date and whether the claim can reasonably be current. For opening status, hours, prices, menu and branch location, use a current owner/manager confirmation on the visit date; old editorial content is historical context only.
- Keep conflicting branch or address details unresolved. Do not combine one listing's address with another listing's phone number.
- Use a precise review note, e.g. “Opened on 17 Dec 2026; this exact listing shows the Rampart Row branch address. It is a third-party directory, does not establish owner control, opening status or permission.”
- Leave the row `unverified` when the page is unavailable, stale, ambiguous or cannot support the exact claim. Mark `rejected` only when the exact row is demonstrably wrong, irrelevant, duplicate or not a source record.

Do not use a review status as a marketing/contact permission. Any follow-up needs a separate permission record for the exact contact, channel and purpose, based on explicit current permission independently verified by the owner.

## Existing 16-row inventory — suggested handling

All rows below are currently **unverified**. The suggestions are not approval decisions.

| Prospect | Saved source | Narrow claim it may support | Limitation / recommended handling |
|---|---|---|---|
| Cafe Darakhshan | CSV import · `karachi_cafe_prospects.csv` | Import provenance only. | This row's source name/evidence describes the CSV import, not an independently opened business source. Do not verify it as factual evidence. Owner may reject it as a non-source/provenance row after checking its import history; do not delete it as part of this runbook. |
| Cafe Darakhshan | Foodies Pakistan — Cafe Darakhshan menu listing | The third-party page displays menu content/images and a booking flow. | It is a third-party menu platform. Verify current page and branch before using those claims. It does not prove owner-controlled web presence, owner approval of menu accuracy or a digital-service need. |
| Cafe Darakhshan | Restaurant Guru — Cafe Darakhshan | A directory page displays a listing for the Garden Square / M.A. Jinnah Road area. | Third-party content only. Verify the exact page and branch. A directory-linked Facebook destination is not an authenticated official page. |
| Cafe Darakhshan | The Karachi Walla — City Hangouts (2018) | Historical editorial description of the cafe. | 2018 material is historical context only; it cannot establish 2026 hours, operation, menu, ownership or current digital needs. |
| Cafe Karam Khan | Restaurant Guru — menu listing | The directory's menu page appears incomplete and asks for a menu link. | This only describes that directory page. It does **not** prove the cafe has no official menu or website. Keep unverified unless a narrow directory-page claim is actually needed. |
| Cafe Karam Khan | Restaurant Guru — Cafe Karam Khan, Karachi | One third-party listing places a Cafe Karam Khan at Wellington Street / V25J+97G. | Address conflict exists with a separate Raja Ghaznafar Ali Road listing. Do not verify branch identity or update CRM branch details until the exact business is confirmed in person or by an owner-controlled source. |
| Cafe Momin (Rampart Row) | Branches.pk — Cafe Momin Jodia Bazar | A branch directory lists the Rampart Row / Jodia Bazar branch. | Third-party listing, not owner-controlled. Confirm the exact branch because multiple Karachi branches are reported. |
| Cafe Momin (Rampart Row) | Restaurant Guru — Cafe Momin, Rampart Row | A directory page lists the Rampart Row location. | Third-party address, hours and menu claims need current confirmation. Do not treat its ratings or phone as owner-approved. |
| Cafe Momin (Rampart Row) | Snabb — Cafe Momin listing | A food listing associates the Rampart Row cafe with chai/breakfast categories. | Limited category signal only. It does not authenticate the branch or prove a need for a new website/menu. |
| Cafe Mubarak | CSV import · `karachi_cafe_prospects.csv` | Import provenance only. | This row describes an import artifact, not an independently opened business source. Do not verify it as factual evidence. Owner may reject it as a non-source/provenance row after checking import history; do not delete it as part of this runbook. |
| Cafe Mubarak | EatOutMap — Cafe Mubarak, Saddar | A directory listing identifies a Cafe Mubarak in Saddar. | Third-party information; verify exact branch/current operation before using hours, menu or attributes. |
| Cafe Mubarak | Restaurant Guru — Cafe Mubarak, Karachi | A listing places Cafe Mubarak on Garden Road. | Third-party hours/phone/ratings are not owner-confirmed. Recheck on visit date and do not treat listing update date as proof of business activity. |
| Cafe Mubarak | Yaafta — Cafe Mubarak Saddar | Editorial/directory description associates the cafe with Garden Road. | The claim that no social-media presence exists is unverified; do not repeat it as fact. Historical/menu content is not an owner-confirmed need. |
| Hotel Al-Khairabad & Tea House | CitySearch — Hotel Al-Khairabad Tea House | A directory lists the business on I.I. Chundrigar Road. | Directory hours conflict with other listings. Verify current hours and exact location with management before visiting. |
| Hotel Al-Khairabad & Tea House | WorldOrgs — Hotel Al-Khairabad Tea House | A directory corroborates the I.I. Chundrigar Road / City Railway Colony area. | Third-party location match only. Reviews are user-submitted and do not prove current owner approval. |
| Hotel Al-Khairabad & Tea House | Youlin Magazine — The Khairabad Tea House (2020) | Historical article describes location and Irani-cafe heritage. | 2020 editorial history only; cannot prove current opening, owner/manager, menu, contact details or digital need. |

## Evidence that must remain separate from sales qualification

A reviewed public source can support only its documented factual claim. It does not establish any of the following:

- that the restaurant is currently open or at the same branch;
- who owns or controls its phone, email, social account or website;
- that the restaurant lacks an official website or digital menu;
- a problem, need, budget, purchase timeline or desire to buy;
- the identity of a decision-maker;
- a request for a proposal;
- permission to contact by WhatsApp, email or phone.

Those facts require customer/owner confirmation and their own CRM records. Public listing data does not become marketing consent.

## Source-registry policy for this inventory

- Third-party directory pages: manual research only, unless the provider's current terms expressly permit a documented API and an owner approves that exact method.
- Editorial articles: manual research only; preserve the publication date and historical limitation.
- CSV import: provenance record only; it is not an online source provider.
- No source in this 16-row inventory is currently approved for automated collection.
- Do not configure a crawler, scraping task, API sync or scheduled fetch from these URLs.

## Owner review sequence

1. Start with the exact branch/location claim, not the whole source record.
2. Prioritize currently maintained directory pages for branch-location cross-checks; use older editorial pages only for history.
3. Leave Cafe Karam Khan's branch unresolved until disambiguated.
4. Review the two CSV-import provenance rows separately; do not count them as business evidence.
5. For a row that is useful and accurate, record a narrow evidence summary plus a date-stamped owner review note and mark only that row `verified`. For an incorrect/duplicate/non-source row, record why and reject it. Otherwise leave it unverified.
6. Do not add any provider to the source registry or enable automation without a separate terms/access review.
7. After source review, speak respectfully with an owner/authorized manager to learn their actual digital setup and needs. Record only what they confirm. Ask for channel-specific permission separately only if an appropriate follow-up is needed.

## Current boundary

This runbook does not update the 16 CRM source rows, change source-registry status, add permissions, update pipeline stages, score leads, create a discovery record, prepare a proposal, or contact any restaurant. Production D1 remains read-only for this work.

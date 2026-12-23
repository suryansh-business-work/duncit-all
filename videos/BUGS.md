# Bugs found while recording

One row per bug. Severity: high (blocks or loses data), medium (wrong or confusing), low (cosmetic). Status: open until a fix is merged.

| # | Portal | Video | Severity | What happens | Steps | Status |
|---|---|---|---|---|---|---|
| B-001 | CRM | CRM-001 | low | Right after sign-in the dashboard charts are still loading for about a second, so the first screen looks empty | Sign in to the CRM portal and watch the dashboard | open |
| B-002 | Admin | audit | low | Contact-submissions page is orphaned: it exists in code but nothing links to it | Read the Admin routes and sidebar | open |
| B-003 | Onboarding | audit | low | `badge.form.ts` has stale conditions | Read the form definition | open |
| B-004 | Partners app | audit | low | Dead pages that no route reaches: PartnerHome, PartnerPods, slot-requests | Read the Partners app routes | open |
| B-005 | Admin | audit | low | The `/dashboard` tiles link to routes that non-Admin roles cannot open | Open the dashboard as a non-Admin role | open |
| B-006 | Onboarding | audit | medium | Host and venue create forms cannot be reached from the portal | Look for a create entry point in Onboarding | open |
| B-007 | Marketing | audit | low | `shell.nav.analyticsAlerts` and `analyticsMails` keys exist but have no route or nav item | Search the shell bundle and routes | open |
| B-008 | CRM | CRM-001 | low | The portal sends a `ReportCrmVoipStatus` telemetry mutation while it is being browsed; the recorder had to block it so the recording stayed read-only. To confirm: whether it fires before sign-in and whether it is meant to | Browse the live CRM portal with the network tab open | to confirm |
| PAR-S03 | Pipeline (not product) | PAR-002 to PAR-009 | high | Partners tutorial videos: the "Do it with MCP" chapter showed an empty "Ask your AI assistant" card (cursor only, no prompt, tool chips or sample result) in EN and HI. Cause: `mine-partners/build-spec.mjs` put the prompt into the MCP overlay as an {en,hi} object, while the film overlay expects a plain string (as CRM specs have). Fixed 23 Dec: the overlay now gets the English prompt string; PAR-002 to 009 re-rendered from the post stage, and every Partners video is QA-checked with a frame at 80% of the MCP chapter | Play any first-batch Partners video at the MCP chapter | fixed 23 Dec: PAR-002..009 re-rendered EN+HI, MCP frames checked |

Items B-002 to B-007 come from reading the code during the audit and have not been confirmed on screen yet. They will be confirmed or removed as each video is recorded.

## Tickets on the Tests manual board (tests.duncit.com/manual/board)

Each row above has a case in the Backlog column, label `tutorial-videos`. Confirmed rows carry `confirmed-on-screen`, code-read ones `unconfirmed-from-code`, B-008 `to-confirm`.

| Bug | Ticket |
|---|---|
| B-001 | QA-2 |
| B-002 | QA-3 |
| B-003 | QA-4 |
| B-004 | QA-5 |
| B-005 | QA-6 |
| B-006 | QA-7 |
| B-007 | QA-8 |
| B-008 | QA-9 |
| B-009 | QA-2 (same bug as B-001; ticket updated with the measured 8-13 s) |
| B-010 | QA-20 (also FIN-B01 in finance/findings.md) |
| FIN-B01 | QA-20 |
| FIN-B02 | QA-21 |
| B-009 | CRM | CRM-001 | medium | For about 8 to 13 seconds after sign-in the dashboard shows empty states while its data is still loading: "Leads by Stage" has an empty 0-1 axis and "Leads by Priority" says "No leads in the selected period", although there are about 1,500 leads. A viewer reads this as "no data" until the real bars appear. Needs a loading state (skeleton or spinner) instead of the empty-state text | Sign in at crm.duncit.com and watch the dashboard for 10 seconds. Confirmed on screen (production, 2026-12-22). Evidence: `evidence/B-009/dashboard-loading-after-sign-in.jpg` and `.mp4` (clip of the 7.8 s load; the email address is masked) | open, confirmed on screen |
| B-010 | CRM | CRM-001 | low | The Profile page shows the raw localization key "ui.brandSocial.title" as the heading of the social-links card (Facebook, Instagram, LinkedIn icons) instead of translated text. The key is missing from the server bundle and the local fallback | Sign in at crm.duncit.com, open Profile (avatar menu or sidebar user) and scroll below "Access roles". Confirmed on screen (production, 2026-12-22). Evidence: `evidence/B-010/profile-raw-localization-key.jpg` (the email address is masked) | open, confirmed on screen |
| B-011 | CRM | CRM-010 | medium | When a filter on Venue Leads matches nothing (for example Status: Follow-up), the table says "No venue leads yet. Click \"New Venue Lead\" to create the first one." That is wrong: the list holds about 1,100 venue leads, the filter just has no match. The same text is shown for a filtered-empty list and a truly empty list, so a user may think the data is gone or start creating duplicates. Show a "No leads match these filters" message with a Clear all link when any filter or search is active | Open Venue Leads, click the funnel icon in the Status column, choose Follow-up, press Apply. Confirmed on screen (production, 2026-12-22). Evidence: `evidence/B-011/filtered-empty-state-says-no-leads-yet.jpg` (the email address is masked) | open, confirmed on screen |
| B-012 | CRM | CRM-005 | high | Lead Research > Discoveries: the latest discovery ("Discover 3 community leads in Safdarjung Enclave, Delhi", 18 Dec 2026) finished as Completed but found 0 of 3 qualifying leads, and all 4 of its searches failed: "Serper: Query pattern not allowed for free accounts" and "AI evidence reading unavailable (Gemini is not configured. Set the GEMINI API key in the Tech portal.)". The AI search plan was also skipped for the same reason. So AI lead discovery (portal button and the discover_external_leads MCP tool) cannot work on production until the Gemini key is set and Serper is on a paid plan. A status of Completed with 4 failed searches also hides the problem | Open Lead Research, click the Discoveries tab, read the newest card and its warning box. Confirmed on screen (production, 2026-12-22). Evidence: `evidence/B-012/discovery-fails-gemini-not-configured.jpg` (the signed-in email is masked). Check Tech portal for the Gemini key and the Serper plan | open, confirmed on screen |

Rule: every new row in this file and in `SUGGESTIONS.md` also gets a case on the board (Backlog, label `tutorial-videos`) when the playlist group report is made. Add the QA key to the tables.

## Tickets filed 22 Dec (agents' findings, Tests board)

| Finding | Ticket |
|---|---|
| FIN-B06 (Dummy payment mode ON on production, to confirm) | QA-26 |
| FIN-B03 | QA-27 |
| FIN-B04 | QA-28 |
| FIN-B05 | QA-29 |
| FIN-B07 | QA-30 |
| SUP-B01 | QA-32 |
| SUP-B02 | QA-33 |
| SUP-B03 | QA-34 |
| MKT-B02 | QA-38 |

| B-011 | QA-43 |
| MKT-B03 | QA-42 |
| MKT-B04 | QA-41 |
| B-012 | QA-47 |
| MKT-B05 | QA-50 |
| FIN-B08 | QA-51 |

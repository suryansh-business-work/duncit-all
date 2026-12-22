# Suggestions found while recording

| # | Portal | Idea | Why |
|---|---|---|---|
| S-001 | MCP (Support) | Ask for confirmation on the reply and send tools | Today they run without `mcp_confirm`, while the same action in the portal is deliberate |
| S-002 | MCP (Admin) | Ask for confirmation on `users_review_verification`, `users_update_user`, `users_create_user` | They change who can sign in |
| S-003 | MCP (Marketing) | Ask for confirmation on six write tools | Outbound or public effect |
| S-004 | MCP (Support) | `support_support_create_user` takes a password as a tool argument | A password in a chat transcript is a leak; send an invite link instead |
| S-005 | MCP (Partners) | Decide the role for `MCP_USER` on partner connectors | Today the scope is unclear |
| S-006 | MCP (Onboarding) | Add tools for venue plan, Slack alert and Ask bot | The portal has them, the connector does not |
| S-007 | CRM login | Let a read-only demo account exist on production | Videos cannot show the "access denied" screen without a non-CRM account |
| S-008 | All portals | Add a non-production sandbox with fake data | Several actions (calls, WhatsApp, payments, deleting users) cannot be demonstrated safely on production |
| S-009 | Finance | Some pages carry hardcoded English text | Hindi and other languages show English there |
| S-010 | CRM | The dashboard opens on "Today" and most cards read 0 ("Calls made", "Lead status changes", "Manual logs", "No activity in this period"). Consider opening on the last range that has data, or show the previous period next to it | A first look at the CRM looks empty even for an active account. Seen on screen in CRM-001, not yet checked for other roles |

## Tickets on the Tests manual board (tests.duncit.com/manual/board)

| Suggestion | Ticket |
|---|---|
| S-001 | QA-10 |
| S-002 | QA-11 |
| S-003 | QA-12 |
| S-004 | QA-13 |
| S-005 | QA-14 |
| S-006 | QA-15 |
| S-007 | QA-16 |
| S-008 | QA-17 |
| S-009 | QA-18 |
| S-010 | QA-19 |
| S-011 | QA-22 |
| S-012 | QA-23 |
| S-013 | QA-24 |
| S-011 | CRM | Text on the dashboard is small at 1920x1080: sidebar items, tab labels and the card captions ("CALLS MADE", "LEAD STATUS CHANGES") render at roughly 10 to 13 px. Raise the base size or let the user pick a larger text size | Hard to read on a projector or in a recorded tutorial at 720p, and below the WCAG 1.4.4 comfort zone. Confirmed on screen. Evidence: `evidence/S-011/dashboard-small-text-1080p.jpg` |
| S-012 | CRM login | The log-in card is about 380 px wide on a full-bleed photo at 1920x1080, with small type and dim grey placeholders ("E-mail address", "password") on dark glass. A larger card and higher placeholder contrast would help | Readability and contrast (WCAG 1.4.3). Confirmed on screen. Evidence: `evidence/S-012/login-card-small-low-contrast-placeholders.jpg` |
| S-013 | CRM | The dashboard has two period pickers with different words: the activity card uses Today / Date / Month / Last 3 months / Year / Custom, the lead charts use Today / This week / This month / This year / All time / Custom. "Date" and "Month" are also unclear. Use one vocabulary, or label what each picker controls | Users will not know which picker changes which numbers. Confirmed on screen. Evidence: `evidence/S-013/dashboard-two-period-selectors.jpg` |
| S-014 | CRM | The Services Mix card takes a full-width block of the dashboard but shows only "No services tagged on any lead yet." (and the tile above says Services Offered 0, Won % 0%). Either collapse the empty card to a short hint with a link to where services are tagged, or hide it until data exists, so the page is shorter and the empty state tells the user what to do | A first-time viewer sees a large dark empty area and cannot tell whether it is broken or just unused. Confirmed on screen (production, 2026-12-22, video CRM-008). Evidence: `evidence/S-014/services-mix-empty.jpg` |

## Tickets filed 22 Dec (agents' findings, Tests board)

| Finding | Ticket |
|---|---|
| FIN-S01 | QA-31 |
| SUP-S01 | QA-35 |
| SUP-S02 | QA-36 |
| SUP-S03 | QA-37 |
| PAR-S02 | QA-39 |

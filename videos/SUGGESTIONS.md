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
| S-015 | CRM | The tooltip on the Duplicate chip ("Shares a phone number, email or website with another lead") opens below the chip and covers the Quality Score label of the next row. Open it above the chip, or to the side, and show which other lead it matches (a link) so the user can act on it | Hovering the chip is how a user learns what it means, but the covered row hides the score they were comparing. Confirmed on screen (production, 2026-12-22, video CRM-012). Evidence: `evidence/S-015/duplicate-chip-overlaps-name.jpg` (names, phones and emails blurred) |
| S-016 | CRM | Clicking the quality ring on a list row opens the lead's full Quality Score tab, which also holds Recalculate, Reverify and Deep verification buttons. A small quick-view popover with the score, the label (Low, Good, Excellent) and the top reasons would let sales see why a row is red without leaving the list, and without being one click from a button that spends API quota | The tutorial plan expected a quick view, and a quick view is safer for the many users who only want to read the score. Found while planning CRM-012; the video points at the ring but does not click it. Evidence: `evidence/S-016/ring-opens-lead-not-quick-view.jpg` (ring and rows, personal data blurred) |
| S-017 | CRM | The column picker list is cut off at the bottom: the last visible item (City) is half hidden and there is no scroll bar or fade to show that more columns follow | Users may think Venue, Quality Score ... Email are all the columns. Make the popover taller, or show a scroll bar. Confirmed on screen (production, 2026-12-22, video CRM-011). Evidence: `evidence/S-017/column-picker-list-clipped.jpg` |
| S-018 | CRM | The CRM header and account menu have no language switch (the video plan expected one). Staff who prefer Hindi cannot change the portal language from the shell. Add a language option next to Appearance, using the same server-provided localization the mobile apps use | Hindi-speaking staff, and the Hindi tutorial videos, would match the portal if the screens could be switched too. Confirmed on screen (production, 2026-12-22, video CRM-002: header icons are Chat, Apps, Appearance, account menu; account menu holds Profile and Logout only). Evidence: none, absence of a control cannot be shown in one frame; see the CRM-002 review frame s07 |
| S-019 | CRM | CRM-006 | The Leads Dashboard and the CRM Leads Funnel count the same leads in slightly different ways without saying so: Open is 2,666 on the Dashboard and 2664 on the Funnel (the Funnel only draws leads in a current stage, and its banner says 2 leads have a status that is no longer a stage), and the two pages write numbers differently (2,676 with a comma, 2676 without). Add one line on each page saying what it counts, and use one number format | A morning briefing quotes both pages, and a manager who sees two different Open counts will doubt the data. Confirmed on screen (production, 2026-12-22, video CRM-006; both pages were refreshed at the same minute). Evidence: `evidence/S-019/leads_dashboard.jpg`, `evidence/S-019/leads_funnel.jpg` (signed-in email masked; these two captures were taken a few minutes before the video, so the totals are 2,665 / 2666 / 2,655 / 2654 there) |

## Tickets filed 22 Dec (agents' findings, Tests board)

| Finding | Ticket |
|---|---|
| FIN-S01 | QA-31 |
| SUP-S01 | QA-35 |
| SUP-S02 | QA-36 |
| SUP-S03 | QA-37 |
| PAR-S02 | QA-39 |

| S-014 | QA-40 |
| S-015 | QA-44 |
| S-016 | QA-45 |
| S-017 | QA-46 |
| S-018 | QA-48 |
| S-019 | QA-49 |

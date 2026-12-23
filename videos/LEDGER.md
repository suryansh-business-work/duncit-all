auto-checks pass; frames reviewed, PII blurred | toolbar only pointed at; form not opened; 2 narration-anchor step warnings; crm_community_leads_table verified live |auto-checks pass; frames reviewed, names/emails/phones blurred | toolbar only pointed at; form not opened; 2 narration-anchor step warnings (steps fire at segment start); crm_creator_leads_table verified live |auto-checks pass; frames reviewed, form shown empty | nothing typed or saved |auto-checks pass; frames reviewed, list empty on production (no data on screen) | toolbar only pointed at; MCP tools crm_ecomm_leads_table verified live |# Video ledger

Updated by the video pipeline after every video. Columns: ID, English, Hindi, renditions (1080/720/480/360), QA, note.

| ID | EN | HI | Renditions | QA | Note |
|---|---|---|---|---|---|
| CRM-001 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, no PII |  |
| CRM-002 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, email masked, no PII | no language switch in header (S-018) |
| CRM-003 | needs_decision | needs_decision | - | not started | MCP console needs a second sign-in the owner has not provided |
| CRM-004 | needs_decision | needs_decision | - | not started | MCP console needs a second sign-in the owner has not provided |
| CRM-005 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, no PII | MCP result is a labelled sample, no write tool called (needs_decision for a live run); Discoveries zoom crops the left edge; see B-012 |
| CRM-006 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, no PII | MCP result is a labelled sample; reminder titles blurred; calendar takes about 5 s to fill after the click (B-009 pattern); see S-019 |
| CRM-007 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, no PII |  |
| CRM-008 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, no PII |  |
| CRM-009 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, no PII |  |
| CRM-010 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, re-recorded (grid no longer scrolls sideways), no PII |  |
| CRM-011 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, no PII |  |
| CRM-012 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, no PII |  |
| CRM-013 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, PII blurred or absent | MCP tool crm_venue_leads and crm_venue_leads_table both exist |
| CRM-014 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, names blurred, no PII | panel opened, Find leads not pressed (location/quota); MCP argument shape unverified |
| CRM-016 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, PII blurred or absent | forms shown empty; field errors described only |
| CRM-017 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, PII blurred or absent | forms shown empty; section names as on live form |
| CRM-022 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, PII blurred or absent | toolbar buttons only pointed at |
| CRM-023 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, PII blurred or absent | form shown empty |
| CRM-024 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, list empty on production (no data on screen) | toolbar only pointed at; MCP tool crm_ecomm_leads_table verified live |
| CRM-025 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, form shown empty | nothing typed or saved |
| CRM-026 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, names/emails/phones blurred | toolbar only pointed at; form not opened; 2 narration-anchor step warnings (steps fire at segment start); crm_creator_leads_table verified live |
| CRM-027 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, PII blurred | toolbar only pointed at; form not opened; 2 narration-anchor step warnings; crm_community_leads_table verified live |
| CRM-028 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| CRM-029 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| CRM-030 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| CRM-031 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| CRM-032 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| FIN-001 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, PII blurred in page | live prod read-only; re-rendered after render-port clash (own render copy, ports 9531/9535); analyst view + Loyalty redirect in voice only; findings FIN-B01, FIN-B02 |
| FIN-006 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only; renditions rebuilt after lock fix |
| FIN-007 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only; sensitive money tiles blurred; finding FIN-B03/FIN-S01 |
| FIN-008 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only; Save never clicked |
| FIN-009 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only |
| FIN-010 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only; finding FIN-B04 (test pod negative host earning) |
| FIN-011 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only |
| FIN-012 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The funding-shortfall alert (payouts higher than the pod collected) could not be shown: no pod on production has a shortfall right now, so the video explains it by voice only. Record the alert on a pod that has one if a visual is wanted.; live prod read-only |
| FIN-013 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The dialog was opened and closed on production, and Submit Review was never clicked, because a real submission approves or rejects money. The Partial release and Reject states and the validation messages are explained by voice only. Record them on staging if they must be shown.; live prod read-only; Submit Review never clicked |
| FIN-014 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: Approve all payouts was not pressed on production because it really approves money. The funding-note box and the confirmation dialog are explained by voice, not shown. Record them on staging if they must appear on screen.; live prod read-only; Approve all never clicked |
| FIN-015 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: Save cycle was not pressed on production: it changes when every future payout is sent. The Weekly and Month end options (day and time pickers) are explained by voice only. Record them on staging if they must be shown.; live prod read-only; Save cycle never clicked |
| FIN-016 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only; names/contacts/accounts blurred |
| FIN-017 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The Change Cycle form was not opened on production: the safe way to open it is a click on a real person row, which shows that person on screen. The form fields and the logged reason are explained by voice; the table and the row click target are shown blurred. Record on staging with a test user if the form must be shown.; live prod read-only; form not saved |
| FIN-018 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only |
| FIN-019 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: Export PDF and the invoice download were only pointed at, not pressed, on production: both create a file that contains customer details and GSTIN. The PDF and invoice contents are described by voice. Record on staging if the file itself must be shown.; live prod read-only; Export PDF not pressed |
| FIN-020 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The Refund action returns real money, so it was not opened or pressed on production and the confirmation dialog is explained by voice only. Record on staging (Razorpay test mode) if the dialog must be shown.; live prod read-only; Refund never pressed |
| FIN-021 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only; refunded Pod Shop payment used as example; IDs and names blurred |
| FIN-022 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: No payment on production has a failed step right now, so the Retry and Retry all buttons never appeared and could not be shown. They are explained by voice. Record on staging with a payment that has a failed step if the buttons must appear.; live prod read-only |
| FIN-023 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The Refund to source button only appears for pending or failed refund entries; this production payment is fully refunded, so the button and its note dialog could not be shown and are explained by voice. Record on staging with a payment that has a pending or failed refund if they must be shown.; live prod read-only |
| FIN-024 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only |
| FIN-025 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only; typed the admin own booking ref; blurred |
| FIN-026 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only |
| FIN-027 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: Get AI recommendation was not pressed on production because it spends AI usage; the card is shown in its "No recommendation yet" state and the Refund / Do not refund / Needs review outcomes and the stale flag are explained by voice.; live prod read-only; Get AI recommendation never pressed |
| FIN-028 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: Re-verify calls Razorpay and was not pressed on production. No case on production has buyer evidence or a completed verification, so those blocks are shown in their empty state and a filled verification is explained by voice.; live prod read-only; Re-verify never pressed |
| FIN-029 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: Refund, Review and Not refundable change real money or the case record, so none was pressed or opened on production. The preview, the note rules and the confirmation are explained by voice. Record on staging with a green case if they must be shown.; live prod read-only; no decision button pressed |
| FIN-031 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only; names blurred |
| FIN-032 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only; names blurred |
| FIN-033 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: No backout on production is waiting for its refund (all Spot Filled requests are already Processed), so the Refund breakup dialog never appeared and could not be shown. It is explained by voice using the detail page of a processed refund. Record on staging with a Spot Filled, unprocessed request if the dialog must be shown.; live prod read-only; refund breakup dialog not available on prod |
| FIN-034 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only; names and ids blurred |
| FIN-035 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only; names blurred |
| FIN-036 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only; names blurred |
| FIN-037 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only; names and bank details blurred |
| FIN-038 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: No withdrawal on production is waiting for a decision (the only request is already Approved and Paid), so the decision dialog never appeared. It is explained by voice. Record on staging with a pending request if the dialog must be shown.; live prod read-only; no pending withdrawal to decide |
| FIN-039 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: No payout on production is pending or failed (payouts are not set up and the only one is Paid), so the Refresh, Retry and Reject row actions never appeared. They are explained by voice. Record on staging with a failed payout if they must be shown.; live prod read-only; no failed payout to retry |
| FIN-040 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The log is empty on production (no withdrawal activity has been recorded), so only the empty state and the column headers are shown. The rows are explained by voice.; live prod read-only; log empty on prod |
| FIN-041 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The Save buttons were only pointed at, never pressed, because each one changes the rule for real partners on production. Record on staging if a saved change must be shown.; live prod read-only; Save never pressed |
| FIN-043 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: Send Money is switched off on production because payouts are not set up, and the recipient search lists real people, so nothing was typed or searched. The recipient search results and the account list are explained by voice. Record on staging with a test recipient if they must be shown.; live prod read-only; Send Money off on prod |
| FIN-044 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The Send Money button and the confirmation dialog were not opened: the page is switched off on production and a send moves real money. The fields are shown empty and the confirmation is explained by voice. Record on staging if they must be shown filled.; live prod read-only; Send Money never pressed |
| FIN-045 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The log is empty on production (nothing has been sent from Send Money), so only the empty state and the columns are shown; rows, statuses and the retry for a failed send are explained by voice.; live prod read-only; log empty on prod |
| FIN-046 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: No payroll run exists on production (the list is empty), so a run detail with employees could not be shown, and showing one would also expose salaries. The tabs and columns are shown; the run detail is explained by voice. Record on staging with a test run if it must be shown.; live prod read-only; no payroll run on prod |
| MKT-001 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| MKT-002 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: No MARKETING_EDITOR login was available; the editor sidebar is explained over the manager sidebar (the items an editor loses are highlighted), not shown side by side. Record again with an editor account if a side-by-side view is wanted. |
| MKT-003 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The Claude / ChatGPT side (adding the connector, the OAuth consent screen, the chat itself) is outside the portal and was not recorded; the video shows the portal screens the tools read, and the MCP card shows a sample result. Record the chat side separately if wanted. |
| MKT-004 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The Claude / ChatGPT side (adding the connector, the OAuth consent screen, the chat itself) is outside the portal and was not recorded; the video shows the portal screens the tools read, and the MCP card shows a sample result. Record the chat side separately if wanted. |
| MKT-005 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The Claude / ChatGPT side (adding the connector, the OAuth consent screen, the chat itself) is outside the portal and was not recorded; the video shows the portal screens the tools read, and the MCP card shows a sample result. Record the chat side separately if wanted. |
| MKT-006 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The Claude / ChatGPT side (adding the connector, the OAuth consent screen, the chat itself) is outside the portal and was not recorded; the video shows the portal screens the tools read, and the MCP card shows a sample result. Record the chat side separately if wanted. |
| MKT-007 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| MKT-008 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| MKT-009 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| MKT-010 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| MKT-011 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| MKT-012 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| MKT-013 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The app ID / secret form, Test connection and the redirect and webhook URL fields sit behind a one-time code emailed to the root admin (Send code). Pressing it sends an email and opens production secrets, so it was not pressed: the video explains the form over the tabs and the gate. Record the form on staging with throwaway keys if wanted. |
| MKT-014 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The OAuth consent screens and the account picker that follows them only appear during a real connect, which would change production accounts. Not recorded: the video opens the Connect another menu (safe) and closes it, and explains the picker. Record the picker on staging with a test Page if wanted. |
| MKT-015 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| MKT-016 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| MKT-017 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| MKT-018 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| MKT-019 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| MKT-020 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| MKT-021 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: A profile Look up reads a third party's Instagram profile and can spend a request from the hourly budget, so no lookup was run on production: the video shows the form, connection health and settings, and explains the findings. Record a lookup of a consenting business handle if wanted. |
| MKT-022 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: A hashtag search spends one of the 30 weekly unique hashtags Instagram allows the account, so no search was run on production: the video shows the form and explains top and recent posts. Mentions rows, if any, are blurred (Who, What they wrote). |
| MKT-023 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| MKT-024 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| PAR-001 | done | done | 4/4 of 4 | auto-checks pass; visual review passed (frames, thumbnail, MCP card EN+HI) |  |
| PAR-002 | done | done | 4/4 of 4 | auto-checks pass; visual review passed (frames, thumbnail, MCP card EN+HI) | PAR-S03 fixed: re-rendered 23 Dec |
| PAR-003 | done | done | 4/4 of 4 | auto-checks pass; visual review passed (frames, thumbnail, MCP card EN+HI) | PAR-S03 fixed: re-rendered 23 Dec |
| PAR-004 | done | done | 4/4 of 4 | auto-checks pass; visual review passed (frames, thumbnail, MCP card EN+HI) | PAR-S03 fixed: re-rendered 23 Dec |
| PAR-005 | done | done | 4/4 of 4 | auto-checks pass; visual review passed (frames, thumbnail, MCP card EN+HI) | PAR-S03 fixed: re-rendered 23 Dec |
| PAR-006 | done | done | 4/4 of 4 | auto-checks pass; visual review passed (frames, thumbnail, MCP card EN+HI) | needs_decision: The Claude and ChatGPT connector screens are outside the Partners app and were not recorded on production; the video shows the Partners profile (roles) and the MCP overlay. Connecting also needs the MCP_USER role (plan decision D1)..; PAR-S03 fixed: re-rendered 23 Dec |
| PAR-007 | done | done | 4/4 of 4 | auto-checks pass; visual review passed (frames, thumbnail, MCP card EN+HI) | needs_decision: Live AI-client calls (a write asking for a reason, a cancel waiting for yes) were not run on production; the video shows the venue pods screen and the MCP overlay with mcp_describe_tool only..; PAR-S03 fixed: re-rendered 23 Dec |
| PAR-008 | done | done | 4/4 of 4 | auto-checks pass; visual review passed (frames, thumbnail, MCP card EN+HI) | PAR-S03 fixed: re-rendered 23 Dec |
| SUP-001 | done | done | 4/4 of 4 | auto-checks pass; EN and HI frames reviewed after re-record: staff email blurred on login help line, Profile page and sidebar | needs_decision: sign-in itself is not recorded (the click would open the security gate); the Support access-denied screen is shown with a second account that has no Support role. |
| SUP-002 | done | done | 4/4 of 4 | auto-checks pass; EN frames reviewed, no PII, no foreign content |  |
| SUP-003 | done | done | 4/4 of 4 | QA auto-checks pass; MCP portal Guide/Connect pages; needs_decision: Claude/ChatGPT consent screens not recorded |  |
| SUP-004 | done | done | 4/4 of 4 | EN frames reviewed; MCP Tools table with risk and confirm columns, no personal data |  |
| SUP-005 | done | done | 4/4 of 4 | QA auto-checks pass; flagship prompt shown in overlay with sample result card (no live AI answer recorded) |  |
| SUP-006 | done | done | 4/4 of 4 | QA auto-checks pass; flagship prompt shown in overlay with sample result card (no live AI answer recorded) |  |
| SUP-007 | done | done | 4/4 of 4 | QA auto-checks pass; MCP only video, Person/Reason columns blurred |  |
| SUP-008 | done | done | 4/4 of 4 | auto-checks pass; EN frames reviewed (names, phones blurred; MCP card shows prompt and tool) | needs_decision: Live refresh and the new-alert beep were not recorded: production has no Active SOS and raising a test SOS would alert real staff. Described in the narration only. |
| SUP-009 | done | done | 4/4 of 4 | EN+HI re-recorded without step warnings; names/phones blurred; needs_decision: SOS acknowledge/resolve not recorded (no active SOS) |  |
| SUP-010 | done | done | 4/4 of 4 | EN+HI frames reviewed; names, phones, descriptions blurred; needs_decision: callback close/reopen not recorded (no pending callbacks) |  |
| SUP-011 | done | done | 4/4 of 4 | HI frames reviewed; names/phones blurred, test callback only; needs_decision: closing a callback not recorded (no pending callbacks) |  |
| SUP-012 | done | done | 4/4 of 4 | EN+HI frames reviewed; subjects and users blurred, ticket ids visible |  |
| SUP-013 | done | done | 4/4 of 4 | EN frames reviewed; empty New Ticket dialog, nothing typed or created; needs_decision: ticket creation not submitted (would write) |  |
| SUP-014 | done | done | 4/4 of 4 | EN+HI frames reviewed after 2 re-records; email, phone, city and user id blurred; needs_decision: none |  |
| SUP-015 | done | done | 4/4 of 4 | EN frames reviewed; closed ticket so no composer visible; contact details blurred; needs_decision: reply not sent (write; composer hidden on closed tickets) |  |
| SUP-016 | done | done | 4/4 of 4 | EN+HI frames reviewed after re-record; contact details blurred; needs_decision: status/priority change and re-open not performed (read-only) |  |
| SUP-017 | done | done | 4/4 of 4 | EN+HI frames reviewed; contact details blurred; needs_decision: download/email transcript not clicked (outbound email) |  |
| SUP-018 | done | done | 4/4 of 4 | EN frames reviewed; chat inbox name and last message blurred; needs_decision: no chat opened (opening claims and marks read) |  |
| SUP-019 | done | done | 4/4 of 4 | QA auto-checks pass; inbox blurred; needs_decision: chat reply not recorded (would claim/answer a real member chat) |  |
| SUP-023 | done | done | 4/4 of 4 | EN frames reviewed; FAQ content only; needs_decision: New FAQ form opened, not saved |  |
| SUP-024 | done | done | 4/4 of 4 | HI frames reviewed; FAQ content only; needs_decision: edit/hide/delete not performed (writes) |  |
| SUP-025 | done | done | 4/4 of 4 | EN frames reviewed; FAQ content only, no personal data |  |
| SUP-026 | done | done | 4/4 of 4 | EN frames reviewed; queue is empty on production (No submissions yet); needs_decision: re-record when a real submission exists to show Convert/Ignore |  |
| SUP-027 | done | done | 4/4 of 4 | QA auto-checks pass; Learnings table content only; spot-checked |  |
| SUP-028 | done | done | 4/4 of 4 | EN frames reviewed; Learnings titles only, no personal data; row menu opened, nothing clicked |  |
| SUP-029 | done | done | 4/4 of 4 | EN frames spot-checked; empty New learning dialog; needs_decision: no file uploaded (write) |  |
| SUP-030 | done | done | 4/4 of 4 | EN frames reviewed; empty form, nothing saved; needs_decision: Save not clicked |  |
| SUP-031 | done | done | 4/4 of 4 | QA auto-checks pass; Learnings dialog only; needs_decision: no audio file uploaded (write) |  |
| SUP-032 | done | done | 4/4 of 4 | QA auto-checks pass; Learnings content only; needs_decision: edit/delete not performed (writes) |  |
| SUP-033 | done | done | 4/4 of 4 | QA auto-checks pass; Learnings topics only; needs_decision: add/rename/delete topic not performed (writes) |  |
| SUP-034 | done | done | 4/4 of 4 | QA auto-checks pass; Insights KPI cards, no personal data; spot-checked |  |
| SUP-035 | done | done | 4/4 of 4 | QA auto-checks pass; Insights chart and table, no personal data |  |
| SUP-036 | done | done | 4/4 of 4 | QA auto-checks pass; Learnings settings read-only; needs_decision: no setting changed or saved |  |
| SUP-037 | done | done | 4/4 of 4 | QA auto-checks pass; member action switches shown, none toggled |  |
| SUP-038 | done | done | 4/4 of 4 | EN frames reviewed; mailbox addresses blurred; 1 benign warning (Recently answered zoom, mailboxes paused so no threads); needs_decision: no recent threads on production |  |
| SUP-039 | done | done | 4/4 of 4 | QA auto-checks pass; rule wizard opened, nothing saved; needs_decision: Save not clicked |  |
| SUP-040 | done | done | 4/4 of 4 | QA auto-checks pass; wizard step 3, nothing saved; 1 benign warning (Save hover; button only on last step); needs_decision: rule not saved |  |
| SUP-041 | done | done | 4/4 of 4 | QA auto-checks pass; reporter and report text blurred in list |  |
| SUP-042 | done | done | 4/4 of 4 | EN frames reviewed; email, phone, user id blurred; test reporter name TC Policies visible (QA test account); needs_decision: status not changed (write) |  |
| SUP-043 | done | done | 4/4 of 4 | QA auto-checks pass; RP settings form read-only; needs_decision: no category/Slack change saved, no test sent |  |
| SUP-044 | done | done | 4/4 of 4 | QA auto-checks pass; Slack alerts routing read-only; needs_decision: no channel changed, no test alert sent (real Slack post) |  |
| PAR-009 | done | done | 4/4 of 4 | auto-checks pass; visual review passed (frames, thumbnail, MCP card EN+HI) | PAR-S03 fixed: re-rendered 23 Dec |

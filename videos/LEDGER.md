# Video ledger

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
| CRM-013 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| CRM-014 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, names blurred, no PII | panel opened, Find leads not pressed (location/quota); MCP argument shape unverified |
| CRM-016 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| CRM-023 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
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
| FIN-021 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only; refunded Pod Shop payment used as example; IDs and names blurred |
| MKT-001 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| MKT-002 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: No MARKETING_EDITOR login was available; the editor sidebar is explained over the manager sidebar (the items an editor loses are highlighted), not shown side by side. Record again with an editor account if a side-by-side view is wanted. |
| MKT-003 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The Claude / ChatGPT side (adding the connector, the OAuth consent screen, the chat itself) is outside the portal and was not recorded; the video shows the portal screens the tools read, and the MCP card shows a sample result. Record the chat side separately if wanted. |
| MKT-004 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The Claude / ChatGPT side (adding the connector, the OAuth consent screen, the chat itself) is outside the portal and was not recorded; the video shows the portal screens the tools read, and the MCP card shows a sample result. Record the chat side separately if wanted. |
| MKT-005 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The Claude / ChatGPT side (adding the connector, the OAuth consent screen, the chat itself) is outside the portal and was not recorded; the video shows the portal screens the tools read, and the MCP card shows a sample result. Record the chat side separately if wanted. |
| MKT-006 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The Claude / ChatGPT side (adding the connector, the OAuth consent screen, the chat itself) is outside the portal and was not recorded; the video shows the portal screens the tools read, and the MCP card shows a sample result. Record the chat side separately if wanted. |
| MKT-007 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| MKT-008 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| PAR-001 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| PAR-002 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| PAR-003 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| PAR-004 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| PAR-005 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| PAR-006 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The Claude and ChatGPT connector screens are outside the Partners app and were not recorded on production; the video shows the Partners profile (roles) and the MCP overlay. Connecting also needs the MCP_USER role (plan decision D1)..  |
| PAR-007 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: Live AI-client calls (a write asking for a reason, a cancel waiting for yes) were not run on production; the video shows the venue pods screen and the MCP overlay with mcp_describe_tool only..  |
| PAR-008 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| SUP-001 | done | done | 4/4 of 4 | auto-checks pass; EN and HI frames reviewed after re-record: staff email blurred on login help line, Profile page and sidebar | needs_decision: sign-in itself is not recorded (the click would open the security gate); the Support access-denied screen is shown with a second account that has no Support role. |
| SUP-002 | done | done | 4/4 of 4 | auto-checks pass; EN frames reviewed, no PII, no foreign content |  |
| SUP-008 | done | done | 4/4 of 4 | auto-checks pass; EN frames reviewed (names, phones blurred; MCP card shows prompt and tool) | needs_decision: Live refresh and the new-alert beep were not recorded: production has no Active SOS and raising a test SOS would alert real staff. Described in the narration only. |
| SUP-009 | done | done | 4/4 of 4 | EN+HI re-recorded without step warnings; names/phones blurred; needs_decision: SOS acknowledge/resolve not recorded (no active SOS) |  |
| SUP-010 | done | done | 4/4 of 4 | EN+HI frames reviewed; names, phones, descriptions blurred; needs_decision: callback close/reopen not recorded (no pending callbacks) |  |
| SUP-011 | done | done | 4/4 of 4 | HI frames reviewed; names/phones blurred, test callback only; needs_decision: closing a callback not recorded (no pending callbacks) |  |
| SUP-012 | done | done | 4/4 of 4 | EN+HI frames reviewed; subjects and users blurred, ticket ids visible |  |
| SUP-013 | done | done | 4/4 of 4 | EN frames reviewed; empty New Ticket dialog, nothing typed or created; needs_decision: ticket creation not submitted (would write) |  |
| SUP-014 | done | done | 4/4 of 4 | EN+HI frames reviewed after 2 re-records; email, phone, city and user id blurred; needs_decision: none |  |
| SUP-016 | done | done | 4/4 of 4 | EN+HI frames reviewed after re-record; contact details blurred; needs_decision: status/priority change and re-open not performed (read-only) |  |
| SUP-017 | done | done | 4/4 of 4 | EN+HI frames reviewed; contact details blurred; needs_decision: download/email transcript not clicked (outbound email) |  |
| SUP-023 | done | done | 4/4 of 4 | EN frames reviewed; FAQ content only; needs_decision: New FAQ form opened, not saved |  |
| SUP-024 | done | done | 4/4 of 4 | HI frames reviewed; FAQ content only; needs_decision: edit/hide/delete not performed (writes) |  |
| SUP-025 | done | done | 4/4 of 4 | EN frames reviewed; FAQ content only, no personal data |  |
| SUP-026 | done | done | 4/4 of 4 | EN frames reviewed; queue is empty on production (No submissions yet); needs_decision: re-record when a real submission exists to show Convert/Ignore |  |
| SUP-027 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |

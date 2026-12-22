# Video ledger

Updated by the video pipeline after every video. Columns: ID, English, Hindi, renditions (1080/720/480/360), QA, note.

| ID | EN | HI | Renditions | QA | Note |
|---|---|---|---|---|---|
| CRM-001 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| CRM-007 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| CRM-008 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| CRM-009 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| CRM-011 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| FIN-001 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, PII blurred in page | live prod read-only; re-rendered after render-port clash (own render copy, ports 9531/9535); analyst view + Loyalty redirect in voice only; findings FIN-B01, FIN-B02 |
| FIN-006 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only; renditions rebuilt after lock fix |
| FIN-007 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only; sensitive money tiles blurred; finding FIN-B03/FIN-S01 |
| FIN-008 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | live prod read-only; Save never clicked |
| MKT-001 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| MKT-002 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: No MARKETING_EDITOR login was available; the editor sidebar is explained over the manager sidebar (the items an editor loses are highlighted), not shown side by side. Record again with an editor account if a side-by-side view is wanted. |
| MKT-003 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The Claude / ChatGPT side (adding the connector, the OAuth consent screen, the chat itself) is outside the portal and was not recorded; the video shows the portal screens the tools read, and the MCP card shows a sample result. Record the chat side separately if wanted. |
| MKT-004 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | needs_decision: The Claude / ChatGPT side (adding the connector, the OAuth consent screen, the chat itself) is outside the portal and was not recorded; the video shows the portal screens the tools read, and the MCP card shows a sample result. Record the chat side separately if wanted. |
| PAR-001 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| PAR-002 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| PAR-003 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| PAR-004 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| SUP-001 | done | done | 4/4 of 4 | auto-checks pass; EN and HI frames reviewed after re-record: staff email blurred on login help line, Profile page and sidebar | needs_decision: sign-in itself is not recorded (the click would open the security gate); the Support access-denied screen is shown with a second account that has no Support role. |
| SUP-002 | done | done | 4/4 of 4 | auto-checks pass; EN frames reviewed, no PII, no foreign content |  |
| SUP-008 | done | done | 4/4 of 4 | auto-checks pass; EN frames reviewed (names, phones blurred; MCP card shows prompt and tool) | needs_decision: Live refresh and the new-alert beep were not recorded: production has no Active SOS and raising a test SOS would alert real staff. Described in the narration only. |
| SUP-009 | done | done | 4/4 of 4 | EN frames reviewed; names/phones blurred; needs_decision: SOS acknowledge/resolve not recorded (no active SOS) |  |
| SUP-010 | done | done | 4/4 of 4 | EN+HI frames reviewed; names, phones, descriptions blurred; needs_decision: callback close/reopen not recorded (no pending callbacks) |  |
| SUP-011 | done | done | 4/4 of 4 | HI frames reviewed; names/phones blurred, test callback only; needs_decision: closing a callback not recorded (no pending callbacks) |  |

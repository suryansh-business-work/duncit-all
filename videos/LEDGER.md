# Video ledger

Updated by the video pipeline after every video. Columns: ID, English, Hindi, renditions (1080/720/480/360), QA, note.

| ID | EN | HI | Renditions | QA | Note |
|---|---|---|---|---|---|
| CRM-001 | done | done | 4/4 of 4 | auto-checks pass; visual review pending | sample approved by user; re-recorded with zooms and cut loads |
| CRM-007 | done | done | 4/4 of 4 | auto-checks pass; visual review pending |  |
| FIN-001 | done | done | 4/4 of 4 | auto-checks pass; frames reviewed, PII blurred in page | live prod read-only; re-rendered after render-port clash (own render copy, ports 9531/9535); analyst view + Loyalty redirect in voice only; findings FIN-B01, FIN-B02 |
| SUP-001 | redo | redo | - | not done: first take showed the staff email unblurred; re-recording with page-level blur and own render ports |  |
| SUP-002 | done | done | 4/4 of 4 | auto-checks pass; EN frames reviewed, no PII, no foreign content |  |
| PAR-001 | done | done | 1/1 of 4 | auto-checks pass; visual review pending |  |

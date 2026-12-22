# Finance and Onboarding portals: findings from video recording

Written by the Finance/Onboarding video agent. Local IDs (FIN-B = bug, FIN-S = suggestion, ONB-B / ONB-S for Onboarding); the main agent merges these into BUGS.md and SUGGESTIONS.md. Confirmed-on-screen means seen on the live production portal while recording; only-from-code means read in source and not seen. Evidence is under `videos/evidence/<ID>/` (personal data blurred in the page itself before the screenshot was taken).

| ID | Video | Severity | What happens | Steps to reproduce | Why it matters / suggested fix | Confirmed | Evidence |
|---|---|---|---|---|---|---|---|
| FIN-B01 | FIN-001 | medium | Profile page shows a raw localisation key `ui.brandSocial.title` instead of a heading (under "Access roles") | Sign in to finance.duncit.com, open Profile (click your name at the bottom of the sidebar), scroll to the social icons card | Untranslated key leaks to staff; add the key to the shipped bundle or the server seed (`ui.brandSocial.title`) | confirmed on screen | evidence/FIN-B01/profile-raw-localisation-key.jpg |
| FIN-B02 | FIN-001 | low | Dashboard: five of six cards read "-100.0% vs last month" while Pod Expenses reads "+0.0%", on 22 Dec | Open the Dashboard on production | Looks like a broken or misleading trend when the current month has no data yet (everything -100%); show "no data this month" or compare like-for-like day ranges | confirmed on screen (cause not checked) | evidence/FIN-B02/dashboard-all-cards-minus-100-percent.jpg |

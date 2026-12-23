# SUPPORT playlist M: MCP track (Support connector)

5 of 5 videos recorded. Every video has English and Hindi versions, each 3:00 or shorter.

| ID | Title (EN) | Title (HI) | EN | HI | Summary |
|---|---|---|---|---|---|
| SUP-003 | Connect the Support MCP in Claude or ChatGPT | Support MCP को Claude या ChatGPT में जोड़ें | 1:41 | 1:48 | The Duncit MCP portal explains how to connect an AI app to the Support tools. You see the connector URLs, the step by step guide for Claude and ChatGPT, the list of connections, and the first two tools to try: who am I and list my tools. |
| SUP-004 | MCP safety: permissions, reason, confirmation | MCP safety: permission, reason और confirmation | 1:44 | 1:53 | Every MCP tool call passes the same safety rules on the server. You see the Tools list with its Read, Write and Destructive risk labels, the needs confirmation column, the settings with the write switch and the injection guard, and the activity log with a reason for every write. |
| SUP-005 | Flagship prompt 1: morning queue triage | Flagship prompt 1: सुबह की queue triage | 1:31 | 1:34 | One prompt reads every Support queue and sums up what needs action. You see the prompt, the five read tools it uses, and then the same numbers on the Dashboard and in the queues, to prove they match. |
| SUP-006 | Flagship prompt 2: Learnings health check | Flagship prompt 2: Learnings health check | 1:25 | 1:28 | A read only review of how the Learnings videos are doing. You see the prompt, the four read tools behind it, and the Insights page that proves the answer: the top videos, the completion and helpful rates, and the drafts. |
| SUP-007 | MCP only: reports and Learnings comments (moderation) | सिर्फ़ MCP: reports और Learnings comments (moderation) | 1:36 | 1:41 | The Support portal has no screen for reported content, so MCP is the only way to handle it from this connector. You see the Moderation tools in the MCP portal, which ones only read and which ones act, and why take down and mail need your confirmation. |

## What is covered where

| Feature or topic | Video | At |
|---|---|---|
| MCP Guide page: what MCP is for | SUP-003 | 0:05 |
| Why: ask in plain words, every call is on record | SUP-003 | 0:19 |
| Who: agents and managers with the MCP user role | SUP-003 | 0:31 |
| Connector URLs and the Claude and ChatGPT steps | SUP-003 | 0:42 |
| Connect page URLs; Connections list | SUP-003 | 1:03 |
| MCP: mcp_whoami, mcp_list_tools | SUP-003 | 1:19 |
| Tools page: risk and confirmation columns | SUP-004 | 0:05 |
| Why: server enforces; Read, Write, Destructive | SUP-004 | 0:18 |
| Who needs to know | SUP-004 | 0:31 |
| Four rules: permissions, reason, confirmation, no guessing | SUP-004 | 0:38 |
| Settings: write switch and injection guard; Activity log with reasons | SUP-004 | 1:00 |
| MCP: mcp_describe_tool, mcp_my_usage, mcp_audit_tools | SUP-004 | 1:18 |
| The five queues the prompt reads | SUP-005 | 0:05 |
| Why: ten clicks saved, SOS first | SUP-005 | 0:20 |
| Who uses it | SUP-005 | 0:30 |
| The same counts on the Dashboard | SUP-005 | 0:34 |
| SOS Alerts, Tickets, Chat with Us match the counts | SUP-005 | 0:50 |
| MCP: pods_bouncer_sos_alerts, pods_bouncer_callback_requests, support_tickets, support_support_chat_sessions, support_faq_submissions_table | SUP-005 | 1:07 |
| The numbers the prompt reads: plays, views, completion | SUP-006 | 0:05 |
| Why: decide what to re-record or publish | SUP-006 | 0:18 |
| Who uses it | SUP-006 | 0:26 |
| By learning table proves the answer | SUP-006 | 0:31 |
| Videos page lists the drafts | SUP-006 | 0:47 |
| MCP: support_tutorial_stats, support_tutorial_insights, support_tutorials_table, support_tutorial_comments | SUP-006 | 1:01 |
| Moderation category on the MCP Tools page | SUP-007 | 0:05 |
| Why: every decision has a reason on record | SUP-007 | 0:19 |
| Who: Legal or moderation staff | SUP-007 | 0:31 |
| Read tools versus action tools | SUP-007 | 0:40 |
| Take down and mail need confirmation | SUP-007 | 0:55 |
| MCP: moderation_content_reports_table, moderation_content_report, moderation_content_report_stats, moderation_mark_reported_content_ok, moderation_take_down_reported_content, moderation_send_content_report_mail | SUP-007 | 1:11 |

## Videos

### SUP-003: Connect the Support MCP in Claude or ChatGPT

Hindi title: Support MCP को Claude या ChatGPT में जोड़ें

Length: EN 1:41, HI 1:48. Tags: Support, MCP, connector, Claude, ChatGPT, mcp_whoami.

The Duncit MCP portal explains how to connect an AI app to the Support tools. You see the connector URLs, the step by step guide for Claude and ChatGPT, the list of connections, and the first two tools to try: who am I and list my tools.

MCP tools: mcp_whoami (R), mcp_list_tools (R)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:18 Why it exists
- 0:31 Who uses it
- 0:42 What you can do
- 1:19 Do it with MCP
- 1:36 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:20 यह क्यों है
- 0:32 कौन इस्तेमाल करता है
- 0:44 आप क्या कर सकते हैं
- 1:24 MCP से कैसे करें
- 1:43 समापन

Shown where (EN):
- 0:05 MCP Guide page: what MCP is for
- 0:19 Why: ask in plain words, every call is on record
- 0:31 Who: agents and managers with the MCP user role
- 0:42 Connector URLs and the Claude and ChatGPT steps
- 1:03 Connect page URLs; Connections list
- 1:19 MCP: mcp_whoami, mcp_list_tools

### SUP-004: MCP safety: permissions, reason, confirmation

Hindi title: MCP safety: permission, reason और confirmation

Length: EN 1:44, HI 1:53. Tags: Support, MCP, safety, permissions, confirmation, reason.

Every MCP tool call passes the same safety rules on the server. You see the Tools list with its Read, Write and Destructive risk labels, the needs confirmation column, the settings with the write switch and the injection guard, and the activity log with a reason for every write.

MCP tools: mcp_describe_tool (R), mcp_my_usage (R), mcp_audit_tools (R)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:18 Why it exists
- 0:30 Who uses it
- 0:38 What you can do
- 1:18 Do it with MCP
- 1:39 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:20 यह क्यों है
- 0:34 कौन इस्तेमाल करता है
- 0:42 आप क्या कर सकते हैं
- 1:24 MCP से कैसे करें
- 1:48 समापन

Shown where (EN):
- 0:05 Tools page: risk and confirmation columns
- 0:18 Why: server enforces; Read, Write, Destructive
- 0:31 Who needs to know
- 0:38 Four rules: permissions, reason, confirmation, no guessing
- 1:00 Settings: write switch and injection guard; Activity log with reasons
- 1:18 MCP: mcp_describe_tool, mcp_my_usage, mcp_audit_tools

### SUP-005: Flagship prompt 1: morning queue triage

Hindi title: Flagship prompt 1: सुबह की queue triage

Length: EN 1:31, HI 1:34. Tags: Support, MCP, triage, queues, prompt.

One prompt reads every Support queue and sums up what needs action. You see the prompt, the five read tools it uses, and then the same numbers on the Dashboard and in the queues, to prove they match.

MCP tools: pods_bouncer_sos_alerts (R), pods_bouncer_callback_requests (R), support_tickets (R), support_support_chat_sessions (R), support_faq_submissions_table (R)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:20 Why it exists
- 0:29 Who uses it
- 0:34 What you can do
- 1:07 Do it with MCP
- 1:26 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:21 यह क्यों है
- 0:30 कौन इस्तेमाल करता है
- 0:35 आप क्या कर सकते हैं
- 1:10 MCP से कैसे करें
- 1:29 समापन

Shown where (EN):
- 0:05 The five queues the prompt reads
- 0:20 Why: ten clicks saved, SOS first
- 0:30 Who uses it
- 0:34 The same counts on the Dashboard
- 0:50 SOS Alerts, Tickets, Chat with Us match the counts
- 1:07 MCP: pods_bouncer_sos_alerts, pods_bouncer_callback_requests, support_tickets, support_support_chat_sessions, support_faq_submissions_table

### SUP-006: Flagship prompt 2: Learnings health check

Hindi title: Flagship prompt 2: Learnings health check

Length: EN 1:25, HI 1:28. Tags: Support, MCP, Learnings, insights, prompt.

A read only review of how the Learnings videos are doing. You see the prompt, the four read tools behind it, and the Insights page that proves the answer: the top videos, the completion and helpful rates, and the drafts.

MCP tools: support_tutorial_stats (R), support_tutorial_insights (R), support_tutorials_table (R), support_tutorial_comments (R)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:18 Why it exists
- 0:26 Who uses it
- 0:31 What you can do
- 1:01 Do it with MCP
- 1:20 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:18 यह क्यों है
- 0:26 कौन इस्तेमाल करता है
- 0:31 आप क्या कर सकते हैं
- 1:03 MCP से कैसे करें
- 1:23 समापन

Shown where (EN):
- 0:05 The numbers the prompt reads: plays, views, completion
- 0:18 Why: decide what to re-record or publish
- 0:26 Who uses it
- 0:31 By learning table proves the answer
- 0:47 Videos page lists the drafts
- 1:01 MCP: support_tutorial_stats, support_tutorial_insights, support_tutorials_table, support_tutorial_comments

### SUP-007: MCP only: reports and Learnings comments (moderation)

Hindi title: सिर्फ़ MCP: reports और Learnings comments (moderation)

Length: EN 1:36, HI 1:41. Tags: Support, MCP, moderation, content reports, take down.

The Support portal has no screen for reported content, so MCP is the only way to handle it from this connector. You see the Moderation tools in the MCP portal, which ones only read and which ones act, and why take down and mail need your confirmation.

MCP tools: moderation_content_reports_table (R), moderation_content_report (R), moderation_content_report_stats (R), moderation_mark_reported_content_ok (W), moderation_take_down_reported_content (W), moderation_send_content_report_mail (W)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:18 Why it exists
- 0:30 Who uses it
- 0:40 What you can do
- 1:11 Do it with MCP
- 1:31 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:19 यह क्यों है
- 0:31 कौन इस्तेमाल करता है
- 0:42 आप क्या कर सकते हैं
- 1:15 MCP से कैसे करें
- 1:36 समापन

Shown where (EN):
- 0:05 Moderation category on the MCP Tools page
- 0:19 Why: every decision has a reason on record
- 0:31 Who: Legal or moderation staff
- 0:40 Read tools versus action tools
- 0:55 Take down and mail need confirmation
- 1:11 MCP: moderation_content_reports_table, moderation_content_report, moderation_content_report_stats, moderation_mark_reported_content_ok, moderation_take_down_reported_content, moderation_send_content_report_mail


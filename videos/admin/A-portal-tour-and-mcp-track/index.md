# ADMIN playlist A: Portal tour and MCP track

5 of 5 videos recorded. Every video has English and Hindi versions, each 3:00 or shorter.

| ID | Title (EN) | Title (HI) | EN | HI | Summary |
|---|---|---|---|---|---|
| ADM-001 | Admin Portal Tour: sign in, roles, Hub and sidebar | Admin पोर्टल टूर: साइन-इन, रोल्स, Hub और साइडबार | 2:30 | 2:40 | A first look at admin.duncit.com, the control room for people, cities, the catalog and the look of every Duncit app. You see who may sign in, the access-denied message for an account without an admin role, the sign-in form, the five-tile Hub, the sidebar groups and the header search. |
| ADM-002 | Connect Admin to Claude or ChatGPT (MCP setup) | Admin को Claude या ChatGPT से जोड़ें (MCP सेटअप) | 1:50 | 1:59 | The Duncit MCP portal shows how to connect an AI app to the Admin tools. You see the gateway and Admin connector URLs with their tool counts, the step by step guide for Claude and ChatGPT, and the Connections list where an app can be removed again. |
| ADM-003 | MCP safety: reason, confirmation and permissions | MCP सेफ्टी: रीज़न, कन्फर्मेशन और परमिशन | 1:49 | 2:01 | Every MCP tool call passes the same safety rules on the server. You see the Tools list with its Read, Write and Destructive risk labels and the Needs your OK column, a search for the delete-user tool, the settings with the write switch and the injection guard, and the activity log with a reason for every write. |
| ADM-004 | MCP in practice 1: audit user data issues in plain language | MCP प्रैक्टिस 1: यूज़र डेटा इश्यू प्लेन भाषा में ऑडिट करें | 1:40 | 1:45 | A read-only prompt that finds accounts with missing or duplicate contact data. First you see the same check in the console, the Data Issues filter and the red rows on All Users, then the one sentence that does it through MCP with nothing changed. |
| ADM-005 | MCP in practice 2: give a role safely, with your yes | MCP प्रैक्टिस 2: रोल सुरक्षित तरीके से दें, आपकी हाँ के साथ | 1:35 | 1:40 | A write prompt that adds one role to one user and waits for your confirmation. You see the Access tab and the Manage Roles dialog (opened, never saved), then how the assistant finds the user and the role key, shows what will change, waits for your yes, and leaves a reason in the change log. |

## What is covered where

| Feature or topic | Video | At |
|---|---|---|
| What the Admin Portal is | ADM-001 | 0:05 |
| Why one control room, with the server deciding | ADM-001 | 0:19 |
| Who can sign in: access denied without an admin role | ADM-001 | 0:34 |
| Sign in with email and password; OTP; the setup helper | ADM-001 | 0:55 |
| The Hub: five module tiles | ADM-001 | 1:16 |
| Sidebar: single pages and seven groups | ADM-001 | 1:34 |
| Header search and the roles and portals icon | ADM-001 | 1:55 |
| MCP: mcp_whoami, users_roles | ADM-001 | 2:08 |
| What MCP is and the Guide page | ADM-002 | 0:05 |
| Why: your permissions, same audit log | ADM-002 | 0:19 |
| Who: admins with the MCP user role | ADM-002 | 0:33 |
| Gateway and Admin URLs; the Claude and ChatGPT steps | ADM-002 | 0:43 |
| Connect page: the Admin URL and its tool count | ADM-002 | 1:05 |
| Connections list and Revoke | ADM-002 | 1:20 |
| MCP: mcp_whoami, mcp_list_tools, mcp_search_tools | ADM-002 | 1:30 |
| Tools page: risk and confirmation columns | ADM-003 | 0:05 |
| Why: the server enforces the rules | ADM-003 | 0:20 |
| Who needs to know | ADM-003 | 0:34 |
| Search the delete-user tool: Destructive, needs your OK | ADM-003 | 0:41 |
| Settings: write switch and injection guard; Activity log with reasons | ADM-003 | 1:02 |
| MCP: mcp_describe_tool, mcp_my_usage, users_delete_user | ADM-003 | 1:24 |
| What the prompt finds | ADM-004 | 0:05 |
| Why one sentence beats ten clicks | ADM-004 | 0:16 |
| Who cleans data before a campaign | ADM-004 | 0:30 |
| Console: Data Issues filter, duplicate phone | ADM-004 | 0:37 |
| Red rows and issue chips; clear the filter | ADM-004 | 0:56 |
| MCP: users_users_table, users_user | ADM-004 | 1:12 |
| The Access tab: where roles live | ADM-005 | 0:05 |
| Why: ask first, reason, change log | ADM-005 | 0:18 |
| Who gives roles | ADM-005 | 0:30 |
| Manage Roles dialog, closed without saving | ADM-005 | 0:38 |
| The assistant waits for your yes | ADM-005 | 0:52 |
| MCP: users_user, users_roles, users_add_user_role | ADM-005 | 1:09 |

## Videos

### ADM-001: Admin Portal Tour: sign in, roles, Hub and sidebar

Hindi title: Admin पोर्टल टूर: साइन-इन, रोल्स, Hub और साइडबार

Length: EN 2:30, HI 2:40. Tags: Admin, portal tour, sign in, roles, Hub, sidebar, getting started.

A first look at admin.duncit.com, the control room for people, cities, the catalog and the look of every Duncit app. You see who may sign in, the access-denied message for an account without an admin role, the sign-in form, the five-tile Hub, the sidebar groups and the header search.

MCP tools: mcp_whoami (R), users_roles (R)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:19 Why it exists
- 0:34 Who uses it
- 0:54 What you can do
- 2:08 Do it with MCP
- 2:25 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:19 यह क्यों है
- 0:35 कौन इस्तेमाल करता है
- 0:58 आप क्या कर सकते हैं
- 2:16 MCP से कैसे करें
- 2:36 समापन

Shown where (EN):
- 0:05 What the Admin Portal is
- 0:19 Why one control room, with the server deciding
- 0:34 Who can sign in: access denied without an admin role
- 0:55 Sign in with email and password; OTP; the setup helper
- 1:16 The Hub: five module tiles
- 1:34 Sidebar: single pages and seven groups
- 1:55 Header search and the roles and portals icon
- 2:08 MCP: mcp_whoami, users_roles

### ADM-002: Connect Admin to Claude or ChatGPT (MCP setup)

Hindi title: Admin को Claude या ChatGPT से जोड़ें (MCP सेटअप)

Length: EN 1:50, HI 1:59. Tags: Admin, MCP, connector, Claude, ChatGPT, setup.

The Duncit MCP portal shows how to connect an AI app to the Admin tools. You see the gateway and Admin connector URLs with their tool counts, the step by step guide for Claude and ChatGPT, and the Connections list where an app can be removed again.

MCP tools: mcp_whoami (R), mcp_list_tools (R), mcp_search_tools (R)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:19 Why it exists
- 0:33 Who uses it
- 0:42 What you can do
- 1:29 Do it with MCP
- 1:46 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:21 यह क्यों है
- 0:36 कौन इस्तेमाल करता है
- 0:49 आप क्या कर सकते हैं
- 1:37 MCP से कैसे करें
- 1:54 समापन

Shown where (EN):
- 0:05 What MCP is and the Guide page
- 0:19 Why: your permissions, same audit log
- 0:33 Who: admins with the MCP user role
- 0:43 Gateway and Admin URLs; the Claude and ChatGPT steps
- 1:05 Connect page: the Admin URL and its tool count
- 1:20 Connections list and Revoke
- 1:30 MCP: mcp_whoami, mcp_list_tools, mcp_search_tools

### ADM-003: MCP safety: reason, confirmation and permissions

Hindi title: MCP सेफ्टी: रीज़न, कन्फर्मेशन और परमिशन

Length: EN 1:49, HI 2:01. Tags: Admin, MCP, safety, permissions, confirmation, reason.

Every MCP tool call passes the same safety rules on the server. You see the Tools list with its Read, Write and Destructive risk labels and the Needs your OK column, a search for the delete-user tool, the settings with the write switch and the injection guard, and the activity log with a reason for every write.

MCP tools: mcp_describe_tool (R), mcp_my_usage (R), users_delete_user (W)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:20 Why it exists
- 0:34 Who uses it
- 0:41 What you can do
- 1:23 Do it with MCP
- 1:44 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:20 यह क्यों है
- 0:36 कौन इस्तेमाल करता है
- 0:45 आप क्या कर सकते हैं
- 1:32 MCP से कैसे करें
- 1:56 समापन

Shown where (EN):
- 0:05 Tools page: risk and confirmation columns
- 0:20 Why: the server enforces the rules
- 0:34 Who needs to know
- 0:41 Search the delete-user tool: Destructive, needs your OK
- 1:02 Settings: write switch and injection guard; Activity log with reasons
- 1:24 MCP: mcp_describe_tool, mcp_my_usage, users_delete_user

### ADM-004: MCP in practice 1: audit user data issues in plain language

Hindi title: MCP प्रैक्टिस 1: यूज़र डेटा इश्यू प्लेन भाषा में ऑडिट करें

Length: EN 1:40, HI 1:45. Tags: Admin, MCP, users, data issues, audit, read only.

A read-only prompt that finds accounts with missing or duplicate contact data. First you see the same check in the console, the Data Issues filter and the red rows on All Users, then the one sentence that does it through MCP with nothing changed.

MCP tools: users_users_table (R), users_user (R)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:16 Why it exists
- 0:29 Who uses it
- 0:37 What you can do
- 1:11 Do it with MCP
- 1:35 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:18 यह क्यों है
- 0:31 कौन इस्तेमाल करता है
- 0:41 आप क्या कर सकते हैं
- 1:15 MCP से कैसे करें
- 1:40 समापन

Shown where (EN):
- 0:05 What the prompt finds
- 0:16 Why one sentence beats ten clicks
- 0:30 Who cleans data before a campaign
- 0:37 Console: Data Issues filter, duplicate phone
- 0:56 Red rows and issue chips; clear the filter
- 1:12 MCP: users_users_table, users_user

### ADM-005: MCP in practice 2: give a role safely, with your yes

Hindi title: MCP प्रैक्टिस 2: रोल सुरक्षित तरीके से दें, आपकी हाँ के साथ

Length: EN 1:35, HI 1:40. Tags: Admin, MCP, roles, access, confirmation, write.

A write prompt that adds one role to one user and waits for your confirmation. You see the Access tab and the Manage Roles dialog (opened, never saved), then how the assistant finds the user and the role key, shows what will change, waits for your yes, and leaves a reason in the change log.

MCP tools: users_user (R), users_roles (R), users_add_user_role (W)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:18 Why it exists
- 0:29 Who uses it
- 0:38 What you can do
- 1:08 Do it with MCP
- 1:30 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:18 यह क्यों है
- 0:30 कौन इस्तेमाल करता है
- 0:40 आप क्या कर सकते हैं
- 1:12 MCP से कैसे करें
- 1:35 समापन

Shown where (EN):
- 0:05 The Access tab: where roles live
- 0:18 Why: ask first, reason, change log
- 0:30 Who gives roles
- 0:38 Manage Roles dialog, closed without saving
- 0:52 The assistant waits for your yes
- 1:09 MCP: users_user, users_roles, users_add_user_role


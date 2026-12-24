# ONBOARDING playlist L: APIs and integrations

6 of 6 videos recorded. Every video has English and Hindi versions, each 3:00 or shorter.

| ID | Title (EN) | Title (HI) | EN | HI | Summary |
|---|---|---|---|---|---|
| ONB-089 | API catalogue and the API tester | API कैटलॉग और API टेस्टर | 1:23 | 1:27 | The API and Test tab lists the Onboarding endpoints partners can call, grouped as Configuration, Availability, Applicant and Meetings, with a tester for each. |
| ONB-090 | Integrations: built-in channels and partner API clients | इंटीग्रेशन: बिल्ट-इन चैनल और पार्टनर API क्लाइंट | 1:31 | 1:37 | The Integrations tab lists the built-in channels, which are Email, Duncit MCP, OpenWA and the website, and below them the partner API clients. |
| ONB-091 | Callback hooks and deliveries | कॉलबैक हुक और डिलीवरी | 1:31 | 1:37 | Callback hooks post applicant events to a partner's own web address. The deliveries table shows what was sent and lets you retry failures. |
| ONB-092 | Event channels | इवेंट चैनल | 1:26 | 1:33 | Event channels is the map of how each applicant event is sent: by email, and through OpenWA on WhatsApp when its switch is on. |
| ONB-093 | Integration health checks | इंटीग्रेशन हेल्थ चेक | 1:34 | 1:41 | The Health and validation tab shows how each channel is doing, and lets you run checks whenever you want. |
| ONB-094 | Integration logs | इंटीग्रेशन लॉग | 1:18 | 1:19 | Integration Logs is the shared table of every API request, callback, WhatsApp message and booking event, with credentials and contact details masked. |

## What is covered where

| Feature or topic | Video | At |
|---|---|---|
| The Onboarding API catalogue | ONB-089 | 0:05 |
| Why: listed and testable endpoints | ONB-089 | 0:17 |
| Who uses it | ONB-089 | 0:29 |
| Endpoint cards | ONB-089 | 0:32 |
| Run a test and read the response | ONB-089 | 0:44 |
| MCP: onboarding_onboarding_api_catalogue, onboarding_test_onboarding_api | ONB-089 | 1:00 |
| Built-in channels and partner API clients | ONB-090 | 0:05 |
| Why: a switch affects applicants at once | ONB-090 | 0:17 |
| Who uses it | ONB-090 | 0:23 |
| The channel switches | ONB-090 | 0:25 |
| Add a client, a key shown once, rotate and revoke | ONB-090 | 0:38 |
| MCP: onboarding_onboarding_integrations, onboarding_update_onboarding_integration, onboarding_revoke_onboarding_api_client | ONB-090 | 1:03 |
| Callback hooks and deliveries | ONB-091 | 0:05 |
| Why: events in the partner system, with recovery | ONB-091 | 0:16 |
| Who uses it | ONB-091 | 0:23 |
| Add a hook: name, address and events | ONB-091 | 0:26 |
| The deliveries table and retry | ONB-091 | 0:47 |
| MCP: onboarding_onboarding_callback_hooks, onboarding_onboarding_deliveries_table, onboarding_save_onboarding_callback_hook, onboarding_test_onboarding_callback_hook, onboarding_retry_onboarding_delivery | ONB-091 | 1:10 |
| The event channel map | ONB-092 | 0:05 |
| Why: the right sender | ONB-092 | 0:15 |
| Who uses it | ONB-092 | 0:21 |
| Reading the event rows | ONB-092 | 0:26 |
| Change a switch and Save | ONB-092 | 0:47 |
| MCP: onboarding_onboarding_channel_settings, onboarding_save_onboarding_channel_settings | ONB-092 | 1:06 |
| Health and validation | ONB-093 | 0:05 |
| Why: find a broken channel first | ONB-093 | 0:13 |
| Who uses it | ONB-093 | 0:17 |
| Channel health and Run validation | ONB-093 | 0:20 |
| Reading Pass and Warning rows | ONB-093 | 0:37 |
| Run the safe API tests | ONB-093 | 0:52 |
| MCP: onboarding_onboarding_integration_health, onboarding_validate_onboarding_integration, onboarding_run_onboarding_safe_tests | ONB-093 | 1:07 |
| The integration log | ONB-094 | 0:05 |
| Why: show what happened | ONB-094 | 0:17 |
| Who uses it | ONB-094 | 0:25 |
| Columns, filters and sorting | ONB-094 | 0:28 |
| The details drawer and search | ONB-094 | 0:43 |
| MCP: onboarding_onboarding_integration_logs_table | ONB-094 | 0:56 |

## Videos

### ONB-089: API catalogue and the API tester

Hindi title: API कैटलॉग और API टेस्टर

Length: EN 1:23, HI 1:27. Tags: Onboarding, APIs & Integrations, API, catalogue, tester.

The API and Test tab lists the Onboarding endpoints partners can call, grouped as Configuration, Availability, Applicant and Meetings, with a tester for each.

MCP tools: onboarding_onboarding_api_catalogue (R), onboarding_test_onboarding_api (W)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:17 Why it exists
- 0:28 What it is used for
- 0:32 What you can do
- 1:00 Do it with MCP
- 1:18 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:18 यह क्यों है
- 0:30 किस काम आता है
- 0:34 आप क्या कर सकते हैं
- 1:02 MCP से कैसे करें
- 1:22 समापन

Shown where (EN):
- 0:05 The Onboarding API catalogue
- 0:17 Why: listed and testable endpoints
- 0:29 Who uses it
- 0:32 Endpoint cards
- 0:44 Run a test and read the response
- 1:00 MCP: onboarding_onboarding_api_catalogue, onboarding_test_onboarding_api

### ONB-090: Integrations: built-in channels and partner API clients

Hindi title: इंटीग्रेशन: बिल्ट-इन चैनल और पार्टनर API क्लाइंट

Length: EN 1:31, HI 1:37. Tags: Onboarding, APIs & Integrations, channels, API clients, keys.

The Integrations tab lists the built-in channels, which are Email, Duncit MCP, OpenWA and the website, and below them the partner API clients.

MCP tools: onboarding_onboarding_integrations (R), onboarding_update_onboarding_integration (W), onboarding_revoke_onboarding_api_client (W)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:16 Why it exists
- 0:23 What it is used for
- 0:25 What you can do
- 1:03 Do it with MCP
- 1:26 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:16 यह क्यों है
- 0:24 किस काम आता है
- 0:26 आप क्या कर सकते हैं
- 1:08 MCP से कैसे करें
- 1:32 समापन

Shown where (EN):
- 0:05 Built-in channels and partner API clients
- 0:17 Why: a switch affects applicants at once
- 0:23 Who uses it
- 0:25 The channel switches
- 0:38 Add a client, a key shown once, rotate and revoke
- 1:03 MCP: onboarding_onboarding_integrations, onboarding_update_onboarding_integration, onboarding_revoke_onboarding_api_client

### ONB-091: Callback hooks and deliveries

Hindi title: कॉलबैक हुक और डिलीवरी

Length: EN 1:31, HI 1:37. Tags: Onboarding, APIs & Integrations, callback hooks, deliveries.

Callback hooks post applicant events to a partner's own web address. The deliveries table shows what was sent and lets you retry failures.

MCP tools: onboarding_onboarding_callback_hooks (R), onboarding_onboarding_deliveries_table (R), onboarding_save_onboarding_callback_hook (W), onboarding_test_onboarding_callback_hook (W), onboarding_retry_onboarding_delivery (W)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:16 Why it exists
- 0:22 What it is used for
- 0:26 What you can do
- 1:09 Do it with MCP
- 1:26 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:17 यह क्यों है
- 0:24 किस काम आता है
- 0:28 आप क्या कर सकते हैं
- 1:15 MCP से कैसे करें
- 1:32 समापन

Shown where (EN):
- 0:05 Callback hooks and deliveries
- 0:16 Why: events in the partner system, with recovery
- 0:23 Who uses it
- 0:26 Add a hook: name, address and events
- 0:47 The deliveries table and retry
- 1:10 MCP: onboarding_onboarding_callback_hooks, onboarding_onboarding_deliveries_table, onboarding_save_onboarding_callback_hook, onboarding_test_onboarding_callback_hook, onboarding_retry_onboarding_delivery

### ONB-092: Event channels

Hindi title: इवेंट चैनल

Length: EN 1:26, HI 1:33. Tags: Onboarding, APIs & Integrations, event channels, AiSensy, OpenWA.

Event channels is the map of how each applicant event is sent: by email, and through OpenWA on WhatsApp when its switch is on.

MCP tools: onboarding_onboarding_channel_settings (R), onboarding_save_onboarding_channel_settings (W)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:14 Why it exists
- 0:21 What it is used for
- 0:26 What you can do
- 1:06 Do it with MCP
- 1:21 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:16 यह क्यों है
- 0:23 किस काम आता है
- 0:27 आप क्या कर सकते हैं
- 1:11 MCP से कैसे करें
- 1:28 समापन

Shown where (EN):
- 0:05 The event channel map
- 0:15 Why: the right sender
- 0:21 Who uses it
- 0:26 Reading the event rows
- 0:47 Change a switch and Save
- 1:06 MCP: onboarding_onboarding_channel_settings, onboarding_save_onboarding_channel_settings

### ONB-093: Integration health checks

Hindi title: इंटीग्रेशन हेल्थ चेक

Length: EN 1:34, HI 1:41. Tags: Onboarding, APIs & Integrations, health, validation, safe tests.

The Health and validation tab shows how each channel is doing, and lets you run checks whenever you want.

MCP tools: onboarding_onboarding_integration_health (R), onboarding_validate_onboarding_integration (R), onboarding_run_onboarding_safe_tests (W)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:12 Why it exists
- 0:17 What it is used for
- 0:20 What you can do
- 1:07 Do it with MCP
- 1:29 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:13 यह क्यों है
- 0:18 किस काम आता है
- 0:21 आप क्या कर सकते हैं
- 1:12 MCP से कैसे करें
- 1:36 समापन

Shown where (EN):
- 0:05 Health and validation
- 0:13 Why: find a broken channel first
- 0:17 Who uses it
- 0:20 Channel health and Run validation
- 0:37 Reading Pass and Warning rows
- 0:52 Run the safe API tests
- 1:07 MCP: onboarding_onboarding_integration_health, onboarding_validate_onboarding_integration, onboarding_run_onboarding_safe_tests

### ONB-094: Integration logs

Hindi title: इंटीग्रेशन लॉग

Length: EN 1:18, HI 1:19. Tags: Onboarding, Integration Logs, logs, errors, drawer.

Integration Logs is the shared table of every API request, callback, WhatsApp message and booking event, with credentials and contact details masked.

MCP tools: onboarding_onboarding_integration_logs_table (R)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:16 Why it exists
- 0:24 What it is used for
- 0:28 What you can do
- 0:56 Do it with MCP
- 1:13 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:16 यह क्यों है
- 0:25 किस काम आता है
- 0:28 आप क्या कर सकते हैं
- 0:56 MCP से कैसे करें
- 1:14 समापन

Shown where (EN):
- 0:05 The integration log
- 0:17 Why: show what happened
- 0:25 Who uses it
- 0:28 Columns, filters and sorting
- 0:43 The details drawer and search
- 0:56 MCP: onboarding_onboarding_integration_logs_table


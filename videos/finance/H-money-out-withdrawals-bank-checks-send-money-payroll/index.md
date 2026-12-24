# FINANCE playlist H: Money Out (withdrawals, bank checks, send money, payroll)

11 of 11 videos recorded. Every video has English and Hindi versions, each 3:00 or shorter.

| ID | Title (EN) | Title (HI) | EN | HI | Summary |
|---|---|---|---|---|---|
| FIN-037 | Withdrawal Payments: pods and roles | Withdrawal Payments: pods और रोल | 1:49 | 1:54 | Withdrawal Payments lists the withdrawal requests raised against each pod by hosts, venue owners, e-commerce brands and club admins. This video shows the role filter, the pod list and the detail table with withdrawer, method, role, schedule, amount, masked account, decision and payment status. Names and bank details are blurred. |
| FIN-038 | Decide a withdrawal: approve, partial or reject | विड्रॉअल का फ़ैसला: अप्रूव, पार्शियल या रिजेक्ट | 1:43 | 1:49 | A finance manager decides each withdrawal request: approve the full amount, approve a smaller amount with a reason, or reject it. This video shows the Decision and Review columns of a pod and explains the decision dialog and its rules. No decision was made on the live portal. |
| FIN-039 | Payout status: refresh, retry and reject | पेआउट स्टेटस: रिफ्रेश, रिट्राई और रिजेक्ट | 1:41 | 1:45 | After a withdrawal is approved, the payout travels to the bank. This video explains the Payment, Razorpay payout and Bank reference columns, what the statuses mean, and the row actions to refresh a status, retry a failed payout or reject it. Nothing was retried on the live portal. |
| FIN-040 | Withdrawal Logs | Withdrawal Logs | 1:28 | 1:33 | Withdrawal Logs records every decision and payment step on a withdrawal: who acted, what was approved and why, and what Razorpay reported. Entries cannot be edited or removed. This video explains each column. The log is empty on production today, because no withdrawal activity has been recorded. |
| FIN-041 | Withdrawal Settings: minimum balance per role | Withdrawal Settings: हर रोल का मिनिमम बैलेंस | 1:39 | 1:44 | Withdrawal Settings sets the minimum withdrawable balance each partner role must reach before raising a withdrawal: host, venue owner, e-commerce brand and club admin. Each role is saved on its own. This video explains the fields and the rule that a change never affects a pending request. Nothing was saved. |
| FIN-042 | Bank Verification: the Rs 1 check | Bank Verification: ₹1 चेक | 1:34 | 1:39 | Before a person is paid, a one rupee check is sent to their bank account or UPI ID to confirm the account works and the name matches. This video explains the Bank Verification list: Checked on, For, Record, Holder name entered, Name at the bank, Method, Account and Result. The list is empty on production because bank checks are not set up. |
| FIN-043 | Send Money part 1: choose the recipient and account | Send Money भाग 1: रिसीवर और अकाउंट चुनें | 1:47 | 1:51 | Send Money pays a person by hand: salary, a manual refund, a reimbursement or an adjustment. This first video shows the page, the warning that it is switched off while payouts are not set up, and how to choose the Recipient and the account to pay. Nothing was typed or sent. |
| FIN-044 | Send Money part 2: amount, reason and confirmation | Send Money भाग 2: रकम, वजह और कन्फर्मेशन | 1:48 | 1:51 | The rest of the Send Money form: Amount, Payment category, Withdrawal Method (IMPS), a required Reason the recipient will see, optional notes, a supporting reference and a supporting document link, then the Send Money button and its confirmation. The button was never pressed and nothing was typed. |
| FIN-045 | Send Money Logs: status and retry | Send Money Logs: स्टेटस और रिट्राई | 1:26 | 1:29 | Send Money Logs lists every manual payment: who received it, how much and why, who sent and approved it, and where the bank stands. This video explains the columns and the Review action. The log is empty on production because nothing has been sent from Send Money yet. |
| FIN-046 | Payroll part 1: runs, tabs and run detail | Payroll भाग 1: रन, टैब और रन डिटेल | 1:33 | 1:40 | Payroll lists the monthly salary runs that HR has approved, in tabs: Waiting for release, Released, Paid and All. This video explains the columns (Month, Status, Employees, Net pay, Scheduled pay date, Paying on) and what a run detail shows. The list is empty on production because no payroll is waiting. |
| FIN-047 | Payroll part 2: release, send back and pay held | Payroll भाग 2: रिलीज़, send back और pay held | 1:34 | 1:36 | A finance manager can release an approved payroll run so it is paid through RazorpayX, send it back to HR with a reason, or pay a held individual. This video explains the three actions and their rules. Nothing was released on the live portal; no payroll run exists to act on. |

## What is covered where

| Feature or topic | Video | At |
|---|---|---|
| What Withdrawal Payments is | FIN-037 | 0:05 |
| Why requests are grouped by pod | FIN-037 | 0:20 |
| Finance managers decide | FIN-037 | 0:32 |
| Role filter, pod list and detail | FIN-037 | 0:39 |
| MCP: finance_pod_withdrawal_groups_table | FIN-037 | 1:24 |
| The decision on a withdrawal | FIN-038 | 0:05 |
| Why a person decides | FIN-038 | 0:18 |
| Finance managers only | FIN-038 | 0:31 |
| The decision dialog and its rules | FIN-038 | 0:38 |
| MCP: finance_decide_withdrawal | FIN-038 | 1:18 |
| Where the money is after approval | FIN-039 | 0:05 |
| Why finance watches the status | FIN-039 | 0:17 |
| Finance managers | FIN-039 | 0:29 |
| Statuses and row actions | FIN-039 | 0:36 |
| MCP: finance_retry_withdrawal_payout | FIN-039 | 1:17 |
| What the log keeps | FIN-040 | 0:05 |
| Why an audit log | FIN-040 | 0:16 |
| Finance and auditors | FIN-040 | 0:26 |
| The columns | FIN-040 | 0:34 |
| MCP: finance_payout_audit_table | FIN-040 | 1:07 |
| The floor for each role | FIN-041 | 0:05 |
| Why a minimum | FIN-041 | 0:20 |
| Finance managers | FIN-041 | 0:31 |
| One role at a time | FIN-041 | 0:37 |
| MCP: finance_withdrawal_minimums | FIN-041 | 1:15 |
| The one rupee check | FIN-042 | 0:05 |
| Why test before paying | FIN-042 | 0:14 |
| Finance and support | FIN-042 | 0:27 |
| The columns and an empty list | FIN-042 | 0:33 |
| MCP: finance_bank_checks_table | FIN-042 | 1:11 |
| Pay a person by hand | FIN-043 | 0:05 |
| Why a manual route exists | FIN-043 | 0:22 |
| Finance managers only | FIN-043 | 0:34 |
| The warning and the recipient | FIN-043 | 0:40 |
| MCP: finance_send_money_recipients | FIN-043 | 1:20 |
| The rest of the form | FIN-044 | 0:05 |
| Why every field is checked | FIN-044 | 0:18 |
| Finance managers only | FIN-044 | 0:30 |
| Each field and the confirmation | FIN-044 | 0:38 |
| MCP: finance_send_money | FIN-044 | 1:22 |
| The record of manual payments | FIN-045 | 0:05 |
| Why a manual payment is tracked | FIN-045 | 0:16 |
| Finance and auditors | FIN-045 | 0:26 |
| The columns and status | FIN-045 | 0:30 |
| MCP: finance_payout_audit_table | FIN-045 | 1:06 |
| What Payroll shows finance | FIN-046 | 0:05 |
| Why two sets of eyes | FIN-046 | 0:17 |
| Finance managers release | FIN-046 | 0:30 |
| Tabs, columns and the run detail | FIN-046 | 0:36 |
| MCP: hr_hr_payroll_runs_table | FIN-046 | 1:10 |
| Three actions on a run | FIN-047 | 0:05 |
| Why release is a separate step | FIN-047 | 0:13 |
| Finance managers only | FIN-047 | 0:23 |
| Release, send back and pay held | FIN-047 | 0:32 |
| MCP: finance_release_hr_payroll_run | FIN-047 | 1:15 |

## Videos

### FIN-037: Withdrawal Payments: pods and roles

Hindi title: Withdrawal Payments: pods और रोल

Length: EN 1:49, HI 1:54. Tags: Finance, withdrawals, money out, payouts, MCP.

Withdrawal Payments lists the withdrawal requests raised against each pod by hosts, venue owners, e-commerce brands and club admins. This video shows the role filter, the pod list and the detail table with withdrawer, method, role, schedule, amount, masked account, decision and payment status. Names and bank details are blurred.

MCP tools: finance_pod_withdrawal_groups_table (R), finance_pod_withdrawal_summary (R), finance_pod_withdrawals_table (R), finance_withdrawal_requests (R)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:19 Why it exists
- 0:31 Who uses it
- 0:38 What you can do
- 1:24 Do it with MCP
- 1:41 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:20 यह क्यों है
- 0:33 कौन इस्तेमाल करता है
- 0:41 आप क्या कर सकते हैं
- 1:27 MCP से कैसे करें
- 1:46 समापन

Shown where (EN):
- 0:05 What Withdrawal Payments is
- 0:20 Why requests are grouped by pod
- 0:32 Finance managers decide
- 0:39 Role filter, pod list and detail
- 1:24 MCP: finance_pod_withdrawal_groups_table

### FIN-038: Decide a withdrawal: approve, partial or reject

Hindi title: विड्रॉअल का फ़ैसला: अप्रूव, पार्शियल या रिजेक्ट

Length: EN 1:43, HI 1:49. Tags: Finance, withdrawals, decision, approve, reject, MCP.

A finance manager decides each withdrawal request: approve the full amount, approve a smaller amount with a reason, or reject it. This video shows the Decision and Review columns of a pod and explains the decision dialog and its rules. No decision was made on the live portal.

MCP tools: finance_withdrawal_review (R), finance_decide_withdrawal (W)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:17 Why it exists
- 0:31 Who uses it
- 0:38 What you can do
- 1:17 Do it with MCP
- 1:35 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:17 यह क्यों है
- 0:30 कौन इस्तेमाल करता है
- 0:37 आप क्या कर सकते हैं
- 1:20 MCP से कैसे करें
- 1:41 समापन

Shown where (EN):
- 0:05 The decision on a withdrawal
- 0:18 Why a person decides
- 0:31 Finance managers only
- 0:38 The decision dialog and its rules
- 1:18 MCP: finance_decide_withdrawal

### FIN-039: Payout status: refresh, retry and reject

Hindi title: पेआउट स्टेटस: रिफ्रेश, रिट्राई और रिजेक्ट

Length: EN 1:41, HI 1:45. Tags: Finance, withdrawals, payout status, retry, MCP.

After a withdrawal is approved, the payout travels to the bank. This video explains the Payment, Razorpay payout and Bank reference columns, what the statuses mean, and the row actions to refresh a status, retry a failed payout or reject it. Nothing was retried on the live portal.

MCP tools: finance_pod_withdrawals_table (R), finance_retry_withdrawal_payout (W)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:17 Why it exists
- 0:29 Who uses it
- 0:36 What you can do
- 1:16 Do it with MCP
- 1:36 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:17 यह क्यों है
- 0:29 कौन इस्तेमाल करता है
- 0:36 आप क्या कर सकते हैं
- 1:18 MCP से कैसे करें
- 1:39 समापन

Shown where (EN):
- 0:05 Where the money is after approval
- 0:17 Why finance watches the status
- 0:29 Finance managers
- 0:36 Statuses and row actions
- 1:17 MCP: finance_retry_withdrawal_payout

### FIN-040: Withdrawal Logs

Hindi title: Withdrawal Logs

Length: EN 1:28, HI 1:33. Tags: Finance, withdrawal logs, audit, MCP.

Withdrawal Logs records every decision and payment step on a withdrawal: who acted, what was approved and why, and what Razorpay reported. Entries cannot be edited or removed. This video explains each column. The log is empty on production today, because no withdrawal activity has been recorded.

MCP tools: finance_payout_audit_table (R)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:16 Why it exists
- 0:26 Who uses it
- 0:33 What you can do
- 1:07 Do it with MCP
- 1:20 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:16 यह क्यों है
- 0:27 कौन इस्तेमाल करता है
- 0:35 आप क्या कर सकते हैं
- 1:10 MCP से कैसे करें
- 1:25 समापन

Shown where (EN):
- 0:05 What the log keeps
- 0:16 Why an audit log
- 0:26 Finance and auditors
- 0:34 The columns
- 1:07 MCP: finance_payout_audit_table

### FIN-041: Withdrawal Settings: minimum balance per role

Hindi title: Withdrawal Settings: हर रोल का मिनिमम बैलेंस

Length: EN 1:39, HI 1:44. Tags: Finance, withdrawal settings, minimum balance, roles, MCP.

Withdrawal Settings sets the minimum withdrawable balance each partner role must reach before raising a withdrawal: host, venue owner, e-commerce brand and club admin. Each role is saved on its own. This video explains the fields and the rule that a change never affects a pending request. Nothing was saved.

MCP tools: finance_withdrawal_minimums (R), finance_update_withdrawal_minimums (W)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:19 Why it exists
- 0:31 Who uses it
- 0:37 What you can do
- 1:15 Do it with MCP
- 1:32 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:20 यह क्यों है
- 0:32 कौन इस्तेमाल करता है
- 0:38 आप क्या कर सकते हैं
- 1:18 MCP से कैसे करें
- 1:37 समापन

Shown where (EN):
- 0:05 The floor for each role
- 0:20 Why a minimum
- 0:31 Finance managers
- 0:37 One role at a time
- 1:15 MCP: finance_withdrawal_minimums

### FIN-042: Bank Verification: the Rs 1 check

Hindi title: Bank Verification: ₹1 चेक

Length: EN 1:34, HI 1:39. Tags: Finance, bank verification, Rs 1 check, payout, MCP.

Before a person is paid, a one rupee check is sent to their bank account or UPI ID to confirm the account works and the name matches. This video explains the Bank Verification list: Checked on, For, Record, Holder name entered, Name at the bank, Method, Account and Result. The list is empty on production because bank checks are not set up.

MCP tools: finance_bank_checks_table (R), finance_bank_check (R)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:14 Why it exists
- 0:27 Who uses it
- 0:33 What you can do
- 1:11 Do it with MCP
- 1:26 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:14 यह क्यों है
- 0:27 कौन इस्तेमाल करता है
- 0:34 आप क्या कर सकते हैं
- 1:14 MCP से कैसे करें
- 1:31 समापन

Shown where (EN):
- 0:05 The one rupee check
- 0:14 Why test before paying
- 0:27 Finance and support
- 0:33 The columns and an empty list
- 1:11 MCP: finance_bank_checks_table

### FIN-043: Send Money part 1: choose the recipient and account

Hindi title: Send Money भाग 1: रिसीवर और अकाउंट चुनें

Length: EN 1:47, HI 1:51. Tags: Finance, send money, recipient, payout account, MCP.

Send Money pays a person by hand: salary, a manual refund, a reimbursement or an adjustment. This first video shows the page, the warning that it is switched off while payouts are not set up, and how to choose the Recipient and the account to pay. Nothing was typed or sent.

MCP tools: finance_send_money_options (R), finance_send_money_recipients (R), finance_send_money_recipient (R)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:22 Why it exists
- 0:33 Who uses it
- 0:40 What you can do
- 1:20 Do it with MCP
- 1:39 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:22 यह क्यों है
- 0:33 कौन इस्तेमाल करता है
- 0:40 आप क्या कर सकते हैं
- 1:21 MCP से कैसे करें
- 1:43 समापन

Shown where (EN):
- 0:05 Pay a person by hand
- 0:22 Why a manual route exists
- 0:34 Finance managers only
- 0:40 The warning and the recipient
- 1:20 MCP: finance_send_money_recipients

### FIN-044: Send Money part 2: amount, reason and confirmation

Hindi title: Send Money भाग 2: रकम, वजह और कन्फर्मेशन

Length: EN 1:48, HI 1:51. Tags: Finance, send money, amount, reason, confirmation, MCP.

The rest of the Send Money form: Amount, Payment category, Withdrawal Method (IMPS), a required Reason the recipient will see, optional notes, a supporting reference and a supporting document link, then the Send Money button and its confirmation. The button was never pressed and nothing was typed.

MCP tools: finance_send_money (W)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:18 Why it exists
- 0:30 Who uses it
- 0:37 What you can do
- 1:21 Do it with MCP
- 1:40 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:18 यह क्यों है
- 0:30 कौन इस्तेमाल करता है
- 0:38 आप क्या कर सकते हैं
- 1:24 MCP से कैसे करें
- 1:44 समापन

Shown where (EN):
- 0:05 The rest of the form
- 0:18 Why every field is checked
- 0:30 Finance managers only
- 0:38 Each field and the confirmation
- 1:22 MCP: finance_send_money

### FIN-045: Send Money Logs: status and retry

Hindi title: Send Money Logs: स्टेटस और रिट्राई

Length: EN 1:26, HI 1:29. Tags: Finance, send money logs, status, retry, MCP.

Send Money Logs lists every manual payment: who received it, how much and why, who sent and approved it, and where the bank stands. This video explains the columns and the Review action. The log is empty on production because nothing has been sent from Send Money yet.

MCP tools: finance_payout_audit_table (R)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:15 Why it exists
- 0:25 Who uses it
- 0:30 What you can do
- 1:05 Do it with MCP
- 1:18 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:16 यह क्यों है
- 0:26 कौन इस्तेमाल करता है
- 0:31 आप क्या कर सकते हैं
- 1:08 MCP से कैसे करें
- 1:22 समापन

Shown where (EN):
- 0:05 The record of manual payments
- 0:16 Why a manual payment is tracked
- 0:26 Finance and auditors
- 0:30 The columns and status
- 1:06 MCP: finance_payout_audit_table

### FIN-046: Payroll part 1: runs, tabs and run detail

Hindi title: Payroll भाग 1: रन, टैब और रन डिटेल

Length: EN 1:33, HI 1:40. Tags: Finance, payroll, salary run, HR, MCP.

Payroll lists the monthly salary runs that HR has approved, in tabs: Waiting for release, Released, Paid and All. This video explains the columns (Month, Status, Employees, Net pay, Scheduled pay date, Paying on) and what a run detail shows. The list is empty on production because no payroll is waiting.

MCP tools: hr_hr_payroll_runs_table (R)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:17 Why it exists
- 0:30 Who uses it
- 0:35 What you can do
- 1:10 Do it with MCP
- 1:25 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:18 यह क्यों है
- 0:32 कौन इस्तेमाल करता है
- 0:38 आप क्या कर सकते हैं
- 1:14 MCP से कैसे करें
- 1:32 समापन

Shown where (EN):
- 0:05 What Payroll shows finance
- 0:17 Why two sets of eyes
- 0:30 Finance managers release
- 0:36 Tabs, columns and the run detail
- 1:10 MCP: hr_hr_payroll_runs_table

### FIN-047: Payroll part 2: release, send back and pay held

Hindi title: Payroll भाग 2: रिलीज़, send back और pay held

Length: EN 1:34, HI 1:36. Tags: Finance, payroll, release, send back, pay held, MCP.

A finance manager can release an approved payroll run so it is paid through RazorpayX, send it back to HR with a reason, or pay a held individual. This video explains the three actions and their rules. Nothing was released on the live portal; no payroll run exists to act on.

MCP tools: hr_hr_payroll_runs_table (R), finance_release_hr_payroll_run (W)

Chapters (EN):
- 0:00 Intro
- 0:05 What it is
- 0:13 Why it exists
- 0:23 Who uses it
- 0:32 What you can do
- 1:14 Do it with MCP
- 1:27 Outro

Chapters (HI):
- 0:00 परिचय
- 0:05 यह क्या है
- 0:13 यह क्यों है
- 0:22 कौन इस्तेमाल करता है
- 0:31 आप क्या कर सकते हैं
- 1:14 MCP से कैसे करें
- 1:29 समापन

Shown where (EN):
- 0:05 Three actions on a run
- 0:13 Why release is a separate step
- 0:23 Finance managers only
- 0:32 Release, send back and pay held
- 1:15 MCP: finance_release_hr_payroll_run


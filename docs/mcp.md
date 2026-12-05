# Duncit MCP — connect Claude, ChatGPT and Gemini to Duncit

`mcp.duncit.com` lets an AI app work in Duncit **as you**, with exactly the
consoles and permissions you already have. Everything it does is the same
operation your console would run — the same permission checks, the same pod
history, audit log and notifications — and every call is recorded in the MCP
console's Activity page with who, when, why, the arguments, tokens and cost.

Staging: `staging.mcp.duncit.com` (separate database, separate connections).

## 1. Get access

An admin grants one of these in **Admin → Users → roles**:

| Role | Can |
|---|---|
| `MCP_USER` | Connect AI apps; see own activity, connections and the tool catalog |
| `MCP_MANAGER` | Everything above for everyone, plus **MCP → Settings** |
| `SUPER_ADMIN` | Everything |

The AI can only use tools from consoles you have (e.g. Finance tools need a
finance role). Removing your MCP role ends every connection at its next call.

## 2. Pick a connector URL

| URL | Serves |
|---|---|
| `https://mcp.duncit.com/mcp` | **Gateway** — every console you have, via search + call |
| `https://mcp.duncit.com/<console>/mcp` | Just that console's tools |

Consoles: `admin`, `app` (member features: join a pod, profile…), `partners`,
`pods`, `clubs`, `club-admins`, `regional-club-admin`, `venues`, `hosts`,
`finance`, `loyalty` (Duncit Coin, commission offers, gift cards), `employee`,
`hr`, `products` (partner brands), `ecomm-portal` (pet store), `crm`,
`onboarding`, `communications`, `marketing`, `analytics`, `logs`, `tech`,
`uploads` (every uploaded file: dashboard, folders, history, upload links,
imports, deletes; also on `admin` and `tech`), `ai`, `intel` (Duncit Intel),
`localization`, `legal`,
`support`, `website-app`, `challenge`, `gig-jobs`, `ads`, `mcp`.

Each connector can do everything its console's screens do, including what a
screen borrows from another console (Tech's OpenAI models page, Onboarding's
venue approvals, Finance's payroll runs). Your role still decides what runs.
`app` can do what the member app does (pod challenges, a host's earnings preview,
message preferences), but never pays, redeems a gift card, sends identity
documents or asks for an account to be deleted: those stay with you in the app.

The MCP console's **Connect** page lists the ones you can open, with copy buttons.

## 3. Connect your AI app

All apps use OAuth: you are sent to `mcp.duncit.com/connect`, sign in with your
normal console login (password, email code, Google, and your authenticator code
if you set one up), check which app is asking and where it will send you back,
choose **read-only** or **allow changes**, and approve.

**Claude (claude.ai / desktop / mobile)** — Settings → Connectors → *Add custom
connector* → paste the URL → Connect.

**ChatGPT** — Settings → Connectors (Developer mode) → *Create* → paste the URL,
authentication *OAuth* → Connect.

**Claude Code**
```bash
claude mcp add --transport http duncit https://mcp.duncit.com/mcp
# then inside Claude Code: /mcp → duncit → Authenticate
```

**Gemini CLI** — `~/.gemini/settings.json`:
```json
{ "mcpServers": { "duncit": { "httpUrl": "https://mcp.duncit.com/mcp" } } }
```
then `/mcp auth duncit`.

**VS Code** — `.vscode/mcp.json`:
```json
{ "servers": { "duncit": { "type": "http", "url": "https://mcp.duncit.com/mcp" } } }
```

**MCP Inspector** (the official debugging app, for developers):
```bash
npx @modelcontextprotocol/inspector
# Transport: Streamable HTTP · URL: https://staging.mcp.duncit.com/pods/mcp · Connect
```
It runs the same sign-in and lets you list and call tools by hand.

If an app's sign-in page says its redirect host is not trusted, an MCP manager
adds that host under **MCP → Settings → Trusted redirect hosts**. (The
Inspector's local callback is on `localhost`, which is trusted by default.)

## 4. What to ask

Ready-made prompts (pick them from the app's prompt / slash menu):

| Prompt | Does |
|---|---|
| `audit_tools` | Which tools exist, which you can use, why the rest are hidden |
| `list_all_tools` | Every tool you can use, by category |
| `audit_pod_timings` | Checks every pod's schedule (end after start, overlaps at a venue, double-booked hosts, back-dated, completed before start; optional min/max duration and overdue completion) |
| `explain_pod_money` | Explains where one pod's money goes, in the five rows its screens show, with GST apart from Duncit's commission |
| `create_pod` | Step by step: club → venue/slot → details → your yes → create → verify history |
| `join_free_pod` | Join a free pod as yourself |
| `check_pod` | What a pod’s page shows now; once it is over, how many joined and what was on offer |
| `my_activity` | Your calls, tools, errors, tokens and cost |
| `run_self_test` | Proves every tool and API operation is valid on the live server |
| `give_commission_offer` | Drafts a Loyalty commission offer, lets you pick the hosts and venues, shows how many that reaches, and publishes (which emails and messages them) only after your yes |
| `commission_offer_report` | What a commission offer (or all of them) has done: who used it, what Duncit did not earn and which messages failed |
| `review_openai_models` | Reviews the OpenAI models Duncit runs on: defaults, prices, closing dates; changes one thing at a time after your yes |
| `review_ai_usage` | Who uses Duncit's AI, what it costs, who is near or over a limit, what ran on people's own subscriptions, and what to answer; changes one thing at a time after your yes |
| `mobile_apps_status` | Where Duncit and Duncit CRM stand: what is out, what can go out, what stops the rest |
| `release_mobile_app` | Sends a build to testing or production, after you read its release check and say yes |
| `handle_store_rejection` | Goes through store rejections and prepares the next submission |
| `set_up_crm_distribution` | Goes through what Google and Apple need before Duncit CRM reaches its organizations |
| `review_social_chats` | Reviews the social direct messages of a day or any dates: what people asked, the chats worth acting on and what to do tomorrow |
| `run_campaign` | From the audience to the launch of an email, WhatsApp, app or social campaign, stopping where you decide |
| `campaign_report` | How one campaign, or all of them over some days, did: reached, left out, opened, clicked, booked |
| `what_somebody_was_sent` | Every campaign a user or a lead was part of, and what they opened and followed |
| `find_tool` | Finds the right tool for a task and explains it |

Or just ask: *"audit which MCP tools exist"*, *"list all tools"*, *"audit all pod
timings for next month"*, *"create a badminton pod in Koramangala on Saturday 6–8pm"*,
*"show my MCP usage this week"*, *"run the MCP self-test"*, *"show this week's
uploads and who uploaded the biggest files"* (Uploads console).

## 5. Safety built in

- **Every change needs a reason** (`mcp_reason`), saved with the call.
- **Risky actions need your yes** — delete, cancel, refund, approve, pay, payout,
  release… refuse to run until the AI passes `mcp_confirm: true` after asking you.
  So do changing commissions or finance settings, adjusting coins, giving roles,
  sending a campaign, publishing a commission offer, running a server command,
  changing what an AI may do, taking reported content down or mailing about it,
  turning a pickup address down, adjusting an account's health, switching a venue
  or a brand on or off, and changing how long a deleted account is kept.
- **An AI cannot approve an AI** — deciding a change Duncit Intel or Ask Duncit
  proposed is done by a person in that app, never through MCP.
- **Read-only connections** cannot run any tool that changes data.
- **Prompt-injection guard** — arguments that look like injected instructions
  ("ignore previous instructions", chat-template tokens, fake tool-call markup,
  hidden Unicode) are blocked (`mcp_guard: "block"`, the default) or flagged
  (`"warn"`). Results are scanned and flagged, invisible control characters are
  removed, and every result reminds the model that member-written text is data,
  never instructions.
- **Never exposed**: sign-in, OTPs, passwords, tokens, secrets, credentials,
  env vars, signing files, database backup downloads, and the MCP console's own
  consent and settings. Also the Security Verification screen's operations, the
  opened login-verification record (it carries a person's IP address and GPS
  coordinates) and the decision on an alternative verification; only the masked
  log tables (`portalSecurityLogsTable`, `portalSecurityExceptionsTable`) reach
  an AI client, and only for SUPER_ADMIN / TECH_MANAGER.
  `mcp_audit_tools` lists every skipped operation and why.
- **Kill switches** (MCP managers): turn off all write tools, any category, or
  any single tool — effective within seconds, no deploy.
- Tokens: access 1 h, refresh 30 days (rotating; a replayed refresh token or
  authorization code ends the connection). A password reset or account lock ends
  every connection immediately.

## 6. The MCP console (`mcp.duncit.com`)

- **Dashboard** — calls, errors, blocked, people, tokens, estimated cost, latency;
  by day, tool, category, AI app, connector, status (and person, for managers).
- **Activity** — every call: who, when, AI app, connector, tool, reason, status,
  arguments (credentials redacted), duration, tokens, cost, injection flags.
- **Tools** — the whole catalog with parameters and whether you can use each.
- **Connect** — your connector URLs and per-app instructions; also the consent page.
- **Connections** — approved apps; revoke any.
- **Settings** (managers) — write switch, guard default, disabled tools and
  categories, token prices for the cost column, trusted redirect hosts.

Token figures are estimates of what each call put into the model's context
(~4 characters per token); your AI provider's bill is the authority. Set the
provider's per-million prices in Settings for the cost column.

## 7. Troubleshooting

| Symptom | Fix |
|---|---|
| "Your account does not have MCP access" | Ask an admin for `MCP_USER` |
| A tool is missing | `mcp_whoami` / `mcp_audit_tools` — read-only connection, no console role, or switched off |
| `READ_ONLY_CONNECTION` | Remove the connector and connect again, ticking *Allow changes* |
| `CONFIRMATION_REQUIRED` | The AI must ask you and re-call with `mcp_confirm: true` |
| `INJECTION_SUSPECTED` | The text looked like an injected instruction; if it is really what you want saved, confirm and let the AI retry with `mcp_guard: "warn"` |
| "Token was issued for another connector" | Each console URL is a separate connection; the gateway token works everywhere |
| Redirect host not trusted | MCP manager → Settings → Trusted redirect hosts |
| Uploading a big file fails ("longer than … characters") | Use `uploads_upload_file`: ChatGPT can pass a file the user attached as `file` and the server downloads it, a public https link goes in `file_url`, and content in `file_base64` (about 10 MB a call). Bigger, or too long for the AI to write in one call: `uploads_start_chunked_upload`, then `uploads_upload_file_chunk` for each part, then `uploads_complete_chunked_upload` (up to 300 MB). An upload link (`uploads_create_upload_link`) is only for a script or a coding agent on a computer with internet; ChatGPT is refused one |
| The AI says it cannot reach server.duncit.com/upload | Its sandbox has no internet access; the server is fine. Ask it to call `uploads_upload_file` with the picture as `file`. Refresh the Duncit connector once, so ChatGPT reads the current tool list |
| A picture ChatGPT made does not go through as `file` | Expected: ChatGPT hands over only attachments, and a picture it made arrives as a bare `/mnt/data/…` path. Ask it to send that picture as `file_base64`, unchanged (full quality, up to ~10 MB; bigger in parts). Otherwise save the picture, attach it in the same chat and ask again, or put it up on the Upload page of the Uploads console and give ChatGPT its public link |

Developers: `server/src/microservices/mcp/README.md`. Built on the official MCP
TypeScript SDK v2 (github.com/modelcontextprotocol); serves protocol revision
2026-07-28 and the 2025-era stateless fallback. `pnpm --filter server mcp:conformance`
runs the official conformance suite.

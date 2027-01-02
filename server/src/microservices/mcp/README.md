# Duncit MCP service (`mcp.duncit.com`)

Lets Claude, ChatGPT, Gemini (and Claude Code, Gemini CLI, VS Code…) work in
Duncit **as the signed-in person**, through the Model Context Protocol.

- **One connector per console** — `https://mcp.duncit.com/<portal>/mcp` serves
  only that console's tools (`/pods/mcp`, `/finance/mcp`, `/app/mcp`, …).
- **One gateway** — `https://mcp.duncit.com/mcp` reaches every console the person
  has, through `mcp_search_tools` → `mcp_describe_tool` → `mcp_call_tool`.
- **~2,000 tools** — one per GraphQL Query/Mutation field, plus hand-written
  ones. Every tool runs the same resolver the console runs, so permissions,
  pod history, audit rows and notifications are identical to doing it by hand.

Built on the official MCP TypeScript SDK v2 (github.com/modelcontextprotocol):

| Package | Used for |
|---|---|
| `@modelcontextprotocol/server` | `Server`, `createMcpHandler` — serves the **2026-07-28** protocol revision and falls back to stateless serving for 2025-era clients (today's Claude, ChatGPT, Gemini), from one server factory |
| `@modelcontextprotocol/node` | `toNodeHandler` — mounts the handler on Express |
| `@modelcontextprotocol/express` | `requireBearerAuth`, `getOAuthProtectedResourceMetadataUrl`, `hostHeaderValidation` |
| `@modelcontextprotocol/server-legacy/auth` | `mcpAuthRouter` + `OAuthServerProvider` — the SDK's authorization-server helpers (a frozen, supported copy in v2; the SDK suggests moving to a dedicated OAuth library eventually) |

Two error families matter: the OAuth router throws the legacy package's error
classes (`InvalidGrantError` …), while v2's bearer middleware only accepts v2's
`OAuthError(OAuthErrorCode.InvalidToken)` — anything else answers 500. Hence
`tokenVerifier` beside the provider in `auth/oauth.provider.ts`.

## How a call flows

```
AI client ──POST /pods/mcp (Bearer dmcp_at_…)──▶ http/mcp.router.ts
   │  hostHeaderValidation (only the MCP host)
   │  requireBearerAuth → auth/connections.service.verify (hash lookup,
   │  expiry, revoked, account lock / session seal, MCP role — roles read fresh)
   │  token fits this connector? person can open it? → session on authInfo.extra
   ▼
createMcpHandler → server/mcp.server.ts   (one SDK Server per request, either era)
   │  tools/list  → catalog/visibility.listTools
   │  tools/call  → execute/pipeline.runToolCall
   ▼
execute/pipeline.ts
   resolve tool → refusal check (settings kill switches, write scope, console access)
   → execute/validate (shape, size, unknown params, mcp_reason, mcp_confirm, required)
   → execute/schema-check (every value against the tool's schema, all the way
     down: blank required text, types, enums, lengths, ranges, unknown nested
     fields, and on writes the formats named fields carry — VALIDATION_FAILED)
   → guard/injection scan of arguments (block | warn)
   → GraphQL tool: utils/execute-as-user → apollo.executeOperation as the person,
     labelled `API / mcp-tools` for the rate limiter (resolver RBAC, GraphQL
     monitor; requestIdentity carries the person so change logs name them)
     Curated tool: its own run()
   → strip invisible characters + flag injection signatures in the result
   → usage/usage.recorder (one McpToolCall row + a SigNoz log line)
```

## Folders

| Folder | What |
|---|---|
| `catalog/` | `categories.ts` (every typeDefs module → category; typed against the module list, so a new module must be filed or the server does not compile), `endpoints.ts` (connectors), `build.ts` (field → tool), `denylist.ts`, `sensitivity.ts`, `risk.ts`, `json-schema.ts`, `meta-params.ts`, `limits.ts` (the few arguments allowed past the input limits — see Validation), `visibility.ts`, `console.service.ts`, `self-service.ts` (a member's own reads filed under a console — wallet, payments, coins, account health — are also offered under `account`, so the member app reaches them; the tool keeps its name and category; and `CONSOLE_SHARED_FIELDS`: operations a console's own screens send from another console's module — the Marketing console's app popups, notifications, status page, live ads and ad approvals, store occasions and lookups; the Loyalty console's coupons; the Uploads console's Upload Settings, Media Organizer and upload operations — are also listed on that console's connector, so an agent there can do everything the console does. `portal-parity.unit.test.ts` reads every operation the console source sends and fails on one its connector cannot reach), `connector-shared.ts` (`CONNECTOR_SHARED_FIELDS`: the same for every other console, keyed by connector so a category the member and partner apps also serve is never widened; a tool lent this way carries `alsoOn`; the member app is lent what mWeb and the native app send, less `APP_PERSON_ONLY` — paying, gift card codes, identity documents, leaving Duncit, the assistant's own chat and the app's plumbing), `field-docs.ts` + `docs/*.docs.ts` (what a tool and each argument mean, and the limits the form enforces, where GraphQL cannot say it; merged over the derived schema, so a value the form refuses is refused before anything runs), `input-docs.ts` (the inputs many tools share, described once) |
| `tools/` | Curated tools (`meta/*`, `pods/*`), `define.ts` (zod → tool), `tool.types.ts` |
| `execute/` | `validate.ts`, `pipeline.ts`, `result.ts` |
| `guard/` | Prompt-injection rules (`patterns.ts`) and scanner (`injection.ts`) |
| `auth/` | OAuth 2.1 server: `oauth.provider.ts` (plugs into the SDK), `consent.service.ts`, `connections.service.ts`, `studio-access.ts` (who may connect a partner studio), `tokens.ts`, `oauth.models.ts` |
| `usage/` | Activity rows, redaction, dashboard aggregations |
| `settings/` | The MCP Settings document (kill switches, guard default, prices, trusted hosts) |
| `server/` | SDK server factory, instructions, MCP prompts |
| `http/` | The Express router mounted at the app root |
| `graphql/` | The MCP console's API |

## Authentication

OAuth 2.1 with PKCE and dynamic client registration — what Claude, ChatGPT and
Gemini expect from a remote MCP server. Discovery: `/.well-known/oauth-protected-resource[/<k>/mcp]`
→ `/.well-known/oauth-authorization-server` → `/register` → `/authorize` → consent →
`/token`.

- `/authorize` sends the person to **mcp.duncit.com/connect?request=…**. They sign in
  with the normal console login (email/username + password, OTP, Google, and the
  authenticator code if enabled), see the app's name and where it will send them
  back (flagged if that host is not trusted), and choose **read-only** or
  **read & write**.
- Clients are always public (no client secret is stored); codes are single-use
  (a replayed code ends the connection it made); refresh tokens rotate (a replayed
  refresh token ends the connection). Only SHA-256 hashes of codes/tokens are stored.
- Access token: 1 hour. Refresh: 30 days sliding. A password reset, account lock or
  removal of the MCP role ends every connection at the next call.
- Roles: `MCP_USER` (connect apps, see own activity), `MCP_MANAGER` (everyone's
  activity, connections, Settings). `SUPER_ADMIN` passes. A partner without either
  may connect their own studio connector only (below).
- A connector token works only on its own connector; a gateway token works everywhere.

## Partner studio connectors (self-serve, no MCP role)

Four connectors on the `partners` portal serve one studio each, so a partner can
connect an AI app to what they run without asking anyone for an MCP role
(`catalog/endpoints.ts` `STUDIO_ENDPOINTS`, `auth/studio-access.ts`):

| Connector | URL | Who | Categories |
|---|---|---|---|
| Venue Studio | `/venue-studio/mcp` | `VENUE_OWNER` | `venues`, `pods` |
| Host Studio | `/host-studio/mcp` | `HOST` | `hosts`, `pods` |
| Club Admin Studio | `/club-studio/mcp` | `CLUB_ADMIN` | `clubs`, `pods` |
| Brand Studio | `/brand-studio/mcp` | `ECOMM_MANAGER` | `partner-brand` |

- **Deny by default.** Without an MCP role a person may approve consent, exchange
  the code and keep using the connection only when the resource is a studio whose
  role they hold — one helper (`mayConnectTo` / `mayUseMcpFor`) for the consent
  page, the code exchange, refresh and every call. A studio token opens only its
  own connector (`tokenFits`); a partner can never get a gateway token. An MCP role
  still connects anything, as before; `SUPER_ADMIN` opens every studio.
- **Venue Studio is a paid feature.** It opens only while the `venue_smart_mcp`
  flag is on (seeded OFF, under Venue Studio) and the person owns a venue whose
  running plan includes it (AI Smart Plus; `anyVenuePlanIncludes`, one query for
  all their venues). The router checks it on every call, the consent page and the
  exchange check it too; a refused call answers 403 `insufficient_scope` saying why.
- **Consent page.** `/authorize` sends a studio request to
  **mcp.duncit.com/studio-connect?request=…** (`STUDIO_CONSENT_PATH`): a partner
  sign-in of its own (portal key `partners`, its own token key) that shows only the
  consent panel. The rest of the console stays behind its MCP roles.
- The studio tools are the studio categories' own; the five meta tools every
  connection starts with (`mcp_whoami`, `mcp_list_tools`, `mcp_search_tools`,
  `mcp_describe_tool`, `mcp_my_usage`) are open to any connection
  (`visibility.ts` `EVERY_CONNECTION`). Their instructions carry `STUDIO_RULE`.
- **`myPartnerMcpConnectors`** (sign-in only) lists the four studios with their
  URLs, the partner role, categories, the tools this person would see, and
  `accessible` / `locked_reason` (`NO_ROLE`, `FLAG`, `PLAN`) — what the Partners
  app's AI connection page reads. It and the tutorials it plays are lent to the
  `partners` connector.

## Every tool takes

| Param | |
|---|---|
| `mcp_reason` | Why the call is made (3–500 chars). **Required** for anything that writes. Saved in the activity log. |
| `mcp_guard` | `block` (default from Settings) refuses arguments that look like injected instructions; `warn` lets them through and flags them. |
| `mcp_confirm` | Only on destructive / consequential tools (delete, cancel, refund, approve, pay…, and the ones named in `CONFIRM_FIELDS`: coins, commissions, roles, campaigns, server commands, what an AI may do, content take-downs, account health, venue, host and brand switches, a denied approval, pod challenge moves, results and notices, a payment deduction claim, switching every mail or WhatsApp preference at once, and the social Publishing Guard's limits and emergency stop): must be `true`, after the person agreed. Member checkout (Razorpay orders, payment verification, dummy checkout, payment failure reports) is no tool on any connector, staff ones included: `denylist.ts` refuses every operation `APP_PERSON_ONLY` files under `PAYMENT_SHEET_REASON`. The pet store's and table ordering's payment signature checks (`storeVerifyPayment`, `verifyVenueFoodOrderPayment`) are refused the same way; E-commerce staff may still place an order for a shopper (`storePlaceOrder`, `storeCreateSubscription`) and a table order may be placed (`placeVenueFoodOrder`), each only with `mcp_confirm`. |

## Validation — a tool is held to its form's rules

A call that is missing information or carries a malformed value is refused
**before anything runs**, with every problem listed and the fields the AI must
ask the user for. Nothing is ever saved half-filled.

| Where | What it checks | Code |
|---|---|---|
| `execute/validate.ts` | arguments are an object, size/depth, unknown parameters, meta parameters, missing top-level arguments | `INVALID_ARGUMENTS`, `CONFIRMATION_REQUIRED` |
| `execute/schema-check.ts` | the whole GraphQL input tree: required fields present and (on writes) not blank unless the schema says `minLength: 0` (an empty value clears it), types, enums, lengths, ranges, unknown nested fields; on writes, formats by field name from `utils/field-formats.ts` (email, phone, IFSC, UPI ID, GSTIN, PIN code, website — the server twins of `@duncit/regex`) | `VALIDATION_FAILED` |
| the resolver | the module's business rules (`validate()` → `BAD_USER_INPUT` with `extensions.errors`) — the same rules a console or app request meets | `BAD_USER_INPUT` |

`BAD_USER_INPUT` from a resolver is passed on as an `INVALID` call listing
each rule, with the same "ask the user, never guess" instruction. Field-name
formats are matched whole (`email_enabled` is not an email). Ask Duncit runs
every tool through this same pipeline, so it gets identical checks.

### Input limits

Every call: at most **256 KB** of arguments, **20,000 characters** per string
(nested ones included) and 10 levels of nesting. The exceptions live in
`catalog/limits.ts`, each set on the tool itself (`tool.limits`):

| Tool | Exception |
|---|---|
| `platform_upload_image_to_imagekit` | `fileBase64` up to **14,000,000 characters** (a file of about 10 MB) in a call of up to 15 MB. Only the base64 alphabet, `=` padding at the end, optionally after `data:<mime>;base64,` — anything else is refused. The injection guard skips it (it is decoded into a file, never kept as text); every other argument of the same call keeps the usual limits and the guard. The schema the model sees carries the real `maxLength`. |
| `uploads_upload_file` | `file_base64`, the same way. |
| `uploads_upload_file_chunk` | `chunk_base64`, the same way: one part of a chunked upload. |
| `mcp_call_tool` (gateway) | Its `arguments` are measured by the tool it calls, which runs the whole pipeline again under its own limits; the call itself is held to 16 MB. So the gateway carries a 10 MB file to the upload tool and still refuses 20,001 characters or 257 KB to every other tool. |

The HTTP body may be 17 MB (`MAX_REQUEST_BYTES`; nginx on the MCP host allows
25 MB). The bearer token is checked before the body is parsed, so nobody
without a token gets a body of that size read. A file bigger than about 10 MB,
or one the AI cannot write out in one call, is sent in parts
(`uploads_start_chunked_upload`); an upload link
(`uploads_create_upload_link`) is only for a program or a person on a computer
that reaches the internet, and ChatGPT is refused one.

## Rate limits

Every operation a tool runs carries the rate-limit label `API / mcp-tools`
(set by the server, never read from a header). Two rules are seeded and edited
in **Tech → Rate Limiting** like any other:

- **MCP tool writes per person** — 30 mutations a minute, per user, enforcing.
- **MCP tool reads per person** — 240 queries a minute, per user, monitor.

A refused call answers `RATE_LIMITED` with how long to wait and an instruction
not to retry in a loop.

## Duncit Lite connector (`/lite/mcp`)

Duncit Lite (lite.duncit.com) is a separate product with its own API, database
and accounts, so its tools are not built from this API's schema:

- `lite/lite.catalog.ts` reads Lite's SDL from `GET <LITE_URL>/mcp/schema` at
  boot and every 10 minutes, and rebuilds the catalog only when it changed — a
  new Lite feature becomes a tool without a deploy here.
- `lite/lite.tools.ts` turns each Lite Query/Mutation field into a tool named
  `lite_<field>` (same denylist, risk, confirm and JSON-schema rules as every
  other tool), listed on the `lite` connector and reachable from the gateway.
  Sign-in, contact proofs, Lite credentials, uploads and page views stay out.
- `lite/lite.client.ts` runs a call against `<LITE_URL>/graphql` with a signed
  one-minute assertion (`lite/lite.assertion.ts`, HS256 over
  `LITE_MCP_SECRET`): the person's verified email, their Duncit id, and the
  connection's read / read-write scope. Lite acts as the Lite account for that
  email — the same proof "Sign in with Duncit" gives — and refuses mutations on
  a read-only assertion itself, independently of the check here.
- The connector is open to every MCP user (like the member app); Lite's own
  resolvers decide what their Lite account may do (admin tools need a Lite admin).
- Off until `LITE_MCP_SECRET` is set on both the API and Lite (deploy.yml reads
  the `LITE_MCP_SECRET` / `STAGING_LITE_MCP_SECRET` repo secrets). The API reaches
  Lite on the stack's network: `LITE_URL=http://lite:2040`.

## Website Campaigns and Occasions

The tools of both systems come from their SDL (`crm/marketing/websiteExperience`): 53 of them, all named
`marketing_*website*`. `catalog/docs/website-experience.docs.ts` describes every argument, and takes the meaning of
each component value from the component registry itself, so a tool and the console form cannot say different things.
`server/website-experience-rules.ts` holds the rule and the prompts. The two calls a website makes for a visitor
(`recordWebsiteExperienceEvents`, `submitWebsiteCampaignLead`) are on the denylist.

## Curated tools

`mcp_whoami`, `mcp_list_tools`, `mcp_search_tools`, `mcp_describe_tool`,
`mcp_audit_tools`, `mcp_call_tool` (gateway), `mcp_my_usage`, `mcp_self_test`,
`pods_audit_timings`, `pods_page_state`.

### A pod's page (`tools/pods/pod-page.*.ts`)

`pods_page_state` is what one pod's details page shows right now, the same on mWeb and in the app. It takes
`pod_doc_id`, or `club_slug` with `pod_slug` (the two parts of the page link), runs `pod` / `podBySlugs`,
`podRentals`, `publicRentalSettings`, `publicFeatureFlags` and `chatPreview` (its counts, never a message) as the
person, and never writes. Listed on the gateway and on every connector that serves the `pods` category, so a
member can read Pod Rent, whose own tools are filed under `venues`.

| It answers | Live pod (UPCOMING, ONGOING) | Over (PREVIOUS, `is_expired`) |
|---|---|---|
| `stats` | `people_in`, `spots_left` (null: no limit) | `joined`, `capacity` and `text` ("Joined — 1 of 15"); never "attended" |
| `shop`, `rent` | price, stock, deposit, `open` | headed "What was on offer": name and price only |
| `rent.note` | the cut-off; 0 hours reads "Renting closes when the pod starts" | the same |
| `chat` | `OPEN` or `BOOK_POD` | `OPEN` for a member, else `POD_ENDED` ("Chat closed when the pod ended") |

Over means past its end (`podLiveEnd`), not merely started. A part that cannot be read is null and named in
`unavailable`. The words are the apps' own copy, held equal by `pod-page.state.unit.test.ts`. Every connector that
lists the tool carries `POD_PAGE_RULE`; the `check_pod` and `join_free_pod` prompts use it.

### Pod money (`tools/pods/pod-money.tools.ts`)

Where a pod's money goes, in the five rows every Duncit screen shows: host, venue, club admin, Duncit
Commission & Fees, Govt Charges (GST). One tool per screen, all read-only. Each runs that screen's own
query as the person, so permissions, rates and figures are the console's. `pod-money.split.ts` groups
the waterfall and is the server twin of `buildEarningsSplit` (`packages/utils/src/earnings-split.ts`);
`pod-money.split.unit.test.ts` holds the two to the same rows, figures and words.

| Tool | Runs | Notes |
|---|---|---|
| `pods_money_split` | `podFinanceBreakdown` | Gateway, `finance`, `pods`, `admin`, `regional-club-admin`, `app`, `partners`. One pod: live rates, frozen figures after settlement. The pod's host, its venue owner, or pod and finance staff. |
| `pods_potential_money_split` | `potentialPodEarnings` | Gateway, `app`, `partners`. The last step of Create a Pod, at the signed-in host's rates; with `min_spots`, at the fewest guests too. |
| `pods_settlement_money_split` | `podSettlementPreview` | Gateway, `pods`, `admin`, `regional-club-admin`, `app`, `partners`. The Complete Pod preview for a venue bill. The guest roster is never selected. |
| `pods_risk_money_split` | `podCancellationRisk` | Gateway, `pods`, `admin`, `regional-club-admin`. Today's collections, the shortfall and when the pod would be cancelled. |

GST is the government's and never sits in Duncit's row; a raw waterfall's `duncit_revenue` also holds the
club admin cut, so it is not the Duncit row. A free pod, or one nothing has been collected on, answers
`money_split: null` with `no_split_reason`. The connectors that list `pods_money_split` carry the same
rule (`POD_MONEY_RULE`), and the `explain_pod_money` prompt walks through it.

### CRM lead quality & research (`tools/crm/`, PRD 31)

Listed on the gateway and the `crm` connector; every one runs the CRM's own GraphQL
operation as the person (CRM staff only — SUPER_ADMIN / CRM_MANAGER), so validation,
duplicate guards, history and audit are identical to the console.

| Tool | Runs | Notes |
|---|---|---|
| `search_crm_leads` | `searchCrmLeads` | All five lead types by name, city, score range, classification, qualification, verification; sorted by score server-side. |
| `discover_external_leads` | `startCrmLeadDiscovery` | Background job (kind `LEAD_DISCOVERY`): AI-planned searches → Google Maps / Instagram through Serper + Instagram Business Discovery → de-duplicated, AI-quoted evidence (kept only when the quote is in the source word for word), scored → review queue. Never straight into the CRM. |
| `get_lead_search_job_status` | `crmLeadDiscoveryJob` | Progress, stats, blocked searches, candidates with missing evidence and sources. |
| `cancel_lead_search_job` / `retry_lead_search_job` | `cancelCrmLeadDiscovery` / `retryCrmLeadDiscovery` | Cancel needs `mcp_confirm`; only the starter can cancel. |
| `save_lead_candidates` | `saveCrmLeadCandidates` | Leads the AI researched itself; refused without a public source link; duplicates queued as DUPLICATE. |
| `verify_lead_evidence` | `recordCrmLeadEvidence` / `verifyCrmLeadCandidateEvidence` | VERIFIED needs evidence + source link (from MCP); FAILED needs a reason; there is no way to set a score directly. |
| `calculate_lead_quality_score` | `recalculateCrmLeadQuality` | `run_external_checks` = reverify (Instagram, Google Maps, website); `deep` = Deep Verification (Instagram read afresh with more posts, findings stored). An API problem keeps the evidence the lead already had. |
| `check_lead_duplicates` | `checkCrmLeadDuplicates` | Phone, email, website and Instagram against every CRM lead and the queue. |
| `get_lead_quality_details` | `crmLeadQuality` / `crmLeadCandidate` | Score, gates, criterion-wise table, item keys, evidence with sources and provenance (provider, method, confidence, freshness, conflicts), completeness and diagnostics. |
| `add_qualified_leads` | `approveCrmLeadCandidates` | Needs `mcp_confirm`. Only QUALIFIED, non-duplicate candidates unless `allow_unqualified`. |
| `recalculate_lead_scores` | `recalculateCrmLeadQualityScores` | Background job (kind `LEAD_QUALITY_RECALC`); `run_external_checks` = bulk reverification, `deep` = bulk Deep Verification. |
| `get_lead_quality_settings` | `crmLeadQualitySettings` | The published scoring model (criteria, sub-criteria keys, gates, bands). |

The derived tools for the same API (`crm_save_crm_lead_quality_draft`, `crm_publish_crm_lead_quality_config`
— confirm required, it rescores every lead of the type — `crm_delete_crm_lead_quality_draft`, …) stay
available for settings work; they meet the same 100% rule as the console.

### Lead Quality V2 — Social Intelligence and diagnostics (`tools/crm/lead-intel.tools.ts`)

All three are read-only and run the console's own queries as the person. Writes stay with `calculate_lead_quality_score`,
`recalculate_lead_scores` and `verify_lead_evidence`. An API diagnostic (rate limit, expired token, missing permission,
Meta outage) is never reported as poor lead quality, and Meta 110/2207013 (personal account or wrong username) never
makes a profile "fake".

| Tool | Runs | Notes |
|---|---|---|
| `get_social_profile_intelligence` | `marketingSocialProfileIntelligence` | Gateway, `crm`, `marketing`. Profile, recent media (paged, `post_filter` ALL / EVENTS / OWN_EVENTS / PROMOTIONS) with captions, hashtags, booking links, prices, permalinks and counts (null = not sent, never 0), engagement, event evidence and findings. Covers recent media, engagement analysis and event evidence. `refresh` spends a Business Discovery request. |
| `get_lead_verification_diagnostics` | `crmLeadQuality` | Gateway, `crm`. Diagnostics, completeness, and the evidence gaps: open items with the findings that could support them, out-of-date evidence, decisions a check disagrees with. |
| `preview_lead_quality_recalculation` | `previewCrmLeadQuality` / `previewCrmLeadQualityBulk` | Gateway, `crm`. Nothing is saved. One lead (optionally with external or deep checks) or many leads from stored evidence and stored Instagram reads only; `use_draft` scores with the draft model. |

The Social Intelligence settings and health (`marketingSocialIntelSettings`, `saveMarketingSocialIntelSettings`,
`marketingSocialIntelHealth`) are derived tools on the `marketing` connector.

### Move leads (`tools/crm/lead-move.tools.ts`)

CRM › Tools › Move leads (portal and app) as two tools, listed on the gateway and the `crm` connector.
Allowed for SUPER_ADMIN and CRM_MANAGER (checked by the resolver).

| Tool | Runs | Notes |
|---|---|---|
| `crm_wa_*` (generated) | `waContacts`, `waAddContactsToLeads`, `waUserLeads`, `waBulkUpdateLeads`, `waPreviewBroadcast`, `waCreateBroadcast`, `waSafety`, `waGatewayLogs`, … | CRM › WhatsApp. `waSendMessage`, `waCreateBroadcast`, `waSetBroadcastStatus`, `waSaveSafety`, `waAddContactsToLeads`, `waBulkUpdateLeads`, `waStartAiTagging` and `waCancelLinking` need `mcp_confirm`; `waMessageMedia`, `waSaveConfig`, `waGenerateApiKey` and `waLogout` are not tools. Several accounts can be linked: `waAccounts` lists them, `account` (a number) limits the lists to one, `account_id` picks the one that sends or is read, and `waAddAccount` (with `engine`: whatsapp-web.js or baileys, from `waEngines`) / `waPairingCode` start linking one more. The server holds the limits, the opt-outs and the do-not-campaign flag whoever calls. |
| `list_crm_leads_to_move` | `crmLeadsToMove` | Read-only. The leads of one type to pick from: `from`, `search` (name, city, phone, email), `sort` (NEWEST / OLDEST / NAME / SCORE_DESC / SCORE_ASC), `page`, `page_size` (up to 100). No contact details; each lead has its CRM page as `open_url`. |
| `move_crm_leads` | `moveCrmLeads` | Needs `mcp_confirm`. `from` → `to` lead type, 1–100 `lead_ids`, optional `reason` (300 characters); refused by field in the form's own words, with the API's own limits (`MOVE_LIMITS`). Each lead keeps its id and moves in its own transaction with its logs, reminders, audience lists, campaign messages, media and Ask AI threads; fields the new type lacks go into its notes (`carried_fields`); a venue lead needs a city. Per-lead MOVED / SKIPPED / FAILED with the reason, and `open_url` for every lead that did not fail. |

The derived `crm_crm_leads_to_move` and `crm_move_crm_leads` (which needs `mcp_confirm` too) stay on the
`crm` connector. `search_crm_leads` finds leads across types.

### Strategic Nearby Mapping (`tools/onboarding/strategic-nearby.tools.ts`, `onboarding` category)

Onboarding › Strategic Onboarding and every CRM lead's Nearby tab as tools: who Duncit already has around a
host, venue, creator or community. The CRM, the onboarded partners and Google Maps only; it works with no AI
provider configured and never adds a lead. Each tool takes `anchor_id`, or `lead_type` with `lead_id`. Roles,
the city rule, checks and the audit log are the console's own: reading is for SUPER_ADMIN, ONBOARDING_MANAGER,
CRM_MANAGER and CITY_ADMIN (their own city); *staff* is the first three.

| Tool | Runs | Notes |
|---|---|---|
| `strategic_resolve_mapping_centre` | `strategicNearbyCentres`, `resolveStrategicNearbyCentre` | Staff, writes, asks Google and reads Instagram posts. Every address to pick from, and where the chosen one is; `resolved: false` is "Location verification required". |
| `strategic_find_nearby_records` | `findStrategicNearby` | Staff, writes, asks Google. Any radius from 0.5 to 50 km. Repeating it updates the same list. |
| `strategic_get_mapping_results` | `strategicNearbyMap`, `strategicNearbyMatchesTable` | The list and its rows, with the portal's filters, live CRM status and who is on each lead. |
| `strategic_calculate_distance` | `measureStrategicNearby` | Staff, writes, asks Google Routes. Driving and walking beside the straight line, for up to 25 rows; kept for 30 days. |
| `strategic_calculate_rule_compatibility` | `strategicNearbyScore` | Seven fixed rules with their points and reasons. Nothing is saved. |
| `strategic_save_shortlist` | `saveStrategicNearbyShortlist` | Staff, writes. Up to 200 chosen rows. |
| `strategic_refresh_mapping` | `refreshStrategicNearby` | Staff, writes, asks Google. The same list from the CRM as it is now. |
| `strategic_export_mapping` | `strategicNearbyExport` | Staff. PDF (with the map) or Excel as a private link for 10 minutes; written to the audit log. |

The other operations are derived tools (`onboarding_strategic_nearby_*` and the mutations);
`updateStrategicNearbySettings`, which sets how often every list is made again, needs `mcp_confirm`, and
`readStrategicNearbyPdf` takes a PDF of up to 5 MB.

### External Lead Discovery (`tools/onboarding/`, `onboarding` category)

Onboarding › External Lead Discovery as tools, on the gateway and the `onboarding` connector: optional AI
research for new businesses, apart from the nearby mapping. They call the same GraphQL operations as the Onboarding portal, the CRM portal and app, and User Management, so the
roles, the city rule, the checks and the audit log are the same. Reading is for SUPER_ADMIN,
ONBOARDING_MANAGER, CRM_MANAGER and CITY_ADMIN (their own city, no contacts); everything marked *staff*
is for the first three. With `strategic_onboarding` switched off every one of them is refused, and so is the
nearby mapping; with `external_lead_discovery` switched off only starting a research is.
Research runs on the server, so no browser has to stay open.

| Tool | Runs | Notes |
|---|---|---|
| `strategic_list_anchors` | `strategicAnchorsTable` | Onboarded hosts, venues or communities to research around. |
| `strategic_resolve_location` | `resolveStrategicLocation` | Staff, writes, asks Google. Finds where a record is, in a fixed order of sources; `resolved: false` means nothing was found. |
| `strategic_start_research` | `startStrategicResearch` | Staff, writes, searches Google and Instagram. Answers at once with a research per anchor. |
| `strategic_get_research_status` | `strategicResearchJob` | Progress, counts, what the sources refused, AI tokens and cost. |
| `strategic_get_research_results` | `strategicResultsTable` | What one research found, with the portal's filters and paging. |
| `strategic_get_nearby_partners` | `strategicResultsTable` | Only partners already onboarded with Duncit, nearest first. Starts no research. |
| `strategic_get_connections` | `strategicResultsTable` | Every known connection, from all researches: partners, CRM leads and pending records. |
| `strategic_get_map_network` | `strategicMapNetwork` | Coordinates and distances of the anchor and its connections. |
| `strategic_get_partner_contact` | `strategicContact` | Staff. Contacts with their sources; each read is written to the audit log. |
| `strategic_calculate_compatibility` | `calculateStrategicCompatibility` | Staff, writes. Scores a pair both ways; never the Lead Quality Score. |
| `strategic_get_score_evidence` | `strategicScoreEvidence` | Why a pair scored what it did, and what is not proven. |
| `strategic_check_duplicates` | `strategicDuplicates` | Staff. Whether a business is already a CRM lead or waiting in the research queue. Nothing is saved. |
| `strategic_sync_crm` | `syncStrategicCrm` | Staff, needs `mcp_confirm`. CREATED, LINKED, PENDING, REVIEW or FAILED, with the reason. |
| `strategic_refresh_research` | `refreshStrategicResearch` | Staff, writes, searches again; one anchor, or one result of it. |
| `strategic_schedule_research` | `scheduleStrategicResearch` | Staff, needs `mcp_confirm`: every run spends searches and AI tokens. |
| `strategic_cancel_research` | `cancelStrategicResearch` | Staff, needs `mcp_confirm`. Keeps what was found. |
| `strategic_retry_research` | `retryStrategicResearch` | Staff, writes. Carries a stopped research on from where it was. |
| `strategic_export_report` | `strategicExport` | Staff. PDF or Excel as a private link for 10 minutes; written to the audit log. |

### Uploads (`/uploads/mcp`, derived from GraphQL)

The Uploads console (uploads.duncit.com): every file uploaded anywhere — images, videos, documents,
reel exports, app builds — with its `media_files` record and history (who, when, from where). Its
module (`uploadedFileTypeDefs`) is the `uploads` category, served on the `uploads` connector (portal
`uploads`: UPLOADS_MANAGER, TECH_MANAGER; SUPER_ADMIN passes) and on `admin` and `tech`, which the
console's pages moved from. No curated tools: every one runs the console's own resolver as the person
(rate limits, RBAC — reads SUPER_ADMIN / UPLOADS_MANAGER / TECH_MANAGER, writes SUPER_ADMIN /
UPLOADS_MANAGER, the backfill SUPER_ADMIN).

| Tool | Runs | Notes |
|---|---|---|
| `uploads_uploads_dashboard` | `uploadsDashboard` | Start here: totals by store, kind, surface and source, uploads per day, top uploaders, disk and AI scan (`days` 1–365, default 30). |
| `uploads_uploads_browse` | `uploadsBrowse` | Folders and files under a `path` (default `/`), `store` IMAGEKIT / VPS, `search`, `limit` up to 500. |
| `uploads_uploaded_files_table` | `uploadedFilesTable` | Paged table; filters store, kind, status, source, surface, folder, uploaded_by, created_at. |
| `uploads_uploaded_file` | `uploadedFile` | One file: record, AI scan and every event. |
| `uploads_upload_file` | curated (`tools/uploads/upload-file.tool.ts`) | Put one file up from inside the call: `file` (ChatGPT's file parameter), `file_url` or `file_base64`; `signed_url: true` is deprecated, kept for callers that already send it and refused in ChatGPT. Listed on the gateway itself (and on Uploads, Admin, Tech and Marketing), because a client passes a file only to a tool it sees directly. `_meta` carries `openai/fileParams` and the `openai/toolInvocation/invoking` / `invoked` status lines. `file` must declare `download_url`, `file_id`, `mime_type` and `file_name` and require exactly the first two, or OpenAI does not treat it as a file. Runs `importUploadFromUrl` / `uploadFileContent` / `createUploadLink` as the person. |
| `uploads_download_file` | curated (`tools/uploads/download-file.tool.ts`) | A console download as a link instead of a whole file in the chat: one of the 18 queries that answer a file (invoices, tickets, payslips, contracts, legal documents, policies, posters, table labels and stickers, the Payment Logs PDF, the wallet statement, a payout statement, a seller commission invoice, a received WhatsApp file, the simulator logs CSV) runs as the person, so its own resolver decides whose file it is. The food-order invoice takes no device `access_key`. The file goes to the VPS private store under `mcp-download-`, with a safe extension (anything else is `.bin`), and the answer is a signed link with `download=1` that saves it for 10 minutes; the `mcp-downloads` scheduled job removes it 5 minutes later. Filed under My account and also offered under Legal, Pods, HR, Employee, Finance, Venues, Loyalty, Simulator and CRM. The 18 stay out as tools of their own (`SERVED_BY_OTHER_TOOL`); the gift card label is a mutation (it can book the label at ShipRocket), so it stays `OPTIONAL`. |
| `uploads_start_chunked_upload`, `uploads_upload_file_chunk`, `uploads_complete_chunked_upload`, `uploads_cancel_chunked_upload` | `startChunkedUpload`, … | A file in parts, up to 300 MB in 2 hours. Parts in any order; completing twice answers with the same file. |
| `uploads_upload_session` | `uploadSession` | Your own link or chunked upload: status, missing parts and, once done, the stored file. |
| `uploads_create_upload_link` | `createUploadLink` | A signed one-time link (10 min) to POST one file as multipart field `file`; for a person, a script or a coding agent with internet. ChatGPT is refused (`execute/upload-link.ts`). Any signed-in person (like `getImagekitAuth`) for AUTO + PUBLIC; choosing a store or PRIVATE needs the write roles. |
| `uploads_import_upload_from_url` | `importUploadFromUrl` | The server fetches a public https file (SSRF-safe) and stores it. |
| `uploads_delete_uploaded_file` | `deleteUploadedFile` | Destructive: needs `reason` and `mcp_confirm`. |
| `uploads_rescan_uploaded_file` | `rescanUploadedFile` | Runs the AI image scan again. |
| `uploads_backfill_uploaded_files` | `backfillUploadedFiles` | Adds a record for every ImageKit file not yet recorded (idempotent); needs `mcp_confirm`. |

Also listed there (`CONSOLE_SHARED_FIELDS`, they keep their Platform names): Upload Settings
(`platform_upload_settings`, `platform_all_upload_settings`, `platform_update_upload_settings`), the
Media Organizer (`platform_media_organizer_runs`, `platform_media_organizer_files_table`,
`platform_start_media_organizer`, `platform_apply_media_organizer_run`,
`platform_rollback_media_organizer_run`) and the upload operations (`platform_upload_image_to_imagekit`,
`platform_get_imagekit_auth`, `platform_import_remote_image_to_imagekit`,
`platform_import_remote_media_to_imagekit`, `platform_start_video_compression`,
`platform_video_compression_job`).

Putting a file up: `uploads_upload_file` first. An upload link asks the client to POST to
server.duncit.com, and a chat's own sandbox has no internet (30 Nov and 1 Dec 2026: ChatGPT was handed a
valid link, no request ever reached nginx, and the second time it asked for the link although the tool
called it the last resort). So ChatGPT is refused a link, and a file that arrives as a bare path is
answered with the way it does travel (`HAND_OVER_FILE`). OpenAI documents `file` for files a person
attached, and ChatGPT does not hand over a file it made in its sandbox: on 4 Dec 2026 it sent
`"file": "/mnt/data/duncit_carousel/01.jpg"` to the tool directly, and no ChatGPT call has ever carried
`download_url`. Its sandbox bytes do travel as `file_base64` (the 1080×1350 banners of 1 Dec 2026), so a
generated file goes that way, or in parts when it is over ~10 MB. Connected clients keep the old tool list
until the connector is refreshed. `storage` is AUTO (ImageKit up
to 20 MiB, the VPS above), VPS (always) or IMAGEKIT; `visibility` is PUBLIC or PRIVATE. Every managed
upload is checked against its real bytes (`upload/fileSignature.ts`), de-duplicated by sha-256 and
recorded before it is answered (`uploadedFile/uploadedFile.store.ts`), and answers `public_url`, the
permanent address, with `width` / `height` for a picture. A picture is stored as sent (`keepQuality`):
the Upload Settings' compression and size cap are for the apps' own pickers, so `checksum_sha256` is the
stored file's; only a format the admin does not allow is still turned into a full-size JPEG. `uploadFileContent` and `uploadedFileAccessLink` (a signed link to a private file) are
not tools of their own (`denylist.ts`). The gateway and the `uploads`, `admin` and `tech` connector
instructions carry the same guidance (`UPLOADS_RULE`).

### Commission offers (Loyalty, derived from GraphQL)

Campaigns that lower or remove Duncit's own charges on the next pods of chosen hosts and venues
(Loyalty › Commission Offers). Module `commissionOfferAdminTypeDefs` is the `loyalty` category; what a
host or venue owner reads about their own (`commissionOfferTypeDefs`) is `pods`, also under `account`.

| Tool | Runs | Notes |
|---|---|---|
| `loyalty_commission_offers_table`, `loyalty_commission_offer` | `commissionOffersTable`, `commissionOffer` | The campaigns. |
| `loyalty_create_commission_offer` | `createCommissionOffer` | Saves a draft; nobody is told. |
| `loyalty_update_commission_offer` | `updateCommissionOffer` | Needs `mcp_confirm`. Once published, the discount, charges and start are fixed. |
| `loyalty_commission_offer_candidates`, `loyalty_commission_offer_groups` | `commissionOfferCandidates`, `commissionOfferGroups` | Who can be added: by name, email, phone or city; ready-made groups; saved audience lists. |
| `loyalty_commission_offer_add_preview` | `commissionOfferAddPreview` | Who an add would reach, without adding: matched, already on it, new hosts and venues, and whether they would be messaged at once. |
| `loyalty_add_commission_offer_members` | `addCommissionOfferMembers` | Needs `mcp_confirm`; reaches outside (a published offer messages them at once). |
| `loyalty_set_commission_offer_status` | `setCommissionOfferStatus` | Needs `mcp_confirm`; reaches outside (publishing messages every member). |
| `loyalty_resend_commission_offer_messages` | `resendCommissionOfferMessages` | Needs `mcp_confirm`; reaches outside. |
| `loyalty_remove_commission_offer_member`, `loyalty_delete_commission_offer` | `removeCommissionOfferMember`, `deleteCommissionOffer` | Destructive. Only a draft can be deleted. |
| `loyalty_commission_offer_stats`, `loyalty_commission_offer_members_table`, `loyalty_commission_offer_usages_table` | `commissionOfferStats`, … | What Duncit did not earn, who used it, who is free, every pod on an offer. |
| `pods_my_commission_offers` | `myCommissionOffers` | The caller's own, as a host or a venue owner. |

The gateway and `loyalty` instructions carry `COMMISSION_OFFERS_RULE`, and the gateway, `app`, `partners`
and `pods` carry `HOST_OFFERS_RULE` (a host's own offers apply on their own). The `give_commission_offer`
prompt walks an agent through a campaign and `commission_offer_report` reads what one has done. Every
argument is described and limited in `docs/commission-offers.docs.ts`, from the validator's own
`OFFER_LIMITS` and the tables' own column lists.

### OpenAI models (derived from GraphQL)

Tech › Environment › OpenAI › Models. Module `openAiModelTypeDefs` is the `ai` category, also listed on
`tech` (`connector-shared.ts`): `ai_open_ai_model_catalog`, `ai_open_ai_models_table`,
`ai_open_ai_model_options`, `ai_sync_open_ai_models`, `ai_update_open_ai_model_limits`, and — all three
needing `mcp_confirm` — `ai_set_open_ai_default_model`, `ai_set_open_ai_model_effort`,
`ai_set_open_ai_model_enabled`. The gateway, `tech` and `ai` instructions carry `OPENAI_MODELS_RULE`.

| Tool | Field | Notes |
| --- | --- | --- |
| `ai_open_ai_model_catalog` | `openAiModelCatalog` | Each kind's default and what it runs on now, the cost marks, when models and prices were last read and which source failed. Reads OpenAI again first when the list is older than an hour. |
| `ai_open_ai_models_table` | `openAiModelsTable` | Every model the key can call, with switch, efforts, live USD price, warnings, shutdown date and replacement. |
| `ai_open_ai_model_options` | `openAiModelOptions` | What a picker of one kind offers, and the default it starts on. Also on `intel` and `tech`, whose screens use the shared picker (`packages/shell/src/ai-models`), and on `crm`, whose AI Call dialog picks a chat model. |
| `ai_sync_open_ai_models` | `syncOpenAiModels` | Outward: reads OpenAI and the public price sources. Switches, efforts and defaults never change. |
| `ai_set_open_ai_default_model`, `ai_set_open_ai_model_enabled`, `ai_set_open_ai_model_effort` | same names | Confirmed: they change what every AI feature runs on and what OpenAI bills. SUPER_ADMIN and TECH_MANAGER, checked by the resolver. |
| `ai_update_open_ai_model_limits` | `updateOpenAiModelLimits` | When a model counts as high cost and how early a shutdown is warned about. |
| `ai_intel_open_ai_models` | `intelOpenAiModels` | Deprecated, kept for older consoles: use `ai_open_ai_model_options`. |

Argument texts are the GraphQL descriptions (`openaiModels.schema.ts`, `intel.schema.ts`,
`prompt.schema.ts`, `askDuncitAdmin.schema.ts`), so the console, the API and MCP say the same. The gateway
and `intel` instructions carry `INTEL_MODELS_RULE` (how an agent picks the model and effort of a question).
The `review_openai_models` prompt reviews defaults, costs and closing dates and changes one thing at a time,
each after a yes. Held by `openai-models-tools.unit.test.ts`.

### Duncit Intel (`/intel/mcp`)

The connector serves no category: Intel's operations are filed under `ai` and lent to it one by one, so
an Intel user never gets the AI console's other tools. Approving what Intel proposed
(`intelDecideApproval`) is not a tool; a person does it in Intel. The same holds for Ask Duncit
(`decideAskDuncitAction`).

### Workflows (`/workflows/mcp`, derived from GraphQL)

Everything a person does in the Workflows console (`workflows.duncit.com`) is a tool on the `workflows`
connector, down to one step: `workflows_add_workflow_node`, `workflows_update_workflow_node`,
`workflows_remove_workflow_node`, `workflows_connect_workflow_nodes`, `workflows_disconnect_workflow_nodes`.
The kinds of steps and their settings come from `workflows_workflow_node_kinds`, the Duncit tools a step may use from
`workflows_workflow_tools` / `workflows_workflow_tool`, so a client never guesses either. Every save answers with `issues`.

- A run acts with the **live roles of the person it belongs to**. A step that calls a tool goes through the same
  pipeline as a call over MCP: validation, role check, audit log, rate limit.
- A workflow can never change workflows, and no tool can answer what a run asks.
  `decideWorkflowApproval`, `trustWorkflowStep` and `updateWorkflowSafety` are in the denylist, and the resolvers
  refuse them again when a call comes over MCP: a person answers them in the console.
- Changes in finance, loyalty, users, HR, legal and tech always wait for a person. Trust does not lift that.
- `mode: TEST` reads for real and only describes a change. Running live, switching on, scheduling, retrying,
  taking changes back and deleting are confirmed tools (`mcp_confirm`).
- `workflows_generate_workflow`, `workflows_revise_workflow` and `workflows_improve_workflow` run Duncit's own AI. A
  client that can draw the workflow itself uses the plain tools.
- Prompts: `build_workflow`, `why_did_workflow_fail`, `improve_workflow`.

### Ask Duncit access, guard and context (derived from GraphQL)

On `ai`: logs (`askDuncitTurnTable`, `askDuncitTurn`), people (`askDuncitUsersTable`, `askDuncitUser`,
`askDuncitUserToolTable`, `askDuncitPeople`), the prompt-injection settings (`askDuncitGuardRules`,
`askDuncitGuardTest`, `updateAskDuncitGuard`) and the prompt context (`askDuncitContextBlocksTable`,
`askDuncitPromptPreview`, `updateAskDuncitContext`, the context blocks). What one person's assistant may do,
the guard and what every answer is told are confirmed tools; access and guard are SUPER_ADMIN only, checked by
the resolver. None of them is reachable by Ask Duncit itself.

### Staff-only fields of a result (`catalog/staff-fields.ts`)

A tool's result selects every plain field of its type. A few of them (`User.data_issues`, the last-activity
fields) answer staff only and are non-null, so asking for one on a member's behalf emptied the whole answer —
after a write had run. They are selected behind `@include(if: $mcp_staff_fields)`, which the pipeline turns on
only for the roles that read them in a console. `staff-fields.unit.test.ts` fails on a new one that is not listed.

### Venue-offer pricing switches (derived from GraphQL)

Whether a price offered for a venue already includes the venue's GST and Duncit's venue commission,
or has them added on top. Resolved per switch: the host's own → the venue's → Finance › Default
Deductions (Inclusive by default); the answer is frozen on every quote, so a change only prices new offers.

| API field | Who | Notes |
|---|---|---|
| `venuePricingInclusionDefaults` | any signed-in person | Finance's two defaults. |
| `myVenuePricingInclusion` | HOST | Deprecated: the host's own switches, read only (null = follow the venue). |
| `setVenuePricingInclusion` | venue governance + FINANCE_MANAGER | Needs `mcp_confirm`. A venue owner is refused. |
| `setHostPricingInclusion` | SUPER_ADMIN, CITY_ADMIN, FINANCE_MANAGER, ONBOARDING_MANAGER (city-scoped) | Needs `mcp_confirm`. Written to the user change log. |
| `updateFinanceSettings` | Finance writers | `venue_gst_inclusive` / `venue_commission_inclusive` set the defaults. |

Only Duncit staff set them: a venue's in the Venues console (a venue's page > Venue offer pricing), a host's
in the Hosts console. `setMyVenuePricingInclusion` is retired and always refused, so it is not a tool
(`denylist.ts`); it stays in the schema for installed apps.

The input `VenuePricingInclusionInput` writes each field that is sent — `true` (inside the price),
`false` (on top) or `null` (follow the next level) — and leaves an omitted one unchanged; an input
with neither is refused (`BAD_USER_INPUT`). `venueOfferQuote` takes an optional `host_user_id` (the
caller, or any host for pod staff) so a preview is priced with that host's switches.

### Direct messages (derived, `marketing` connector)

Every operation of Marketing › Direct Messages is a derived tool with the console's own checks (roles
SUPER_ADMIN, CITY_ADMIN, MARKETING_MANAGER, MARKETING_EDITOR; deleting and exporting SUPER_ADMIN and
MARKETING_MANAGER — `social.chat.resolver.ts`). `SOCIAL_CHATS_RULE` tells an agent how to use them.

| Tool | Field | Notes |
| --- | --- | --- |
| `marketing_social_chat_channels` | `socialChatChannels` | Every network: supported by its API, enabled (a connected account that may message), what a chat can carry, unread and open. |
| `marketing_social_conversations_table`, `marketing_social_conversation` | `socialConversationsTable`, `socialConversation` | Now with `chat_score`, `chat_label`, the place, files, tracked links and deleted state of each message; filter by `platform`, `chat_label`, `chat_score`, `unread_count`. |
| `marketing_send_social_chat_message` | `sendSocialChatMessage` | Words, a file from the Duncit media store or a place. Confirmed: it reaches a real person as the brand. Meta's window, the network's file rules and the messaging permission are checked on the server. |
| `marketing_delete_social_message` | `deleteSocialMessage` | Destructive, confirmed; X only (`NOT_SUPPORTED` elsewhere). |
| `marketing_score_social_conversation` | `scoreSocialConversation` | The AI reads a chat again. |
| `marketing_create_social_chat_summary`, `marketing_social_chat_summaries` | `createSocialChatSummary`, `socialChatSummaries` | An AI review of a day or any dates, kept; `period` CUSTOM needs `from` and `to` as yyyy-MM-dd. |
| `marketing_export_social_chats` | `exportSocialChats` | CSV, JSON or TXT of people's private messages. Confirmed, and logged with who took it; a file over the result limit is cut, so narrow the dates. |
| `marketing_social_chat_link_insights` | `socialChatLinkInsights` | How often the tracked links of one message were opened, from where and on what. |
| `marketing_social_chat_link_clicks` | `socialChatLinkClicks` | Every click on one of those links: who, when and how many times. Paged. A visitor who did not allow tracking has no name and no number. |
| `marketing_social_chat_history`, `marketing_social_chat_history_thread` | `socialChatHistory`, `socialChatHistoryThread` | The Chats tab of a lead or user; also listed on the `crm` and `admin` connectors (`CONNECTOR_SHARED_FIELDS`). A lead needs SUPER_ADMIN or CRM_MANAGER, a user the user page's roles and place scope. |
| `marketing_social_chat_lead_options`, `marketing_map_social_conversation`, `marketing_unmap_social_conversation` | `socialChatLeadOptions`, `mapSocialConversation`, `unmapSocialConversation` | The lead a chat's person is: one of the five CRM kinds or a WhatsApp lead. SUPER_ADMIN and MARKETING_MANAGER (a seat in the DMs and in the CRM audience). Mapping puts the person's profile on the lead and overwrites nothing. Without a CRM seat a mapped chat shows the kind of lead only. |
| `marketing_mark_social_conversations_read` | `markSocialConversationsRead` | Every unread chat of one network marked read, as the sidebar's Mark all as read does; returns how many. Same seats as the DMs. |
| `marketing_refresh_social_participant`, `marketing_analyse_social_conversation` | `refreshSocialParticipant`, `analyseSocialConversation` | The person's photo and name from the network; how they feel, read by the AI. |
| `marketing_set_social_auto_reply` | `setSocialAutoReply` | The AI answers one chat by itself. Confirmed; on is SUPER_ADMIN and MARKETING_MANAGER, off anyone who works the DMs. It knows public facts only and every draft is checked (`social.aiReply.guard.ts`). |
| `marketing_social_dm_automation`, `marketing_update_social_dm_automation` | `socialDmAutomation`, `updateSocialDmAutomation` | Direct Messages › Automation. The change replaces every setting and is confirmed. `ai_reply_all_chats` answers every chat nobody switched off; `ai_reply_basis`, `ai_reply_prompt` and `ai_reply_language` are what a chat whose own switch chose nothing goes by. |
| `marketing_suggest_social_message` | `suggestSocialMessage` | A draft. Optional `options` (the same input `setSocialAutoReply` takes): `basis` HISTORY or PROMPT, `prompt` (3 to 1,000 characters, checked for an attempt to steer the AI) and `language` (AUTO is the person's own). Answers the `language` it was written in and the `placeholders` it left blank. Without `options` it goes by the history in the person's language, as before. |
| `marketing_marketing_alerts`, `marketing_mark_marketing_alerts_seen`, `marketing_save_marketing_alert_prefs` | `marketingAlerts`, `markMarketingAlertsSeen`, `saveMarketingAlertPrefs` | The console's bell: what happened in 7 days, what is new to the caller, and the caller's own sound and kinds. Approvals and ad requests are told to SUPER_ADMIN and MARKETING_MANAGER only. No argument names anybody else. |
| `marketing_update_social_settings` | `updateSocialSettings` | Takes `x_direct_messages` (optional; omitted keeps it). |

Every send (`sendSocialChatMessage`, `sendSocialMessage`, `sendNewSocialMessage`, `replyToSocialComment`) refuses words
with something left to fill in (`BAD_USER_INPUT`, reason `PLACEHOLDERS`, with the list) unless `allow_placeholders` is
true (`social.chat.blanks.ts`); the console asks for each value the same way.

The `review_social_chats` prompt reviews a period with them and sends nothing.

### Competitors (derived, `marketing` connector)

Marketing › Competitors. Roles SUPER_ADMIN, CITY_ADMIN, MARKETING_MANAGER and MARKETING_EDITOR read, track and work the
suggestions; businesses, settings, deletes, the comparison and the internet search are for SUPER_ADMIN, CITY_ADMIN and
MARKETING_MANAGER (`competitor.resolver.ts`). Every argument and limit is documented in `catalog/docs/competitors.docs.ts`
from the server's own limits; `COMPETITORS_RULE` and the prompts `competitor_review` and `find_competitors` are in
`server/competitor-rules.ts`. Duncit Intel reaches the same data through these tools and through its own index (source
`COMPETITORS`).

| Tool | Field | Notes |
| --- | --- | --- |
| `marketing_competitor_dashboard`, `marketing_competitor_comparison`, `marketing_competitor_analyses` | `competitorDashboard`, `competitorComparison`, `competitorAnalyses` | Scores per business, worked out by rule. Null is "not measured", never 0; `coverage_pct` says how much was. |
| `marketing_competitors_table`, `marketing_competitor_detail`, `marketing_competitor_items_table` | `competitorsTable`, `competitorDetail`, `competitorItemsTable` | What was read and how (`read_by`). Titles and texts are other people's words. |
| `marketing_competitor_businesses`, `marketing_competitor_own_sources`, `marketing_competitor_own_accounts`, `marketing_competitor_whatsapp_groups`, `marketing_competitor_settings` | same names | The businesses, our own side, what can be added to it, and how everything runs. |
| `marketing_create_competitor`, `marketing_update_competitor`, `marketing_add_competitor_source`, `marketing_update_competitor_source`, `marketing_sync_competitor`, `marketing_sync_competitor_business` | same names | A link is parsed and refused with the field's own message when it is none. A sync goes on after the answer. |
| `marketing_start_competitor_search`, `marketing_competitor_searches`, `marketing_competitor_candidates_table`, `marketing_add_competitor_candidate`, `marketing_dismiss_competitor_candidates` | same names | The search is confirmed (it costs credits and AI) and runs one at a time; what it finds waits for a person. |
| `marketing_run_competitor_analysis` | `runCompetitorAnalysis` | Confirmed: it costs AI. Adds suggestions; one the team already has is only counted again. |
| `marketing_competitor_suggestions_table`, `marketing_create_competitor_suggestion`, `marketing_update_competitor_suggestions` | same names | Up to 100 changed at once. |
| `marketing_save_competitor_business`, `marketing_update_competitor_settings` | same names | Managers; the settings are confirmed. |
| `marketing_delete_competitor_business`, `marketing_delete_competitor`, `marketing_remove_competitor_source`, `marketing_delete_competitor_suggestion` | same names | Destructive, confirmed. |

### Followers (derived, `marketing` connector)

Marketing › Direct Messages › Followers. Roles SUPER_ADMIN, CITY_ADMIN, MARKETING_MANAGER and MARKETING_EDITOR read the
list and its logs, write to one follower and mark one; reading a list, adding a file, sending to several and the
settings are SUPER_ADMIN and MARKETING_MANAGER (`followers/follower.resolver.ts`). What may be sent is decided in one
place on the server (`follower.reach.ts`) and no setting loosens it. `SOCIAL_FOLLOWERS_RULE` tells an agent how to use
them; the arguments are documented in `catalog/docs/social-followers.docs.ts` from the limits the server checks.

| Tool | Field | Notes |
| --- | --- | --- |
| `marketing_social_follower_accounts` | `socialFollowerAccounts` | `followers` is the network's count, `listed` how many are known here: only X and YouTube hand out their list, Instagram answers about people who wrote, the rest come from a file. `block` says why a list cannot be read. |
| `marketing_social_followers_table` | `socialFollowersTable` | Filter by `platform` and `reachable`. `reach` is NOW, BY_HAND or NONE, with the `reason`; `bulk_reason` for a send to several. |
| `marketing_social_follower_messages_table`, `marketing_social_follower_reads_table` | `socialFollowerMessagesTable`, `socialFollowerReadsTable` | The two logs. |
| `marketing_send_social_follower_message`, `marketing_record_social_follower_message` | `sendSocialFollowerMessage`, `recordSocialFollowerMessage` | One message now (confirmed), through the same send as any chat; or the record of one sent by hand. |
| `marketing_social_follower_bulk_preview`, `marketing_queue_social_follower_messages`, `marketing_cancel_social_follower_messages` | `socialFollowerBulkPreview`, `queueSocialFollowerMessages`, `cancelSocialFollowerMessages` | One message to several, queued with a gap, hours and a daily limit; only to people who wrote to the account. Confirmed. A message a restart interrupted is never sent again. |
| `marketing_read_social_followers`, `marketing_import_social_followers` | `readSocialFollowers`, `importSocialFollowers` | Confirmed. X charges for each follower it returns. A file marks people as having left only when it is said to be the whole list and every line of it is usable. |
| `marketing_set_social_followers_do_not_message` | `setSocialFollowersDoNotMessage` | At most 200 at once. |
| `marketing_social_follower_settings`, `marketing_update_social_follower_settings` | `socialFollowerSettings`, `updateSocialFollowerSettings` | The change replaces every setting and is confirmed. |

### How a post did (derived, `marketing` connector)

Marketing › Social Calendar, a post opened. Roles SUPER_ADMIN, CITY_ADMIN, MARKETING_MANAGER, MARKETING_EDITOR
(`social.postInsights.resolver.ts`), as for the post itself; the arguments are documented in
`catalog/docs/social-post-insights.docs.ts`.

| Tool | Field | Notes |
| --- | --- | --- |
| `marketing_social_post_insights` | `socialPostInsights` | One entry per account the post is out on, from the networks' own insights APIs (the ones social campaigns read). Read-only: the network is asked when its figures are over 15 minutes old, or over a minute with `refresh`, and each day's last read is kept. A missing figure has a `gap` and a `why`, never a zero; `read_error` says why the figures are older ones. |

### Comments (derived, `marketing` connector)

Marketing › Direct Messages › Comments: the queue, its replies and deletes, and the automation that does both
by sentiment. Roles SUPER_ADMIN, CITY_ADMIN, MARKETING_MANAGER, MARKETING_EDITOR; deleting a comment is not an
editor's, and changing the automation is SUPER_ADMIN and MARKETING_MANAGER (`social.inbox.resolver.ts`).
`SOCIAL_COMMENTS_RULE` tells an agent how to use them; the arguments are documented in
`catalog/docs/social-comments.docs.ts` from the limits the server checks.

| Tool | Field | Notes |
| --- | --- | --- |
| `marketing_social_inbox_table`, `marketing_social_inbox_items_table`, `marketing_social_inbox_comment` | `socialInboxTable`, `socialInboxItemsTable`, `socialInboxComment` | Each comment's sentiment, what the automation did with it and why (`automation`), and when it was taken down. Filter by `automation_state`. |
| `marketing_suggest_social_reply`, `marketing_reply_to_social_comment` | `suggestSocialReply`, `replyToSocialComment` | A draft, and a public reply. The reply is confirmed. Facebook answers once the Page holds `pages_manage_engagement`. |
| `marketing_delete_social_comment` | `deleteSocialComment` | Destructive, confirmed. Deleted on Instagram, Facebook and LinkedIn, hidden on Threads and X (`tweet.moderate.write`), rejected on YouTube. Our copy stays as the record. |
| `marketing_social_comment_settings`, `marketing_update_social_comment_settings` | `socialCommentSettings`, `updateSocialCommentSettings` | The automation's settings. The change replaces all of them and is confirmed. |

### Campaigns (derived, `marketing` connector)

Every operation of Marketing › Campaigns is a derived tool that runs the console's own resolver, so
the roles, the audience rules, the limits and the launch checks are the same
(`modules/crm/marketing/campaigns/campaign.access.ts`): email and app campaigns SUPER_ADMIN, CITY_ADMIN,
MARKETING_MANAGER; WhatsApp also COMMUNICATIONS_MANAGER; social also MARKETING_EDITOR, whose posts wait
for a manager; a list of CRM leads also a seat that works with leads. `CAMPAIGNS_RULE` tells an agent
how to run one, and the arguments are documented in `catalog/docs/campaigns*.docs.ts` from the same
limits the server checks (`campaign.limits.ts`).

| Tool | Field | Notes |
| --- | --- | --- |
| `marketing_campaign_audience_check` | `campaignAudienceCheck` | Who a channel reaches in an audience, who it leaves out and why, before anything is sent. A list whose name says "Do Not Send" is refused here, at launch, at a retry and when a booked or repeating run is prepared; it may still be an excluded list. |
| `marketing_campaign_audience_people` | `campaignAudiencePeople` | The same, person by person. `removed` and `forced` of an audience take people out or add them over a reason; somebody who asked not to be contacted is never added. |
| `marketing_save_email_campaign`, `marketing_preview_email_campaign`, `marketing_email_campaign_variables`, `marketing_send_email_campaign_test` | `saveEmailCampaign`, `previewEmailCampaign`, `emailCampaignVariables`, `sendEmailCampaignTest` | MJML, rich text or plain text. Saving and the test are confirmed. |
| `marketing_save_whatsapp_campaign`, `marketing_whatsapp_estimate`, `marketing_whatsapp_wallet`, `marketing_send_whatsapp_campaign_test`, `marketing_sync_whatsapp_campaign` | `saveWhatsappCampaign`, `whatsappEstimate`, `whatsappWallet`, `sendWhatsappCampaignTest`, `syncWhatsappCampaign` | On a live AiSensy campaign whose template Meta approved; never started when the wallet cannot pay for it and the settings say so. `marketing_campaign_detail` answers what one really cost: `billed_cost` over `billed_messages` delivered (null until AiSensy has billed, when `cost` is an estimate), and `failures`, WhatsApp's own reasons with their codes. |
| `marketing_whatsapp_rates`, `marketing_whatsapp_observed_rates`, `marketing_update_whatsapp_rates`, `marketing_apply_observed_whatsapp_rates` | `whatsappRates`, `whatsappObservedRates`, `updateWhatsappRates`, `applyObservedWhatsappRates` | What messages cost; changing it is confirmed. |
| `communications_aisensy_*`, `communications_create_aisensy_template`, `communications_create_aisensy_campaign` | `aisensyCampaigns`, `aisensyTemplates`, … | Filed under Communications and lent to this connector (`CONSOLE_SHARED_FIELDS`), because the campaign wizard uses them. |
| `marketing_save_app_campaign`, `marketing_send_app_campaign_test` | `saveAppCampaign`, `sendAppCampaignTest` | Notification, popup or status, for people with a Duncit account. |
| `marketing_save_social_campaign`, `marketing_social_campaign_networks`, `marketing_social_campaign_insights`, `marketing_refresh_social_campaign_insights` | `saveSocialCampaign`, `socialCampaignNetworks`, `socialCampaignInsights`, `refreshSocialCampaignInsights` | Organic posts on six networks; a figure a network withholds comes with its reason, never as 0. |
| `marketing_social_campaign_deleted_posts`, `marketing_acknowledge_social_campaign_deletions`, `marketing_acknowledge_social_channel_deletions` | `socialCampaignDeletedPosts`, `acknowledgeSocialCampaignDeletions`, `acknowledgeSocialChannelDeletions` | Campaign posts that were deleted or archived on their network, until somebody acknowledges them, one campaign or every campaign of a network at once (the sidebar's Mark all as seen). `marketing_campaigns_table` with `deleted_only` lists the campaigns that still have some. No network says who did it. |
| `marketing_launch_campaign`, `marketing_pause_campaign`, `marketing_resume_campaign`, `marketing_cancel_campaign`, `marketing_end_campaign`, `marketing_retry_campaign`, `marketing_delete_campaign` | `launchCampaign`, … | Only what the campaign's `actions` allow. Starting, resuming, trying again, ending and deleting are confirmed. |
| `marketing_campaigns_table`, `marketing_campaign_detail`, `marketing_campaign_recipients_table`, `marketing_campaign_recipient`, `marketing_campaign_dashboard`, `marketing_campaign_settings` | `campaignsTable`, … | A lead's address is masked unless the caller may read the CRM. The CSV is not a tool. |
| `marketing_user_campaigns`, `marketing_user_campaign_summary`, `marketing_user_campaign_events` | `userCampaigns`, … | Also on the `admin` connector. |
| `marketing_lead_campaigns`, `marketing_lead_campaign_summary`, `marketing_lead_campaign_events` | `leadCampaigns`, … | Also on the `crm` connector. |

The `run_campaign`, `campaign_report` and `what_somebody_was_sent` prompts walk an agent through them.
`recordAppCampaignEvent` (a member's own app reporting an open or a click) and
`campaignRecipientsCsv` are kept out of MCP on purpose (`catalog/denylist.ts`).

### App Web Simulator (`/simulator/mcp`, and `tech`; derived from GraphQL)

Real browsers on real Duncit applications. Category `simulator`; its tool names drop the repeated word (`naming.ts` SELF_NAMED). `SIMULATOR_USER` opens `/simulator/mcp` alone: the Tech connector asks for `TECH_MANAGER` itself (`roles` in `endpoints.ts`).

| Work | Tools |
|---|---|
| Find | `simulator_my_access`, `simulator_applications`, `simulator_environments`, `simulator_devices`, `simulator_accounts`, `simulator_add_account_link` (a Tech portal link where a person saves an account the vault lacks) |
| Session | `simulator_create_session`, `simulator_authenticate_session`, `simulator_human_takeover`, `simulator_resume_automation`, `simulator_close_session` |
| Look and act | `simulator_snapshot`, `simulator_screenshot` (curated, an image), `simulator_run_steps` (navigate, click, fill, select, press, scroll, swipe, wait, rotate, upload, assert; up to 40 steps a call) |
| Scenarios | `simulator_validate_scenario`, `simulator_create_scenario`, `simulator_execute_scenario`, `simulator_execution`, `simulator_cancel_execution` |
| Record | `simulator_start_recording`, `_pause_recording`, `_resume_recording`, `_add_recording_marker`, `_stop_recording`, `simulator_recording` |
| Video | `simulator_create_video_project`, `simulator_update_timeline`, `simulator_auto_edit_video`, `simulator_generate_video_script`, `simulator_generate_narration`, `simulator_translate_subtitles`, `simulator_video_estimate`, `simulator_render_video`, `simulator_render` |
| Publish | `simulator_create_publication`, `simulator_publish_readiness`, `simulator_submit_publication`, `simulator_publish_video` (only after a person approved it) |
| Audit | `simulator_logs_table`, `simulator_session_timeline`, `simulator_verify_logs` |

Accounts are used by id: the vault's writes are filed under no category, no tool takes a password or a code (a missing account is saved by a person through the link `simulator_add_account_link` gives), and a step cannot type into such a field. Approvals, privacy reviews, access and the emergency stop are a person's (`denylist.ts`). An AI never holds the permissions in `HUMAN_ONLY_PERMISSIONS`.

### OpenWA — the WhatsApp gateway (`/openwa/mcp`, and `tech`; registry-generated + derived)

Every capability of the OpenWA gateway (`open-wa-server.duncit.com`, vendored at `portals/crm/open-wa-server`) Duncit runs, one tool each. Category `openwa` (self-named, `naming.ts`). The connector needs `TECH_MANAGER` (`endpoints.ts`); who may read, write and remove is set per role in Tech › OpenWA › Settings, Super Admin always, and the server checks it on every call (`modules/platform/openwa/openwa.access.ts`).

- **The registry** (`modules/platform/openwa/capabilities/openwa-capabilities.json`) lists all 207 gateway operations (OpenWA 0.33.0) with a decision. IMPLEMENTED (136) becomes an `openwa_*` tool, EXISTING (15) is already a `crm_wa_*` tool, and EXCLUDED (56) carries a reason: SECURITY, PERSON_ONLY, COMMUNICATIONS_PORTAL, DUNCIT_SAFETY, INTERNAL or MANAGED_BY_DUNCIT. `node scripts/openwa-capabilities.mjs` (CI, shared-gates) fails when the gateway gains or drops an operation, changes an input, or moves a capability to another engine (the registry's `engines` must agree with the gateway's `engine-capability-matrix.ts`: an engine-limited entry names its `engine_method`, `scripts/lib/openwa-engine-matrix.mjs`); `--write` refreshes method, path and input from the gateway's `openapi.json` and keeps the decisions.
- **Two engines, two gateways**: a gateway runs one engine, so the stack runs `open-wa` (whatsapp-web.js, `OPENWA_INTERNAL_URL`) and `open-wa-baileys` (Baileys, `OPENWA_BAILEYS_INTERNAL_URL`, same image and master key, own data dir). Each account is linked on one (`WaConnection.engine`, `waAddAccount(engine)` / `crm_wa_add_account`), and `whatsapp.routing.ts` sends every session's calls to its own gateway. WhatsApp Web can no longer create groups, read catalogs, edit labels, reject calls or subscribe to presence; those run on a Baileys account. The same number can be linked on both: the second link is its companion and never reads, extracts or sends for the number (`withoutCompanions`). Left out, `account_id` picks a connected account whose engine can; a named account that cannot answers `ENGINE_UNSUPPORTED` naming the accounts that can. `crm_wa_create_group` refuses a whatsapp-web.js account the same way, before WhatsApp is asked.
- **Generated tools** (`tools/openwa/capability.tools.ts`): one per runnable capability. The schema is the gateway's own, with `account_id` instead of the session, chat ids normalised, no base64 and https-only URLs. Risk is the capability's access, writes need `mcp_confirm`, and `outward` marks what reaches people. Each runs through `openwaRead` / `openwaWrite`, which are denylisted as tools, so no tool takes an operation by name and nothing outside the registry can run. The server checks the seat, the account, the chat (blocked chats, group allowlist), consent (opted out, `do_not_campaign`, privacy ids), pace (writes per minute and hour, sends per account per day) and the engine. Every run goes into the OpenWA audit log with the AI's `mcp_reason` (`ToolContext.reason`).
- **Typed reads** (derived): `openwa_chat_history` and `openwa_group_chat_history` (LIVE / CACHED / AUTO, with sender, quotes, mentions, reactions, media and delivery status), `openwa_accounts`, `openwa_events` (the signed webhook deliveries, deduplicated), `openwa_diagnostics`, `openwa_analytics`, `openwa_audit_log` and `openwa_settings`. The confirmed writes are `openwa_update_settings`, `openwa_ensure_webhooks` and `openwa_run_live_checks` (`risk.ts`).
- **Registry tools** (`tools/openwa/registry.tools.ts`): `openwa_capabilities`, `openwa_coverage`, `openwa_gaps` and `openwa_unsupported`, paged views of `openwaCoverage` (itself denylisted: one call returns every row). Coverage keeps the stages apart: eligible, mapped, discoverable, enabled, executable (a connected account's engine can run it), verified (an OK live check or real run against the live gateway, from the OpenWA audit log; never a mocked test), failed and pending, with percentages, coverage by area and by engine, and the last OK and failed run per operation. `openwa_diagnostics` reports both gateways and whether any connected account can create groups.
- **Evidence**: every answer carries `verification` (VERIFIED, PARTIALLY_VERIFIED, UNVERIFIED, UNSUPPORTED, NO_DATA), `source`, `synced_at`, `scope`, `capability`, `page`, `error` and `reasons`. UNVERIFIED is never an empty answer. Secrets and inline media are taken out (`openwa.redact.ts`).
- **Not offered**: gateway auth and API keys, session config and proxies, logging out or deleting a session, webhooks (Duncit manages its own), templates and bulk sends (Communications Portal, CRM broadcasts), automation writes, plugins and infrastructure writes. `openwa_unsupported` lists them with the reason. Channel ownership transfer is offered (`openwa_channel_transfer_ownership`, destructive, confirmed, Baileys); stories, profile changes and force-kill start switched on (they used to start off) and stay behind the write/destructive seats and `mcp_confirm`.

### Club WhatsApp automation (`clubs` category; derived from GraphQL)

Event-driven: a club's WhatsApp groups hear of a happening (a member joined, a booking confirmed after payment, a backout, a cancellation…) after a batching window, never more often than the group's minimum interval, and never the same list twice. Groups are named by JID and the linked account; OpenWA posts to groups, AiSensy cannot (a club set to AiSensy for groups is refused, never switched). Every tool checks on the server that the caller is a club writer (SUPER_ADMIN, CITY_ADMIN) or an admin of that club.

| Work | Tools |
|---|---|
| Read | `clubs_club_whatsapp_settings`, `clubs_club_whatsapp_group_choices`, `clubs_club_whatsapp_preview` (real next pod and confirmed list), `clubs_club_whatsapp_automation_status` (pending, held-back repeats, failures, next eligible time per group), `clubs_club_whatsapp_communications` (the club's slice of the one WhatsApp communication log) |
| Change (confirmed) | `clubs_save_club_whatsapp_settings`, `clubs_send_club_whatsapp_test` (posts a message marked [Test]), `clubs_announce_pod_on_whatsapp` (refuses the same text twice in a row) |
| Recover | `clubs_retry_club_whatsapp_event` (a FAILED happening back in line) |
| Stop (SUPER_ADMIN, confirmed) | `clubs_club_whatsapp_global_stop`, `clubs_set_club_whatsapp_global_stop` (events wait while stopped) |

Attendee names follow each member's choice (`myAttendeeNameDisplay`): first name unless they chose full name or anonymous. No phone, email or payment detail is ever put into a group. Pod reminders (`POD_REMINDER`, off by default) are queued by the reminder sweep only for pods someone besides the hosts joined.

### CRM WhatsApp groups (`crm` category; derived from GraphQL)

Run a group from a linked Duncit number (OpenWA). Creating one needs an account on the Baileys engine (WhatsApp Web can no longer); a whatsapp-web.js account is refused with the accounts that can, or how to link one. CRM writers only (SUPER_ADMIN, CRM_MANAGER); every change needs `mcp_confirm: true`, happens on WhatsApp at once and is written to the gateway log with who asked. Numbers are checked before anything reaches WhatsApp; a disconnected account is refused with where to reconnect it.

| Work | Tools |
|---|---|
| Read | `crm_wa_group_history` (latest 100 messages as the account sees them), `crm_wa_group_invite_link` (anyone with it can join) |
| Change (confirmed) | `crm_wa_create_group`, `crm_wa_add_group_members`, `crm_wa_remove_group_members`, `crm_wa_promote_group_admins`, `crm_wa_demote_group_admins`, `crm_wa_rename_group`, `crm_wa_set_group_description`, `crm_wa_set_group_picture`, `crm_wa_reset_group_invite_link` |
| Post (confirmed) | `crm_wa_post_to_group` (text or an https picture; recorded in the WhatsApp communication log as a GROUP message, MCP calls as source MCP) |

Communities cannot be created: the gateway has no endpoint for it (a group only reports its parent community).

Communications managers may run groups too (the Communications portal has the same screens). Every change, worked or refused, is kept in `wa_group_actions`.

### WhatsApp activity (`communications` category; derived from GraphQL)

`communications_whatsapp_activity` counts every WhatsApp message in a window (last 30 days by default, a year at most) across all four logs, read as they are: the communication log (club automation, CRM group posts, MCP, tests), CRM chats and broadcasts over OpenWA, AiSensy automatic scenarios and AiSensy marketing campaigns. It answers totals, by provider, by channel (CLUB_AUTOMATION, CRM_GROUP, CRM_CHAT, CRM_BROADCAST, TEST, AISENSY_SCENARIO, AISENSY_CAMPAIGN), group vs individual, a day at a time in the admin time zone, the top failure reasons, group actions (created, members added/removed, admins, renamed, described, picture, invite reset), the busiest groups and who sent most. Delivered and read are counted only where the provider reported them; a group message is never counted as delivered to a person. `communications_whatsapp_communications_table` and `communications_whatsapp_group_actions_table` page the two logs. Read by SUPER_ADMIN, COMMUNICATIONS_MANAGER, CRM_MANAGER and MARKETING_MANAGER.

CRM calls (Communications › Calls) come from the `crmCallConsoleTypeDefs` module: `crmCallLogsTable` pages every CRM call with its carrier (TWILIO or VOBIZ; older logs read as Twilio), status, cost, billed seconds, hangup cause and signed recording link, optionally narrowed to one carrier; `crmCallStats` totals calls, answers, talk time and billed cost per carrier and averages the real-time AI agent's latency (speech-to-text, model first word, voice first sound, end-to-end and p95) over 1 to 366 days; `crmCallEvents` and `crmCallEventsTable` read each call's timeline (placed, status, webhook, stream, AI turn, recording, cost, control, error); `vobizAccount` and `vobizCallRecords` read the Vobiz balance, price tier and call records live from Vobiz and spend nothing; `refreshCrmCallCost` (a write) re-reads one Vobiz call's cost. Read by SUPER_ADMIN, COMMUNICATIONS_MANAGER and CRM_MANAGER, checked by the resolvers themselves.

### Slack: channels, messages and alerts (`communications` category; derived from GraphQL)

The Slack wrapper is the `slackTypeDefs` and `slackAlertTypeDefs` modules, so every operation below is a tool with the same checks as its screen. Channel management (SUPER_ADMIN and COMMUNICATIONS_MANAGER): `slackChannels`, `slackChannelInfo`, `slackChannelMembers`, `slackUsers`, `slackMessagePermalink` read; `createSlackChannel` (name: lowercase letters, digits, `-` and `_`, up to 80; public or private; refuses a name already taken), `renameSlackChannel`, `setSlackChannelTopic` / `setSlackChannelPurpose` (250 characters at most), `inviteToSlackChannel` (Slack user ids and/or email addresses, 100 at most, each email resolved to a Slack user first), `removeFromSlackChannel`, `archiveSlackChannel` (confirm by name), `updateSlackMessage` and `deleteSlackMessage` write. Every channel, user and message id is checked against Slack's id shape before Slack is called. Creating, renaming, inviting and editing a message need `mcp_confirm`; all of them change what other people see in Slack, so they are outward. They need the bot scopes `channels:manage`, `groups:write` and `users:read.email` (the scopes list in Communications › Slack says which are missing).

Slack alerts: `slackAlertSettings(portal)` lists each Support or Finance event with its channel and the channels to pick from; `updateSlackAlertRoutes(portal, routes)` (needs `mcp_confirm`) picks a channel per event, an empty one turns the event off, and only a channel the bot can see is accepted; `sendSlackAlertTest(portal, event)` posts a sample to the saved channel. Support staff may read and change SUPPORT; FINANCE is read by Finance staff and changed by Finance managers; SUPER_ADMIN and COMMUNICATIONS_MANAGER may do both. The Support and Finance connectors list these three too (`connector-shared.ts`), because their settings pages send them. `slackAlertLogs` (a table: search, sort, filter by portal, event, status, channel, reference, error and date) and `slackAlertLogSummary` read every alert posted or refused, Communications staff only. Each alert carries the full portal link of its record and the Slack post's own link.

### AiSensy delivery tracking (`tools/aisensy/`, `communications` category)

24 curated `aisensy_*` tools, listed on the gateway and the `communications` connector. Each one calls the GraphQL resolver in `modules/platform/whatsapp/delivery`, so the resolver's role check is the one that applies:

- **Readers.** SUPER_ADMIN, TECH_MANAGER, COMMUNICATIONS_MANAGER and the logs reader role (`AISENSY_LOG_READERS`).
- **Catalogue tools.** Template and campaign tools are also open to the WhatsApp campaign roles.

The state of a message is one of CREATED, QUEUED, SUBMITTED, SENT, DELIVERED, READ, REPLIED, FAILED, REJECTED, SKIPPED, EXPIRED or UNKNOWN, and comes with a `verification`:

- **PROVIDER_CONFIRMED.** WhatsApp reported the state.
- **SUBMITTED_ONLY.** AiSensy accepted the message and nothing more is known.
- **NOT_SENT.** The message never reached the provider.

AiSensy's own `message_status: SENT` only means AiSensy took the message. It is never read as delivered.

| Group | Tools |
| --- | --- |
| Templates and campaigns | `aisensy_list_all_templates`, `aisensy_get_template_by_name`, `aisensy_get_template_by_id`, `aisensy_delete_template`, `aisensy_get_campaign_details`, `aisensy_get_campaign_analytics`, `aisensy_delete_campaign`, `aisensy_capabilities` |
| Messages | `aisensy_get_message_status`, `aisensy_get_message_details`, `aisensy_get_delivery_receipts`, `aisensy_get_failure_details`, `aisensy_search_messages`, `aisensy_get_failed_messages` |
| Webhooks and operations | `aisensy_get_webhook_logs`, `aisensy_get_webhook_event`, `aisensy_get_webhook_health`, `aisensy_replay_failed_webhook`, `aisensy_sync_message_status`, `aisensy_reconcile_delivery`, `aisensy_get_billing_logs`, `aisensy_get_wallet_balance`, `aisensy_run_diagnostics`, `aisensy_retry_failed_message` |

Writes:

- **Sync and reconcile.** `aisensy_sync_message_status` and `aisensy_reconcile_delivery` ask AiSensy again. They change only what Duncit knows about a message and never send anything. Allowed for SUPER_ADMIN, TECH_MANAGER and COMMUNICATIONS_MANAGER.
- **Replay.** `aisensy_replay_failed_webhook` applies a stored webhook post again. It is safe to repeat. It needs `mcp_confirm`.
- **Retry.** `aisensy_retry_failed_message` sends a new, paid message to a real person, so it needs `mcp_confirm`. It is allowed for SUPER_ADMIN and COMMUNICATIONS_MANAGER only. It sends only an AiSensy message log row that failed or was rejected. It refuses, with the reason, when the row is not failed, is a one-time code, the person muted or switched off that message, opted out, has an invalid number, or someone is already sending it again. Campaign recipients and OpenWA messages are never retried from here.
- **Deletes.** `aisensy_delete_template` is destructive and needs `mcp_confirm`. AiSensy has no API to delete a campaign, so `aisensy_delete_campaign` only answers that, with the reason, and deletes nothing.

### Video Generation (`/marketing/mcp`; derived from GraphQL)

Clips are rendered by ComfyUI on the person's own computer, through the Duncit GPU bridge they paired. No tool renders in the cloud, and none can start that computer.

| Work | Tools |
|---|---|
| Can I generate | `marketing_video_gen_setup` (the gate and its reasons, the computer, each model and what is missing) |
| Plan | `marketing_create_video_gen_project`, `marketing_update_video_gen_project`, `marketing_plan_video_gen` (confirmed: AI on Duncit's key; answers at once, then read `marketing_video_gen_project`), `marketing_save_video_gen_scenes` |
| Render | `marketing_video_gen_estimate`, `marketing_generate_video_gen_clips` and `marketing_calibrate_video_gen` (confirmed: they take over a computer), `marketing_video_gen_jobs`, `marketing_video_gen_job`, `marketing_cancel_video_gen_job`, `marketing_retry_video_gen_job`, `marketing_pick_video_gen_take` |
| Edit | `marketing_build_video_gen_reel` (confirmed: replaces the reel's scenes), then the Reel Studio tools |
| Share | `marketing_create_video_gen_share`, `marketing_update_video_gen_share`, `marketing_set_video_gen_share_visibility` (confirmed, outward; waits for a manager unless one asks), `marketing_video_gen_shares` (with insights), `marketing_delete_video_gen_share` |
| Managers | `marketing_update_video_gen_model` |

`startVideoGenPairing` and the watch page's own calls (`watchVideo`, `startWatchVideo`, `recordWatchVideo`) are kept out of MCP (`catalog/denylist.ts`). The bridge has an MCP server of its own over stdio (`packages/gpu-bridge`, command `mcp`) for a chat client on the same computer. The `make_video` prompt walks an agent through it.

### PostgreSQL: storage, backups, copies (`tech` category; derived from GraphQL)

Tech › Database › PostgreSQL, one tool for each thing the page does. The records inside are read with
`finance_finance_database` and `finance_finance_database_rows`. No tool runs SQL or writes a financial record in
PostgreSQL: a record is changed by the tool of its own page (a refund, a payout), which keeps both databases alike.

| Tools | For | Needs a person |
|---|---|---|
| `tech_postgres_storage`, `tech_postgres_table_sizes` | Room taken by the database, its backups and copies, and free on the disk | No, reads |
| `tech_postgres_backups`, `tech_postgres_copies`, `tech_postgres_job`, `tech_postgres_backup_settings` | What is there, what is being made, and the schedule | No, reads. `SUPER_ADMIN` |
| `tech_run_postgres_backup`, `tech_save_postgres_backup_settings` | A backup now, and the schedule | A reason. `SUPER_ADMIN` |
| `tech_clone_postgres_database`, `tech_delete_postgres_backup`, `tech_delete_postgres_copy` | A whole copy beside the live database, and deleting a backup or a copy. The live database cannot be named | `mcp_confirm`. `SUPER_ADMIN` |

`requestPostgresBackupDownload` is refused (`denylist.ts`): its link is the whole database in a file.

### Social post pictures (`tools/marketing/`)

The actual creatives of Duncit's Facebook and Instagram posts, returned as **native MCP `image`
content** (base64 in an `image` block, never inside the JSON text) so the client's own vision model
can look at them — no paid AI call is made by Duncit. Read-only, listed on the gateway and the
`marketing` connector, and allowed for whoever may open a post in the console (SUPER_ADMIN,
CITY_ADMIN, MARKETING_MANAGER, MARKETING_EDITOR — the `socialPostsMedia` resolver checks).

| Tool | Notes |
|---|---|
| `marketing_get_social_post_media` | One post: a single image, every carousel slide (up to 10) or a video's cover; `media_index` picks one piece; `resolution` `thumbnail` (512 px), `standard` (1568 px, default) or `original`. |
| `marketing_get_social_posts_media_batch` | Up to 20 posts, `max_images` (default 10) spread round-robin so every post is seen first; a post that cannot be read is listed under `failed` and the rest still answer. |
| `marketing_get_social_video_frames` | `frame_count` (1–10, default 5) stills from the middle of equal slices of a reel or video, with timestamps, after its cover (`include_thumbnail`). FFmpeg on the server. |

How it works: the tools read `socialPostsMedia` (denylisted as a tool of its own — it returns signed
Meta CDN links an AI client cannot open), which reads the post live from the Graph API with the
account's own token (Facebook attachments and each photo's largest rendition, Instagram media and
carousel children), caches the list in Redis for 10 minutes (never past a link's `oe` expiry) and
falls back to the link saved at sync time only while it is still valid. A download that Meta's CDN
refuses as expired is retried once on freshly read links (`url_refreshed: true`). Downloads only
reach `fbcdn.net`, `cdninstagram.com` and `fbsbx.com` over HTTPS, each redirect hop and resolved
address checked against the shared SSRF rule (`isFetchable`), with byte caps (15 MB picture,
200 MB video), MIME checks and timeouts. Pictures are re-encoded with sharp (aspect ratio and
orientation kept, sRGB, JPEG 4:4:4 so small type stays sharp, PNG for transparency), each under
3.5 MB and 16 MB per result. Videos go to a temporary folder of their own that is always removed;
FFmpeg runs with an argument list and `-protocol_whitelist file`, two jobs at a time.

The pipeline keeps pictures apart from the data (`execute/media.ts`): only the JSON goes through
the invisible-character strip, injection scan and size cap, the pictures come first with a label
each, and the envelope stays the last block. `mcp_call_tool` passes them on, so the gateway keeps
them native. The usage row counts them by their token estimate (width × height ÷ 750).
Error codes: `NOT_FOUND`, `PLATFORM_NOT_SUPPORTED`, `ACCOUNT_NOT_CONNECTED`, `APP_NOT_CONFIGURED`,
`META_TOKEN_EXPIRED`, `META_API_ERROR`, `META_UNREACHABLE`, `NO_MEDIA`, `NO_VIDEO`,
`VIDEO_UNAVAILABLE`, `MEDIA_URL_EXPIRED`, `MEDIA_HOST_NOT_ALLOWED`, `MEDIA_TOO_LARGE`,
`UNSUPPORTED_MEDIA_TYPE`, `MEDIA_TIMEOUT`, `VIDEO_FRAMES_BUSY`, `NO_MEDIA_RETRIEVED`.
The `review_social_creatives` prompt scores each creative on a weighted visual rubric
(`CREATIVE_RUBRIC`), and `mcp_self_test` checks the tools stay read-only and that FFmpeg answers.

## Prompts (ready-made commands)

`audit_tools`, `list_all_tools`, `audit_pod_timings`, `explain_pod_money`, `create_pod`,
`review_free_arrangements`, `find_crm_leads`, `review_lead_quality`, `recalculate_lead_scores`,
`move_crm_leads`, `join_free_pod`, `check_pod`, `my_activity`, `run_self_test`, `make_reel`, `export_reel`, `make_banner`, `review_social_creatives`, `review_social_chats`, `mobile_apps_status`, `release_mobile_app`, `handle_store_rejection`, `set_up_crm_distribution`, `review_openai_models`, `find_tool`.

`make_banner` makes a pod banner for Marketing › Create › Banners. The pod comes from `marketing_pod_banner_target` (a link to its page, its short link or its id; only a published, public pod) or a title search with `marketing_pod_promo_candidates`. Logos, photos, backgrounds and stickers are Media Library images (`marketing_media_assets_table`); an image the person gives as a public https link is copied onto the CDN with `marketing_add_media_asset` (SSRF rules of link previews, PNG/JPEG/WebP/GIF up to 10 MB). The person then picks the designer: a Duncit banner style (`marketing_create_pod_banner`, the server fills the style with the pod's details and the chosen images) or the chat's own layout (`marketing_pod_banner_canvas` for the size, fonts and brand colours, then `marketing_design_pod_banner` with `design_json`, validated field by field and drawn by the server). Neither spends Duncit's AI keys. The answer carries the banner's `image_url` and the pod's `tracking_url`; `marketing_update_pod_banner` / `marketing_update_pod_banner_design` redraw the same banner. Deleting a banner or an image is destructive and needs `mcp_confirm`. The gateway and `marketing` connector instructions carry the same rule (`BANNER_RULE`).

`export_reel` exports a Reel Studio reel without a browser: `marketing_request_reel_export` starts a cloud render on GitHub Actions (`.github/workflows/reel-render.yml`), `marketing_reel_export` is polled until READY, and its `download_url` (the file kept on the VPS) is handed to the person. `marketing_reel_exports` lists every export of a reel, the browser ones too. The four calls the studio tab makes to record its own browser export are never tools (an agent renders nothing in a browser).

`find_crm_leads` is the natural-language lead finder ("Search 20 Venue Leads in Gomti Nagar above 60"):
settings → discovery → status polling → evidence research with sources → one results table → add only
after the person says yes. The gateway and `crm` connector instructions carry the same rule.

`create_pod` walks a free pod or a free venue through Duncit's free policy and asks for the
`free_justification` the server requires of a host. A free venue is offered only to a venue open to free
bookings for initiatives (`offer_free_booking`, set on Fees & Minimum Spend), and it makes the pod free —
the server refuses anything else (`FREE_BOOKING_OFF`, `FREE_VENUE_NEEDS_FREE_POD`); `review_free_arrangements` audits them with
`pods_admin_free_arrangements_table` (the Pods console's Free Arrangements page), read-only.
It also asks a paid pod's `min_paid_guests` for an offer to another partner's venue (left out, the server stores the
venue's own minimum less the host's seat, the number the least payout is worked out at): fewer paid guests by the
booking cutoff (Pod Settings `pod_booking_cutoff_hours`, default 24, applied live: a saved change moves the cutoff of
every booking not yet decided, and the agreement's `booking_cutoff_at` shows the current one) cancels the pod with a 100% refund, and the
server refuses a minimum that leaves the host ₹0 or less (`HOST_PAYOUT_NOT_POSITIVE`). A venue with
`offer_auto_accept` takes an offer meeting its minimums at once: the pod goes live and both sides are sent the
contract (PDF by email and WhatsApp). The schema-generated tools carry the new fields as they are:
`venue_offer_settings.auto_accept`, `pod_booking_cutoff_hours`, `min_paid_guests`, `pod_terms` on the host's
accept/counter and the `hostAcceptQuote` preview; the agreement reads back as `my_venue_agreement` on a pod.

## Never exposed

Whole modules: sign-in, OTP, captcha, API keys, table API tokens, env vars.
Fields: anything named with password / otp / token / login / signup / secret /
credential / seed / impersonate / base64 / two-factor (the operation's own name —
an upload's `fileBase64` argument is fine), TURN credentials, iOS
signing files, DB backup downloads, CI hand-offs, the MCP console's own
consent and settings mutations, and the Security Verification operations that
carry a person's IP address, GPS coordinates or sign-in token (or decide an
alternative verification) — only the masked login-verification tables are tools. Nor any operation an AI could run only by holding a credential: a delete approved with the person's own password, a one-time-code confirmation, a gift card's passcode, or an integration screen that takes a payment, courier, messaging or test account's secret (the activity log would redact it, but it would still pass through the AI's chat). Result selections never include a field whose
name is a credential. `mcp_audit_tools` lists every skipped field with its reason.

## Coverage (`catalog/coverage.ts`, MCP console → Coverage)

Every Query and Mutation field is either a tool or stays out with a reason, and
every reason belongs to one class (`catalog/coverage-classes.ts`):

| Class | What it covers |
|---|---|
| `SECURITY_RESTRICTED` | Credentials, one-time codes, tokens, signing keys, paying (each payment sheet), full bank or identity numbers, signed links to private files, and whole modules kept out (sign-in, env vars, API keys, table tokens, captcha, Truecaller, the simulator vault) |
| `HUMAN_ONLY` | What only the person may do or decide: signing in, up or out, two-factor setup, consent, approvals, who may do what, the emergency stop, voice chat |
| `SYSTEM_ONLY` | Reported by CI, an app, a website or a device as it happens (build rows, watch and view beacons, call reports), and schema placeholders |
| `SERVED_BY_OTHER_TOOL` | An operation a curated tool already answers, e.g. `mcpCoverage` by `mcp_audit_tools` |
| `OPTIONAL` | Could become a tool later, but no business operation needs it (today only the gift card label, a mutation) |

`coverageReport(catalog)` turns the catalog into the numbers the console's
Coverage page shows (`mcpCoverage` query) and `mcp_audit_tools` returns under
`coverage`: eligible operations, how many are on at least one connector,
how many tools say more than their field's name, every module's counts,
every exemption with its class, and the undescribed tools.

**CI gate** (Shared Gates → *MCP coverage gate*, no path filter, so a portal or
app change counts too). It runs `coverage-gate.unit.test.ts` with the
catalog, parity, risk and denylist suites, and fails when:

- an operation stays out for a reason no class lists → add the reason to `coverage-classes.ts`;
- a tool is on no connector → file its module in `categories.ts` or lend it in `connector-shared.ts`;
- a new tool has no description → describe it in `field-docs.ts` (or `docs/*.docs.ts`) or in the SDL;
- a tool you described is still in `__tests__/mcp-undocumented-baseline.json` → rerun
  `UPDATE_MCP_COVERAGE_BASELINE=1 jest coverage-gate` and commit the smaller baseline;
- a portal, mWeb, the native app or the CRM app sends an operation its connector cannot reach
  (`portal-parity.unit.test.ts`; every `portals/*` and `app/*` with a `package.json` is read or listed in
  `UNREAD_FRONTENDS` with its reason).

The baseline only shrinks: it lists the tools that were undescribed when the gate
arrived, so the backlog is visible on the Coverage page's *Undescribed tools* tab.

## Testing

- Unit and integration suites under `__tests__/` (CI — Sonar "Coverage — server").
  The catalog contract suite checks every one of the ~2,000 tools.
- `pnpm --filter server mcp:conformance` — the official MCP conformance suite
  (`@modelcontextprotocol/conformance`) against the production handler on an
  in-memory database. Also a Server CI job.
- By hand: `npx @modelcontextprotocol/inspector`, transport *Streamable HTTP*,
  URL `https://staging.mcp.duncit.com/pods/mcp` — it walks the same OAuth flow.
- In any connected AI app: the `run_self_test` prompt / `mcp_self_test` tool
  validates every tool and API operation on the live server.

## Config

| Env | Default (prod) | |
|---|---|---|
| `MCP_URL` | `https://mcp.duncit.com` | OAuth issuer + connector URLs |
| `MCP_PORTAL_URL` | `https://mcp.duncit.com` | Where `/connect` lives |
| `MCP_USAGE_RETENTION_DAYS` | `365` | Activity TTL |

Staging sets both URLs to `https://staging.mcp.duncit.com` (deploy/docker-compose.staging.yml).

## Mobile applications (tech connector)

Duncit (public) and Duncit CRM (organization only) are two applications. Every tool that could mean either takes
`app` (`DUNCIT` or `CRM`); left out where an older client never sent it, it means Duncit. The rule an agent is
given is `MOBILE_APPS_RULE` in `server/mcp.server.ts`; `mobile-apps-tools.unit.test.ts` holds the catalog to it, and
requires every tool of the four modules to describe itself and every parameter (what it is, its format and limits,
which tool gives the value).

| Tools | For | Needs a person |
|---|---|---|
| `tech_mobile_release_readiness` (hand-written, `tools/tech/mobile-release.tool.ts`) | One call: the newest production build of each application and platform, put through the release check for every place it could go. What can go out, and what stops the rest | No, reads |
| `tech_runtime_health` (hand-written, `tools/tech/runtime-health.tools.ts`) | Tech › Runtime Health in one call: errors and crashes over the last hours, apps ranked by crashes, the pages and GraphQL operations failing most, and the latest deploys with their smoke result | No, reads |
| `tech_runtime_error_details` (hand-written, `tools/tech/runtime-health.tools.ts`) | The latest 20 errors one app logged on one page: message, stack head, release and path. Never who hit them | No, reads |
| `tech_mobile_apps`, `tech_mobile_app`, `tech_mobile_app_config`, `tech_mobile_distribution` | What each application is, what it depends on (names only, never values) and its private setup | No, reads |
| `tech_release_preflight`, `tech_latest_release_preflight` | What a release would send and every check on it. Call one before any push and show it to the person | No, reads |
| `tech_push_app_build_to_play_store`, `tech_push_app_build_to_app_store`, `tech_submit_latest_build_to_store` | Releases. Production needs `confirm` exactly as the preflight gave it; the same `idempotency_key` is the same release | `mcp_confirm` |
| `tech_change_play_rollout`, `tech_add_test_flight_build_to_group`, `tech_disable_test_flight_public_link` | Staged rollout (Duncit only) and TestFlight groups (internal only for Duncit CRM) | `mcp_confirm` |
| `tech_update_mobile_distribution`, `tech_check_mobile_visibility` | Organization access. Saving an ID sets up nothing; a person who looked in the store's console confirms it in the portal | `mcp_confirm` (the check does not) |
| `tech_store_listing`, `tech_update_store_listing`, `tech_app_store_categories` | Store listings per application and platform. The other application's text and images are refused; a demo password is typed in the portal | No |
| `tech_log_store_rejection`, `tech_set_store_issue_reviewer_message`, `tech_resolve_store_issue`, `tech_store_release_settings`, `tech_update_store_release_settings` | Rejections, the reviewer's own words, and who is told | `mcp_confirm` on the settings |
| `tech_trigger_app_build`, `tech_generate_ios_signing`, `tech_test_mobile_connection`, `tech_update_app_build_settings` | A CI build, new signing files, a connection test, announcement channels | `mcp_confirm` on the first two |
| `tech_mobile_release_history`, `tech_test_flight`, `tech_store_releases`, `tech_mobile_app_audit_table` | What was sent, what the stores say, and who did what | No, reads |
| `tech_mobile_ownership_report`, `tech_apply_mobile_ownership` | The dry run of which old builds are provably Duncit's, and recording exactly those | `mcp_confirm` on apply |

Never tools: `iosSigningBundle`, `crmIosSigningBundle`, `downloadIosSigningFile`, `issueAppBuildCiToken` (credentials);
`reportAppBuild`, `appBuildUploadAuth` (CI only: an agent could otherwise pass any file off as a checked build);
`confirmMobileDistribution` (a person's own word that the store's console shows Duncit CRM as private).

Prompts: `mobile_apps_status`, `release_mobile_app`, `handle_store_rejection`, `set_up_crm_distribution`.

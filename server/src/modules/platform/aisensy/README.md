# AiSensy API and webhook logs

Every HTTP call the server makes to AiSensy, and every webhook post AiSensy
makes to the server, leaves one row. Use them to answer "did AiSensy get it,
what did it say, and how long did it take".

## Collections

### `aisensy_api_logs` (`AisensyApiLogModel`)

One row per call, written by the two places that talk to AiSensy:

| Call site | Operations |
| --- | --- |
| `sendCampaign` (`aisensy.gateway.ts`, campaign key) | `campaign.send` |
| `projectRequest` (`aisensy.project.ts`, Project API key) | `project.get`, `campaign.list`, `campaign.create`, `campaign.audience`, `campaign.analytics`, `template.list`, `template.create`, `template.delete`, `message.send` |

Fields: `at`, `operation`, `method`, `path` (no host, no query string),
`status_code` (null when no answer came back), `duration_ms`, `ok`, `error`,
`request_body`, `response_body`, `actor_id` (the signed-in person, empty for
the server's own sends), `account` (the AiSensy number, empty is the main one),
and the ids to search by: `campaign_id`, `campaign_name`, `template_id`,
`template_name`, `message_id`.

A campaign send is one row however many times the transport retried it.

### `aisensy_webhook_logs` (`AisensyWebhookLogModel`)

One row per post to `POST /automation/whatsapp/inbound` and
`/automation/whatsapp/inbound/:account` (`automation.router.ts`).

Fields: `at`, `event` (`message`, `receipt.delivered`, `receipt.read`,
`receipt.failed`, `ignored`, or `unknown` when refused before the body was
read), `result` (`ACCEPTED` / `REJECTED`), `reason` (`SECRET_MISSING`,
`SECRET_WRONG`, `SECRET_NOT_CONFIGURED`, `UNKNOWN_ACCOUNT`,
`NO_TEXT_OR_RECEIPT`), `account`, `payload`, `message_id`, `campaign_id`.

A refused secret is logged with its reason only: no payload, and never the
secret.

## Retention

180 days (`AISENSY_LOG_RETENTION_DAYS`), through a TTL index on `at` in both
collections. MongoDB removes expired rows by itself.

## Redaction

Every body goes through `aisensy.redact.ts` before it is stored (the transport's
debug lines use the same rule):

- credential-named keys at any depth are replaced with `[redacted]`: the MCP
  catalog's word rule (`apiKey`, `api_key`, `token`, `secret`, `password`, …)
  plus `Authorization`, `Cookie`, `X-AiSensy-Project-API-Pwd`,
  `X-Webhook-Secret`;
- phone numbers are masked to their last four digits (`******3210`): any value
  under a phone-like key (`destination`, `phone`, `from`, `to`, `wa_id`,
  `userNumber`, …) and any run of 10–19 digits inside other text;
- each body is cut to 8 KB of JSON text, ending `… [cut N chars]`.

## Writing never hurts the call

`recordApiCall` / `recordWebhook` (`aisensy.logs.service.ts`) run after the
call has moved on (`setImmediate`), catch every error and report it through
`logs.server.error('aisensy', 'apiLog' | 'webhookLog')`, and skip the write
(with a debug line) while the database is not connected.

## Reading: GraphQL and MCP

Read-only, for `SUPER_ADMIN`, `TECH_MANAGER`, `COMMUNICATIONS_MANAGER` and
`LOGS_MANAGER` (`AISENSY_LOG_READERS`):

| GraphQL query | MCP tool (category `communications`) |
| --- | --- |
| `aisensyApiLogs(filter, page, page_size)` | `communications_aisensy_api_logs` |
| `aisensyWebhookLogs(filter, page, page_size)` | `communications_aisensy_webhook_logs` |

Newest first. `page` starts at 1; `page_size` is 1 to 100 (default 25).
Filters: `from` / `to` (ISO 8601, inclusive), `operation` + `ok` (API log),
`event` + `result` (webhook log), and `search`, an exact id (message, campaign
or template).

## No duplicates (templates and campaigns)

AiSensy keeps no lock of its own and will hold two templates or two campaigns
under one name. Every create therefore goes through `aisensy.createGuard.ts`
(`createTemplateOnce` / `createCampaignOnce`), never straight to
`createTemplate` / `createCampaign`. Callers: the `createAisensyTemplate` and
`createAisensyCampaign` mutations (and so their MCP tools), the Automation
board's `provisionWhatsappScenario`, and the send that creates a missing
campaign on its first use (`whatsapp.service.ts`).

1. **Claim** the name in `aisensy_create_claims` (`AisensyCreateClaimModel`),
   unique on `kind` + normalized name. Of two concurrent creates only one
   insert succeeds. A PENDING claim is a 5-minute lease (`CLAIM_LEASE_MS`), so
   a request that crashed frees the name by itself; a TTL index on
   `expires_at` deletes old rows.
2. **Check** AiSensy's own list while holding the claim. Names are compared
   after trimming, folding case and collapsing spaces. A template name is
   refused whatever its language.
3. **Create**, then mark the claim DONE for 10 minutes (`REPLAY_MS`). Any
   failure releases the claim so the next attempt can go ahead.

| Code | When |
| --- | --- |
| `DUPLICATE_AISENSY_TEMPLATE` / `DUPLICATE_AISENSY_CAMPAIGN` | AiSensy already lists the name, or a different create took it moments ago. `extensions.existing` names the item (`kind`, `name`, `status`, `template_name`). |
| `AISENSY_CREATE_IN_PROGRESS` | Another request holds the name right now. |

The same create sent twice (same name after normalizing, same body) within the
replay window gets the first result back instead of an error: a double-click,
a retried request or an agent calling twice is not an error. The MCP confirm
prompts on these tools are unchanged.

The check is only as complete as `listTemplates` / `listCampaigns` in
`aisensy.project.ts`: if that list stops short, a name past its end is not seen.
The claim still stops concurrent duplicates made through this server.

## Delivery tracking

AiSensy answers a send with `SENT` as soon as it has queued the message. That
is not delivery. The real state only arrives later, in AiSensy's webhook or
from its campaign reports. `modules/platform/whatsapp/delivery` therefore keeps
the state apart from what AiSensy said at the send:

- **Lifecycle.** `delivery.lifecycle.ts` works out the state at read time from
  the stamps a message holds (`wa_sent_at`, `delivered_at`, `read_at`,
  `replied_at`, `failed_at`, `expired_at`). `delivery.expressions.ts` holds the
  same rules as aggregation expressions, so the log filters and counts on the
  server. A message that hears nothing for 72 hours reads as UNKNOWN and is
  never resent automatically. No migration is needed: the new fields are
  additive, and older rows read as SUBMITTED or UNKNOWN.
- **Webhook.** `delivery.webhook.ts` applies each receipt once. A repeat, or a
  step backwards, changes nothing. Every post is stamped with what happened to
  it, and a stored post can be replayed.
- **Reconcile.** Every 5 minutes, `campaignTick` runs `reconcileDue`. It asks
  AiSensy's campaign reports about messages that are still waiting: often on
  the first day, hourly after that, and no longer once they are UNKNOWN.
- **Retry.** `delivery.retry.ts` sends a failed AiSensy message again, once,
  after the same consent checks as any send.

Read it in Communications › WhatsApp › AiSensy (Delivery, Webhooks and
Diagnostics tabs), over GraphQL (`whatsappDeliveryLog`,
`whatsappDeliveryMessage`, `whatsappDeliveryStats`, `whatsappWebhookHealth`,
`whatsappTestPreflight`), or through the `aisensy_*` MCP tools listed in the
MCP README.

# Duncit Intel

Internal business-intelligence assistant on **intel.duncit.com** (console:
`portals/intel`, settings at `/setting`). Staff sign in with the shared portal
login; roles `INTEL_USER` (Employee), `INTEL_MANAGER` (Admin) and `SUPER_ADMIN`.

**Authorization never depends on the model.** Every request resolves the
caller's Intel level on the server (`access/`), every turn's reach (environments,
sources, connectors) is computed from Settings › Access (`chat/intel.context`),
and every write is only a *proposal* until a permitted person approves it
(`approvals/`, four-eyes on production by default).

## Layers

| Folder | Responsibility |
|---|---|
| `access/` | Level from roles (`intelLevel`), `requireIntel(ctx, level)`, the same for REST routes. |
| `settings/` | One settings document, sections merged over defaults, Zod-validated saves with a revision (no lost updates). `access` and `security` are Super Admin only. |
| `connectors/` | MongoDB, MCP, Slack, Gmail, GitHub drivers (`test` + `sync`). **Credentials are never stored on a connector**; `intel.connectorEntry` resolves them: a named Tech portal entry (`intel.credentials`, categories `MONGODB`, `MCP_SERVER`, `GMAIL`, `SLACK`, `GITHUB`), or a reserved `env_entry_id` (`intel.builtin`) — `production` / `staging` = a built-in database (`server` is the older id for this server's own), `duncit` = this server's own MCP run in-process, `oauth` = a Gmail account connected with Google (`config.account_id`). Databases are never typed into Intel. |
| `connectors/intel.autoConnect` | **Connected automatically, nothing to add in Settings**: every database this server can reach and Duncit MCP get one connector the first time Intel looks (boot reconcile, Settings, source cards, a chat turn). All over the server's own `MONGO_URI`. Production server: Duncit production (`test`), Duncit staging (`DATA_CLONE_TARGET_DB`), Lite production (`LITE_MONGO_DB_NAME`) and Lite staging (`STAGING_LITE_MONGO_DB_NAME`; needs the grant in `infra/mongo/README.md`). Staging server: its two staging databases only — it never reaches production. E-commerce has no database of its own: its `store*` / `product*` collections are in Duncit's. Databases start **read-only with every collection that is not protected** (`connectors/mongo` below); Duncit MCP starts on. Built-in cards are edited or switched off, never deleted, and their database name and environment are fixed (`intelConnector.input`). |
| `connectors/gmail` | `gmailAccount.*`: Connect with Google (read-only scope) through the Tech portal's Google OAuth client and Mail Automation's registered callback (`/gmail/oauth/callback`, routed by the signed state's purpose). One connector per mailbox (BOTH); refresh tokens sealed at rest; disconnect deletes the index and revokes the grant. |
| `connectors/mongo` | Pooled connections per entry; reads capped (50 rows, 10 s) and redacted; `mongo.safety` refuses code-running operators, write stages, `$lookup` outside permitted collections (nested ones too) and filterless updates/deletes. **What may be read** — `mongo.permissions`: `AUTO` is every collection that is not protected minus `excluded_collections`, new ones included, reading only; `CUSTOM` is exactly `collections`, and the only mode in which changes can be proposed. A built-in database with nothing chosen is `AUTO`, a Tech portal one `CUSTOM`. `mongo.protected` is enforced in both and cannot be switched off: sign-in, secrets, payments, staff pay, identity, private messages and Intel's own records by collection name; bank, card, identity and credential **fields** are redacted and may not be filtered, sorted, grouped or renamed by. A new collection or field that holds such data must match a rule there (add one, with its test). `mongo.info`: the size, collections and indexes shown on each database card, read live with the card's own connection (the numbers Tech › Database › Info shows). Admins only, metadata only — no document is read, so a collection that is not permitted still shows its size. |
| `connectors/mcp` | `mcp.builtin`: Duncit MCP in-process — tools run as the signed-in person through the MCP pipeline (`runToolCall`, resolver RBAC, MCP activity log), no token or consent; searched per person, WRITE/DESTRUCTIVE still go to Intel approvals (executed as the approver). Remote servers: Streamable-HTTP client, SSRF guard (HTTPS, host allow-list, public DNS only), tool classification READ / WRITE / DESTRUCTIVE (admin override wins), injected tool descriptions withheld. |
| `index/` | Hybrid RAG: chunking (pages / code lines), OpenAI embeddings (`services/openai/openai.embeddings`), IDF-weighted sparse vectors, Qdrant collections per scope (`intel_staging`, `intel_production`, `intel_shared`), RRF fusion, visibility filter, document registry with content hash + version, rebuild. |
| `index/intel.shared` | Built-in sources kept in the SHARED index by another module. Marketing › Competitors registers here (source `COMPETITORS`): each competitor's context, score and recent posts, and each business's latest comparison and open suggestions. It is a source of its own in Settings › Access, so a saved access policy must tick it; a Super Admin always has it. |
| `sync/` | BullMQ queue `intel-sync` (inline fallback without Redis), one lease per connector, incremental cursors saved only on success, prune of upstream deletions on full syncs, reconciliation every 5 min (daily full sync, except GitHub, whose changes say what was deleted). **Progress**: a driver fills `ctx.progress` (`intelSync.progress`: slices, forward only, 100 only when finished; no invented percentage when the total is unknown); it is written to the run at most once a second and read by `intelSyncProgress` (everyone, within their sources and environments; what is being read is for admins). A heartbeat renews the lease; a run that stopped beating is ended and started again (`recoverInterrupted`). `driver.setup` says what an admin still has to choose: such a run is SKIPPED and the source shows `SETUP_NEEDED`, never Connected. `intelSync.schedule` decides what is due and the next sync shown on every connector. Saving a connector syncs it. Runs logged 30 days. |
| `media/` | Uploads in GridFS (private, in the DB backups), MIME sniffed from bytes, PDF text per page, image OCR via the vision model (`intel.ocr` prompt), auto (re)indexing on change, PRIVATE / TEAM / ADMINS visibility. |
| `chat/` | Per-person conversations and messages (every query carries `owner_id`), turn start (guard, rate limits, edit / regenerate), image / PDF attachments (`intel.attachments`: up to 5 Media files the asker may open; images sent to the model as images, PDFs as fenced text within 40k characters), the streaming tool loop (shared bookkeeping in `services/openai/openai.loop`), tools, cited answers, auto titles. Streams over socket.io (`intel:*` events) to the asker's room. |
| `approvals/` | Proposals with preview, forward-only CAS state machine (PENDING → EXECUTING → EXECUTED/FAILED, or REJECTED/EXPIRED), permission re-checked at execution. |
| `audit/` | Immutable, SHA-256-sealed rows for sessions, settings, connectors, syncs, media, tool calls, approvals and production writes; text masked before writing. |
| `health/` | Source cards (never assumed "Connected"; an error carries its reason code, Qdrant failures are logged with the cause), system health, index browser, usage & cost from the shared OpenAI usage log. |

## HTTP routes (`/intel`)

- `POST /intel/media/upload` — multipart, one file (nginx allows 110 MB here).
- `GET /intel/media/:id/file` — bytes, if the caller may see the file.
- `POST /intel/transcribe` — raw audio → `{ text }` (task `intel.transcribe`).
- `POST /intel/webhooks/github/:connectorId` — push webhook, HMAC-verified with the GITHUB entry's `webhook_secret`.

## Prompts and AI features

`intel.system`, `intel.title`, `intel.ocr` in `modules/ai/prompt/catalog/intel.prompts.ts`
(edited in the AI Library). Tasks `intel.chat`, `intel.title`, `intel.embed`,
`intel.ocr`, `intel.transcribe` — each has an AI Features switch and appears in OpenAI Logs.

## Infrastructure

- Qdrant: `qdrant` service in both compose files, internal network only (no host
  port, no vhost), data in `/opt/duncit/qdrant-data` / `/opt/duncit-staging/qdrant-data`.
  The server reads `QDRANT_URL` (set in compose); unset = no index (local dev).
- Console: `intel` service on 2049 (staging 2149); vhosts `intel.duncit.com`,
  `staging.intel.duncit.com`; TLS from the deploy pipeline once DNS resolves.

## Manual setup after the first deploy

1. DNS A records for `intel.duncit.com` and `staging.intel.duncit.com` → the VPS.
2. Tech › Environment: `MONGODB` entries only for databases other than production and staging
   (those are built in), `MCP_SERVER` only for MCP servers other than Duncit's (built in), Google OAuth with the
   `gmail.readonly` scope enabled for Connect with Google, and use/create `SLACK`
   (bot scopes `channels:history`, `groups:history`, `channels:read`, `groups:read`,
   `users:read`) and `GITHUB` (repo read; optional `webhook_secret`).
3. Admin › Portal Access: give people `INTEL_USER` / `INTEL_MANAGER`.
4. Intel › Settings › Database: nothing to pick for the built-in databases; take out what Intel should
   not read, or switch a card to chosen collections. Add other connectors by Tech portal entry name, test, sync;
   Gmail › Connect with Google for each mailbox. Staging sets `INTEL_URL` in compose (where
   Google returns the browser); production uses the compiled-in `https://intel.duncit.com`.

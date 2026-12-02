# SigNoz tools (`platform/signoz`)

Read-only questions about the warnings and errors every Duncit surface sends to
SigNoz (server, mWeb, mobile app, CRM app, portals, websites). The MCP serves each
GraphQL query as a tool in the `logs` category (on the `/logs/mcp`, `/tech/mcp` and
`/tests/mcp` connectors and the gateway), so an LLM can read the logs as the
signed-in person.

| Query | MCP tool | What it answers |
| --- | --- | --- |
| `signozStatus` | `logs_signoz_status` | Connected or not, URL, version, dashboard count. Never throws. |
| `signozSummary(input)` | `logs_signoz_summary` | Errors, warnings, people affected, per surface and environment, top 25 messages, top 25 pages/components. |
| `signozLogs(input)` | `logs_signoz_logs` | The records, newest first: message, stack, page, component, URL, app version, `data.*`. Paged with `limit` (1–200) + `offset`, `has_more`. |
| `signozDashboards` | `logs_signoz_dashboards` | Every dashboard with its link. |

**Who may ask:** `LOG_READ` from `telemetry.resolver.ts` (SUPER_ADMIN, TECH_MANAGER,
TESTS_MANAGER, LOGS_READER), the people who already read the log tables.

**Configuration:** Tech → Environment Variables → *Logs & monitoring* → **SigNoz**
(`SIGNOZ_URL`, `SIGNOZ_API_KEY`, from `env-registry.json`). The key comes from
SigNoz → Settings → API Keys; the Viewer role is enough. The category's
*Test connection* button reads the version and the dashboards.

**Filters** (all optional, validated in `signoz.input.ts`, limits in
`signoz.limits.ts`): `surface` (an app name or a portal key), `level`
(ERROR/WARN), `environment` (PRODUCTION/STAGING/LOCALHOST), `search` (text in the
message), `page`, `component`, `user_id`, `from`/`to` (ISO 8601; default the last
24 hours, at most 31 days).

**SQL safety:** `signoz.sql.ts` builds fixed ClickHouse SQL over
`signoz_logs.distributed_logs_v2`. Typed text only reaches it through
`sqlString`, which escapes quotes, backslashes and `{` `}` (SigNoz runs the SQL
through a Go template). No caller can send its own SQL. Queries go to SigNoz's
`/api/v5/query_range` as `clickhouse_sql`, several in one request.

The attributes read here are the ones `observability/log.ts` stamps and the
generated dashboards use (`scripts/lib/signoz-dashboards.mjs`).

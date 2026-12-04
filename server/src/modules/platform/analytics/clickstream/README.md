# Clickstream & Behaviour

Centralized clickstream, heatmaps, session replay, optional screen recording,
simulator reconstruction, behaviour intelligence and their operations, for the
member app (Android, iOS, web build), mWeb and the Duncit CRM app (Android, iOS).
Console: Analytics › Clickstream & Behaviour. MCP: the `clickstream_*` tools.

## Architecture (decisions made on repository evidence)

```
apps ──► @duncit/user-core tracker + gate ──► recordAppEvents (GraphQL batch, ≤ 50 events)
                │  (switches applied on the device)        │
                │                                          ▼
                │                         analytics.service.recordProductEvents
                │                           ├─ ingest/clickstreamGate  (switches again, sampling, quota, caps)
                │                           ├─ analytics.ingest        (dedupe upsert, micro fields, data_class)
                │                           ├─ appSession.rollup       (session metadata, errors, frustration)
                │                           └─ ingest stats per day/platform (health, quota, storage)
                └─ POST /clickstream/replay | /clickstream/recording ─► VPS private store (gzip) + rows
scheduler (leader tick) ─► rollups (heatmaps, daily summary, conversion), retention, monitoring
portal + MCP ─► read services (aggregation in Mongo, paged, permission-checked, audited)
```

- **Storage: the existing self-hosted MongoDB, not ClickHouse.** The event
  pipeline, its dedupe, sessions and Product reports already live there; the
  host is KVM8 (8 cores, 32 GB). Volume is kept bounded by switches, sampling,
  quotas and short retention for micro data, and long-range reads come from
  precomputed rollups (heatmap cells, daily summaries, conversion aggregates).
  Revisit when the storage dashboard's monthly forecast passes the quota.
- **No queue service.** A batch is validated and written as it arrives
  (`bulkWrite`, unordered); the apps hold the queue (batched, offline-persisted,
  prioritised, backed off). There is no backlog to drain, so no dead-letter
  queue: a batch the server refuses is answered and dropped, never retried by it.
- **Existing scheduler.** Jobs run on the leader-elected cluster tick
  (`utils/clusterJob.ts` + `schedulerLeader`); this module adds per-job
  schedules, leases, retries, windows and run history on top of it.
- **Existing job runner for deletion** (`backgroundJob`, kind `CLICKSTREAM_DELETE`):
  leased, resumable after a restart, cancellable, its progress in every header.
- **Existing permissions model** extended the way the simulator does it:
  granular permissions with role defaults and per-person grants.

## Runtime switches (`clickstream.features.ts`)

44 switches in 5 groups (PLATFORM, COLLECTION, SESSION, INTELLIGENCE,
OPERATIONS). Defaults: **staging** = the spec's recommended states (so it can be
validated there); **production** = exactly what production collected before
this module (master, member app + mWeb platforms, essential, clicks, search,
navigation, retention cleanup) — every new capability starts OFF in production.

Resolution (`config/clickstreamConfig.resolve.ts`, pure): defaults → global →
GLOBAL rules (temporary/scheduled) → PLATFORM → APP_VERSION → SEGMENT → USER;
OFF wins within a scope. Then: the emergency kill switch stops all capture;
master or platform off stops collection; privacy exclusions (shipped sensitive
screens, components) can never be lifted by a rule — only by the Super Admin;
screen recording runs only on screens a SCREEN rule allows. A USER rule turning
capture on must end within 30 days and give a reason. Throttle (resource
pressure) pauses verbose events and capture (WARNING) or everything but
essential events (CRITICAL). Every change bumps the version and writes a
snapshot (history, diff, rollback, import/export); the apps send the version
they collected under on every event.

## Events (`clickstream.registry.ts`)

~120 events in 10 categories, each with its switch, priority (ESSENTIAL /
NORMAL / VERBOSE) and data class (BASIC 395 d — the legacy names; RAW,
PERFORMANCE, ERROR). Presented ≠ impression (≥ 50 % in view) ≠ viewed (≥ 50 %
for 1 s) ≠ clicked ≠ converted (only a server record converts). Micro fields
(`ingest/clickstreamMicro.ts`): coordinates (`x` 0–1, `y` in viewport heights),
component box, scroll, visibility, entity, list position, campaign/UTM, status,
sanitized error, network (only while its switch is on), schema and config
version, per-session sequence. Never stored: passwords, OTPs, tokens, cookies,
card/UPI/bank data, keystrokes, field values, message text, raw headers or
request/response bodies.

## Read side

`analytics/` (overview, events, live, user/global activity, journeys,
interests, ignored content, component/screen performance, funnels via Product,
drop-off incl. server-verified booking abandonment, adoption, attribution,
comparisons, tracking health), `intelligence/` (rule-based insights with
OBSERVED/INFERRED basis and confidence; statistical root cause with lift and
preceding steps, plus an AI reading behind `ai_root_cause` — task
`platform.clickstream_root_cause`; heuristic predictions behind
`predictive_analytics`; UX score; network, notifications, CRM team workflow,
A/B, rails, fraud indicators), `heatmap/` (40-column grid, 80 rows per
portrait screen, layout key = layout version | device class | orientation so
incompatible layouts never merge; rollup vs raw reads; comparisons;
backgrounds from staging simulator screenshots), `replay/` (sessions,
timeline with markers and sequence gaps, replay chunks with completeness,
recordings). Person-level reads need `clickstream.analytics.user.view`, a
reason, and write a DATA_ACCESS audit row; replays and recordings need their
own permissions, granted person by person.

## Simulator (`simulator/`)

A session becomes a **STAGING DRAFT scenario** in Tech › App Web Simulator:
NAVIGATE (mWeb paths without query or fragment), CLICK by test id, SCROLL,
BACK; fields become FILL of `{{variables}}` for test data (values were never
recorded); sign-in, if needed, uses a staging test account the tester picks.
Accuracy and gaps are reported. Production mutations are impossible: the
environment is STAGING and the simulator opens production read-only anyway.

## Operations

- `data/clickstreamDataTypes.ts` — the only collections deletion and retention
  may touch; business records are not in it.
- Bulk delete: dry run (a Query) → counts, bytes, files, scope text with time
  zone → confirm + reason → background job (files before rows, batches of
  1,000, rows newer than the dry run never touched) → heatmap rollups of the
  touched days recomputed → DELETION audit report.
- Retention defaults (`config/clickstreamConfig.defaults.ts`): basic events
  395 d, raw 30, sessions 395, replay 7, recordings 3, snapshots 7, network 7,
  performance 30, errors 30, heatmap raw 30, heatmap aggregates 365, daily
  summary 730, conversions 730, exports 1 (never written). The legacy sweep
  (`analytics.retention.ts`) enforces the longest event window even with the
  cleanup jobs switched off.
- 17 scheduled jobs (`scheduler/clickstreamJobs.ts`), each gated by its switch,
  with schedule (every N minutes / hourly / daily / weekly / monthly / cron),
  time zone, window, max duration, batch size, retries, CPU limit, run now, dry
  run, pause, resume, cancel, history (kept 6 months).
- Storage dashboard from `$collStats` and file sizes; growth from the ingestion
  counters; threshold monitoring sets the throttle and logs/audits changes.

## MCP

Category `clickstream` (83 tools, named `clickstream_<verb>_…`), on the
Analytics connector. AI access needs the **MCP Analytics Access** switch
(off by default) and `clickstream.mcp.access`; an AI never holds
`clickstream.recordings.view` or `clickstream.recording_config.manage`.
Destructive and high-risk configuration tools require `mcp_confirm`. The apps'
own analytics calls (`recordAppEvents`, `recordAppEvent`, `recordActivePing`,
`clickstreamClientConfig`) are not tools.

## Estimated storage (to be validated with the storage dashboard on staging)

Assumptions: ~1 KB per stored event including index overhead; 2 sessions per
active person a day; legacy ≈ 25 events per session, full micro collection ≈ 120;
replay on 10 % of sessions at ~40 KB gzipped per session.

| DAU | basic events / day | + micro events / day | replay / day | 30-day raw window | basic kept 395 d |
| --- | --- | --- | --- | --- | --- |
| 1,000 | ~50 MB | ~240 MB | ~8 MB | ~7 GB | ~20 GB |
| 10,000 | ~0.5 GB | ~2.4 GB | ~80 MB | ~72 GB | ~200 GB |
| 50,000 | ~2.5 GB | ~12 GB | ~0.4 GB | ~360 GB | ~1 TB |

At 10k DAU and above, lower `sample_rate` for non-essential events or the RAW
retention before enabling everything; the quota and threshold jobs enforce the
ceiling either way.

## Known limitations

- Native screen positions are screen-relative (`y` 0–1 of the screen); scroll
  offset is added only inside tracked scroll containers.
- App replay is a wireframe from tracked components, not pixels; DOM replay on
  mWeb redraws the sanitized structure (canvas, video and cross-origin frames
  are not captured). Neither is pixel-perfect, and the player says so.
- mWeb has no screen recording (a browser can record a screen only with a
  prompt every time); session replay covers it. Native recording needs a build
  that includes the capture module; older builds never record.
- City-level analytics is not offered: events carry no location.
- Insights and predictions are statistical; they never confirm a cause, and CRM
  figures are team-level only.

## Rollout and rollback

1. Deploy to staging; switches there follow the spec defaults. Validate with
   the storage dashboard, Tracking Health and the audit log.
2. Production starts with legacy collection only. Turn capabilities on one at
   a time (temporary activations expire on their own).
3. Rollback: the **emergency kill switch** stops all capture at once on every
   app (apps refresh on foreground and every `refresh_seconds`; the server
   drops events immediately); `rollbackClickstreamConfig` restores any earlier
   version. Removing the code is safe: new fields are optional, old builds keep
   sending legacy events, and the new collections can be dropped.

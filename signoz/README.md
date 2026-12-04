# SignOz (self-hosted observability)

SignOz Community Edition runs on the VPS at **https://signoz.duncit.com**, proxied
by nginx to **127.0.0.1:2021**. It is **not** part of the duncit docker-compose
stack or the GitHub deploy pipeline: it is deployed by SigNoz's own installer,
[Foundry](https://github.com/SigNoz/foundry), from [`casting.yaml`](./casting.yaml),
and managed by hand on the host.

- **Host path:** `/opt/signoz-foundry` (`casting.yaml`, generated `pours/`, root-only `signoz.env`)
- **Versions:** SigNoz `v0.153.0`, collector `v0.144.15`, ClickHouse `25.12.5`, ZooKeeper `3.7.1` (pinned in `casting.yaml`)
- **UI port:** container `8080` → host `127.0.0.1:2021` → nginx `signoz.duncit.com`
- **OTLP receivers:** `4317` (gRPC) / `4318` (HTTP), bound to `127.0.0.1` only; the Duncit servers send to
  `signoz-otel-collector:4318` over the external `signoz-net` network
- **Data:** volumes `signoz-clickhouse`, `signoz-zookeeper-1`, `signoz-sqlite` (kept from the old install)

`casting.yaml` carries every Duncit-specific setting (volumes, loopback ports, network and
alias, replicated schema, memory caps, the WARN-and-above logs filter). Moved off the
deprecated upstream `deploy/docker` compose on 2026-12-04; the old clone at `/opt/signoz`
and `docker-compose.override.yaml` here are kept only for rollback.

## Dashboards: one per app, one per portal

- [`dashboards/duncit-logs-errors.json`](./dashboards/duncit-logs-errors.json) — everything at once.
- [`dashboards/apps/`](./dashboards/apps) — `server`, `mWeb`, `mobileApp`, `crmApp`.
- [`dashboards/portals/`](./dashboards/portals) — one per entry in `PORTALS`.

The app and portal files are **generated** from `APPS` / `PORTALS` in
`packages/logs/src/config.ts` by `scripts/generate-signoz-dashboards.mjs`, so
don't edit them by hand. Each one shows errors, warnings, signed-in people affected,
a 5-minute trend per environment, environment/platform/OS, app version, top
messages, page + component, and the latest 50 errors.

```bash
node scripts/generate-signoz-dashboards.mjs            # regenerate after editing APPS/PORTALS
node scripts/generate-signoz-dashboards.mjs --check    # what CI (Shared Gates) runs
SIGNOZ_API_KEY=... node scripts/generate-signoz-dashboards.mjs --push   # upsert all in SigNoz by title
```

`--push` uses `SIGNOZ_URL` (default `https://signoz.duncit.com`) and an API key from
SigNoz → Settings → API Keys, read from the shell only. To import one by hand instead,
use SigNoz → Dashboards → New dashboard → Import JSON.

## Reading logs from chat (MCP)

The server reads SigNoz with the API key saved in **Tech → Environment Variables →
Logs & monitoring → SigNoz** (`SIGNOZ_URL`, `SIGNOZ_API_KEY`; SigNoz → Settings →
API Keys, Viewer role). The Duncit MCP then serves four read-only tools in its `logs`
category: `logs_signoz_status`, `logs_signoz_summary`, `logs_signoz_logs` and
`logs_signoz_dashboards`, for SUPER_ADMIN, TECH_MANAGER, TESTS_MANAGER and LOGS_READER.
Details: [`server/src/modules/platform/signoz/README.md`](../server/src/modules/platform/signoz/README.md).

## Which logs reach SignOz: warnings and errors, chosen in the code

Every Duncit surface (server, mWeb, the apps, the portals, the websites) logs through
`@duncit/logs`; client records reach SignOz through the server's `POST /logs`. The one
place records leave for SignOz is `emitStructured` in `server/src/observability/log.ts`,
and it ships **only `warn` and `error`** — the level each call site picked. debug and info
stay on the console (and in Mongo when an admin selects those levels in Tech → Telemetry
Settings). The collector also drops anything below WARN (`filter/errors-only` in `casting.yaml`).
Only Duncit sends to this SignOz; Exyconn has no OTLP settings.

## Install, upgrade, roll back (Foundry)

```bash
ssh root@187.126.112.212
cd /opt/signoz-foundry

# foundryctl (pinned, checksum-checked): /usr/local/bin/foundryctl, v0.5.0
# signoz.env holds SIGNOZ_TOKENIZER_JWT_SECRET (chmod 600, never in git)

# Deploy or apply a change to casting.yaml (copy it from this folder first)
umask 022 && foundryctl cast -f casting.yaml --no-updater
chmod -R u=rwX,go=rX pours        # ClickHouse runs as uid 101 and reads its config from pours/

# Verify
curl -s http://127.0.0.1:2021/api/v1/version
docker ps --format '{{.Names}} {{.Image}} {{.Status}}' | grep signoz
docker logs --tail 5 signoz-telemetrystore-migrator    # must exit 0
```

**Upgrading:** bump the `signoz/signoz` and `signoz/signoz-otel-collector` pins together
(the pairs SigNoz's Helm chart ships for that release), one required stop at a time from
<https://signoz.io/upgrade-path/>, and read that release's migration page first.
[`upgrade-stop.sh`](./upgrade-stop.sh) (copied to the host as `/opt/signoz-foundry/upgrade-stop.sh`) `<signoz tag> <collector tag> [clickhouse tag]` on the host does one stop:
it backs up the SQLite metastore, casts, and waits until the UI, ClickHouse and the
migrator are ready. Stops taken 2026-12-04: 0.131 (ClickHouse 25.12.5), 0.135 (dashboards
moved to v2: 42 of 42), 0.137 (no saved views), 0.143, 0.150 (no alert rules), 0.152, 0.153.

**v1 APIs are gone:** `/api/v1/dashboards` (501 since 0.135), `/api/v1/rules` (0.150), saved
views v1 (0.152). The server reads `/api/v2/dashboards`. `scripts/generate-signoz-dashboards.mjs --push`
still writes the v1 shape and is refused until it is ported to the v2 (Perses) shape.

**Backups and rollback:** `/root/signoz-backup-20261204` has the three volumes as taken
before the move, plus a metastore copy before each stop of that day; later stops write to `BACKUP_DIR` (default `/root/signoz-backups`). ClickHouse upgrades its data
in place and cannot be downgraded: to roll back, stop the stack with `docker compose -f
pours/deployment/compose.yaml down` (never `-v`), restore the volume archives, and start
the old compose in `/opt/signoz/deploy/docker`.

## Resource note

The KVM8 host (8 vCPU / 31 GB) is above SignOz's recommended spec. The memory caps
(ClickHouse 4 GB; SignOz, the collector and ZooKeeper 1 GB each, ZooKeeper heap 512 MB) still keep it
from starving the production stacks; shipping only warnings and errors keeps ClickHouse small.
Watch `docker stats --no-stream | grep signoz` if ingestion grows.

# SignOz (self-hosted observability)

SignOz Community Edition runs on the VPS at **https://signoz.duncit.com**, proxied
by nginx to **127.0.0.1:2021**. It is **not** part of the duncit docker-compose
stack or the GitHub deploy pipeline — it runs from its own upstream clone and is
managed manually on the host.

- **Host path:** `/opt/signoz` (clone of <https://github.com/signoz/signoz>)
- **Compose dir:** `/opt/signoz/deploy/docker`
- **UI service:** `signoz` (upstream image, pinned by the upstream `VERSION` env, currently `v0.127.1`)
- **UI port:** container `8080` → host `127.0.0.1:2021` → nginx `signoz.duncit.com`
- **OTLP receivers:** `4317` (gRPC) / `4318` (HTTP), bound to `127.0.0.1` only

This folder holds the Duncit-specific bits:

- [`docker-compose.override.yaml`](./docker-compose.override.yaml) — memory caps so
  SignOz cannot starve the other stacks on the shared host. Auto-merged by
  `docker compose up` when copied next to the upstream compose.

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
Settings). The collector runs upstream's config unchanged: nothing is filtered there.
Only Duncit sends to this SignOz; Exyconn has no OTLP settings.

## First-time install

```bash
ssh root@187.126.112.212

# 1. Clone upstream (skip if /opt/signoz already exists)
git clone https://github.com/signoz/signoz.git /opt/signoz
cd /opt/signoz/deploy/docker

# 2. Rebind ports to localhost (Compose concatenates `ports`, so this must be a
#    direct edit of the base compose rather than an override).
sed -i 's|- "8080:8080"|- "127.0.0.1:2021:8080"|' docker-compose.yaml
sed -i 's|- "4317:4317"|- "127.0.0.1:4317:4317"|' docker-compose.yaml
sed -i 's|- "4318:4318"|- "127.0.0.1:4318:4318"|' docker-compose.yaml

# 3. Drop in the overrides (from this repo folder) so Compose auto-merges them:
#      scp signoz/docker-compose.override.yaml root@187.126.112.212:/opt/signoz/deploy/docker/
#    If the Duncit servers are already running, they hold an empty signoz-net
#    (start-stacks.sh creates it when SignOz is missing): disconnect them, remove
#    it, `docker compose up -d`, then `docker network connect signoz-net <server>`.

# 4. Start
docker compose up -d

# 5. Verify
curl -fsSI http://127.0.0.1:2021/ | head -1   # expect 200
docker compose ps
docker stats --no-stream | grep signoz
```

nginx `signoz.duncit.com` → `127.0.0.1:2021` lives in `deploy/nginx/duncit.com`
and its TLS cert is issued via the `certbot` domain list in
`.github/workflows/deploy.yml`.

## Update

```bash
cd /opt/signoz && git pull
cd deploy/docker
# re-apply the port sed edits if git pull reset docker-compose.yaml, then:
docker compose pull && docker compose up -d
```

## Stop / remove

```bash
cd /opt/signoz/deploy/docker
docker compose down            # stop, keep volumes (data retained)
docker compose down -v         # stop + delete all telemetry data
```

## Resource note

The KVM8 host (8 vCPU / 31 GB) is above SignOz's recommended spec. The memory caps
(ClickHouse 4 GB, SignOz and the collector 1 GB each, ZooKeeper 512 MB) still keep it
from starving the production stacks; shipping only warnings and errors keeps ClickHouse small.
Watch `docker stats --no-stream | grep signoz` if ingestion grows.

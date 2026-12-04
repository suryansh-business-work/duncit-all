#!/bin/bash
# One SigNoz upgrade stop on the VPS, run from /opt/signoz-foundry:
#   upgrade-stop.sh <signoz tag> <collector tag> [clickhouse tag]
# Pins the versions in casting.yaml, backs up the SQLite metastore, casts, and waits
# until the UI answers with the new version, ClickHouse is healthy and the migrator exited 0.
# BACKUP_DIR (default /root/signoz-backups) receives the metastore copy.
set -euo pipefail
cd /opt/signoz-foundry

signoz_tag=$1
collector_tag=$2
clickhouse_tag=${3:-}
backup_dir=${BACKUP_DIR:-/root/signoz-backups}

sed -i -E "s#(image: signoz/signoz:)v[0-9.]+#\1${signoz_tag}#; s#(image: signoz/signoz-otel-collector:)v[0-9.]+#\1${collector_tag}#" casting.yaml
if [[ -n "$clickhouse_tag" ]]; then
  sed -i -E "s#(image: clickhouse/clickhouse-server:)[0-9.]+#\1${clickhouse_tag}#" casting.yaml
fi
grep -n "image:" casting.yaml

mkdir -p "$backup_dir"
docker stop signoz-signoz-0 >/dev/null
docker run --rm -v signoz-sqlite:/data:ro -v "$backup_dir":/backup alpine tar czf "/backup/sqlite-before-${signoz_tag}.tgz" -C /data .
echo "metastore backup: $backup_dir/sqlite-before-${signoz_tag}.tgz"

umask 022
foundryctl cast -f casting.yaml --no-updater 2>&1 | tail -4
# ClickHouse runs as uid 101 and reads its config from pours/.
chmod -R u=rwX,go=rX pours

for attempt in $(seq 1 40); do
  sleep 15
  version=$(curl -s http://127.0.0.1:2021/api/v1/version || true)
  clickhouse=$(docker inspect -f "{{.State.Health.Status}}" signoz-telemetrystore-clickhouse-0-0 2>/dev/null || true)
  migrator=$(docker inspect -f "{{.State.Status}} {{.State.ExitCode}}" signoz-telemetrystore-migrator 2>/dev/null || true)
  if [[ "$version" == *"\"${signoz_tag}\""* && "$clickhouse" == healthy && "$migrator" == "exited 0" ]]; then
    echo "READY $version"
    break
  fi
  if [[ $attempt -eq 40 ]]; then
    echo "NOT READY after 10 min: ui=$version clickhouse=$clickhouse migrator=$migrator"
    exit 1
  fi
done

docker ps -a --format "{{.Names}} {{.Image}} {{.Status}}" | grep signoz
docker exec signoz-telemetrystore-clickhouse-0-0 clickhouse-client -q "SELECT version(), max(fromUnixTimestamp64Nano(timestamp)) FROM signoz_logs.distributed_logs_v2"

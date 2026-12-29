#!/usr/bin/env bash
# A second PostgreSQL that follows the first one all the time, as root on the host:
#   ./standby.sh start       make it, or make it again from nothing
#   ./standby.sh status      whether it follows, and how far behind it is
#   ./standby.sh take-over   stop the first one and let this one answer in its place
#   ./standby.sh go-back     after a take-over: move what this one has into the first one, then follow again
# TEMPORARY: it runs on the same machine, so it helps when the first database breaks, not when the machine does.
set -euo pipefail
umask 077
cd "$(dirname "$(realpath "$0")")"
# Which environment this is; without the file it is staging.
[ ! -f .env ] || . ./.env

ROOT=${PG_ROOT:-/opt/duncit-postgres}
MAIN=${PG_NAME:-duncit-postgres}
STANDBY=$MAIN-standby
ROLE=duncit_standby
SLOT=standby
NETWORK=${PG_NETWORK:-duncit-staging_default}
SECRETS="$ROOT/admin/passwords.env"
IMAGE=$(docker inspect -f '{{.Config.Image}}' "$MAIN")
OWNER=999:999
# Relative to the folder of either database.
FILES=19/docker
# While it is away the first one keeps this much for it and no more, so the disk never fills up.
KEEP=4GB

running() { [ "$(docker inspect -f '{{.State.Running}}' "$1" 2>/dev/null)" = true ]; }
sql() { docker exec -i "$1" psql -X -At -v ON_ERROR_STOP=1 -U postgres -d postgres; }
ready() { # container
  for _ in $(seq 60); do docker exec "$1" pg_isready -q -U postgres && return; sleep 1; done
  echo "$1 does not answer" >&2; return 1
}
stop() { echo "$1" >&2; exit 1; }
# Once it has taken over, its folder holds the only newest data: nothing here may throw that away.
took_over() { [ -d "$ROOT/standby/$FILES" ] && [ ! -e "$ROOT/standby/$FILES/standby.signal" ]; }

start() {
  running "$MAIN" || stop "The first database is not running."
  ! took_over || stop "The standby has taken over, or was never finished. After a take-over run go-back; otherwise remove $ROOT/standby yourself."
  local password hba
  grep -q '^STANDBY_PASSWORD=' "$SECRETS" || echo "STANDBY_PASSWORD=$(openssl rand -hex 24)" >> "$SECRETS"
  password=$(sed -n 's/^STANDBY_PASSWORD=//p' "$SECRETS")

  sql "$MAIN" > /dev/null <<SQL
SELECT 'CREATE ROLE $ROLE' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '$ROLE') \gexec
ALTER ROLE $ROLE LOGIN REPLICATION CONNECTION LIMIT 4 PASSWORD '$password';
SELECT pg_create_physical_replication_slot('$SLOT') WHERE NOT EXISTS (SELECT FROM pg_replication_slots WHERE slot_name = '$SLOT');
ALTER SYSTEM SET max_slot_wal_keep_size = '$KEEP';
SQL
  hba="$ROOT/data/$FILES/pg_hba.conf"
  grep -q " $ROLE " "$hba" || echo "host replication $ROLE samenet scram-sha-256" >> "$hba"
  echo 'SELECT pg_reload_conf();' | sql "$MAIN" > /dev/null

  docker rm -f "$STANDBY" > /dev/null 2>&1 || true
  rm -rf "$ROOT/standby" "$ROOT/standby.new"
  mkdir "$ROOT/standby.new"
  chown "$OWNER" "$ROOT/standby.new"
  PGPASSWORD="$password" docker run --rm --network "$NETWORK" --user "$OWNER" -e PGPASSWORD -v "$ROOT/standby.new:/var/lib/postgresql" --entrypoint pg_basebackup "$IMAGE" \
    -h "$MAIN" -U "$ROLE" -D "/var/lib/postgresql/$FILES" -X stream -S "$SLOT" -R --checkpoint=fast
  # Under its real name only now: a copy that stopped half way is never started.
  mv "$ROOT/standby.new" "$ROOT/standby"
  docker compose --profile standby up -d --no-deps standby
  ready "$STANDBY"
  status
}

status() {
  local row
  row=$(echo "SELECT state, pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn) FROM pg_stat_replication WHERE usename = '$ROLE' AND application_name <> 'pg_basebackup'" | sql "$MAIN" 2>/dev/null || true)
  [ -n "$row" ] || stop "The standby does not follow."
  echo "The standby follows: ${row%%|*}, ${row##*|} bytes behind."
}

take_over() {
  running "$STANDBY" || stop "The standby is not running."
  [ "$(echo 'SELECT pg_is_in_recovery()' | sql "$STANDBY")" = t ] || stop "The standby has already taken over."
  # Stopped in order, the first one sends everything it has before it ends.
  docker stop -t 60 "$MAIN" > /dev/null
  echo "SELECT pg_promote(true, 60);" | sql "$STANDBY" > /dev/null
  docker network disconnect "$NETWORK" "$STANDBY"
  docker network connect --alias "$MAIN" "$NETWORK" "$STANDBY"
  echo "The standby answers as $MAIN now. The first database stays stopped. Do not run docker compose up before go-back."
}

go_back() {
  took_over || stop "The standby has not taken over."
  local old
  old="$ROOT/data.before-$(date -u +%Y%m%dT%H%M%SZ)"
  docker stop -t 60 "$STANDBY" > /dev/null
  docker stop -t 60 "$MAIN" > /dev/null
  docker rm "$STANDBY" > /dev/null
  mv "$ROOT/data" "$old"
  mv "$ROOT/standby" "$ROOT/data"
  docker start "$MAIN" > /dev/null
  ready "$MAIN"
  echo "The first database answers again. What it had before is in $old: delete it once all is well."
  start
}

case "${1:-}" in
  start) start ;;
  status) status ;;
  take-over) take_over ;;
  go-back) go_back ;;
  *) sed -n '2,7p' "$0"; exit 1 ;;
esac

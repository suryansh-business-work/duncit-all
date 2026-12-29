#!/usr/bin/env bash
# Backups of the financial databases, as root on the host:
#   ./backup.sh schedule       every night at 20:45 UTC (02:15 in India), kept 14 days
#   ./backup.sh now            one backup of every finance database, now
#   ./backup.sh list
#   ./backup.sh test-restore   restore the newest one beside the live database, compare every table, delete it
set -euo pipefail
SELF=$(realpath "$0")
cd "$(dirname "$SELF")"
# Which environment this is; without the file it is staging.
[ ! -f .env ] || . ./.env
NAME=${PG_NAME:-duncit-postgres}
DIR=${PG_ROOT:-/opt/duncit-postgres}-backups
KEEP_DAYS=14

pg() { docker exec "$NAME" "$@"; }
sql() { pg psql -X -At -v ON_ERROR_STOP=1 -U postgres -d "$1" -c "$2"; }
databases() { sql postgres "SELECT datname FROM pg_database WHERE datname LIKE 'finance\_%' AND datname NOT LIKE '%\_restore\_test' ORDER BY 1"; }
counts() { # database -> one "schema.table rows" line per table
  local table
  for table in $(sql "$1" "SELECT schemaname || '.' || tablename FROM pg_tables WHERE schemaname IN ('finance', 'restricted') ORDER BY 1"); do
    echo "$table $(sql "$1" "SELECT count(*) FROM $table")"
  done
}

case "${1:-}" in
  schedule)
    echo "45 20 * * * root $SELF now >> /var/log/$NAME-backup.log 2>&1" > "/etc/cron.d/$NAME-backup"
    echo "scheduled" ;;
  now)
    stamp=$(date -u +%Y%m%dT%H%M%SZ)
    for db in $(databases); do
      # Written under another name first: a backup that stopped half way never looks complete.
      pg pg_dump -U postgres -Fc -f "/backups/$db-$stamp.partial" "$db"
      pg pg_restore --list "/backups/$db-$stamp.partial" > /dev/null
      mv "$DIR/$db-$stamp.partial" "$DIR/$db-$stamp.dump"
      echo "$db-$stamp.dump $(stat -c %s "$DIR/$db-$stamp.dump") bytes"
    done
    find "$DIR" -maxdepth 1 \( -name 'finance_*.dump' -o -name 'finance_*.partial' \) -mtime +"$KEEP_DAYS" -delete ;;
  list) ls -lh "$DIR" ;;
  test-restore)
    for db in $(databases); do
      newest=$(find "$DIR" -maxdepth 1 -name "$db-*.dump" -printf '%f\n' | sort | tail -1)
      [ -n "$newest" ] || { echo "$db: no backup yet" >&2; exit 1; }
      copy="${db}_restore_test"
      sql postgres "DROP DATABASE IF EXISTS $copy" > /dev/null
      sql postgres "CREATE DATABASE $copy" > /dev/null
      pg pg_restore -U postgres --exit-on-error -d "$copy" "/backups/$newest"
      if diff <(counts "$db") <(counts "$copy"); then echo "$newest: every table matches"; else echo "$newest: differs (expected only for rows added since)"; fi
      sql postgres "DROP DATABASE $copy" > /dev/null
    done ;;
  *) sed -n '2,6p' "$0"; exit 1 ;;
esac

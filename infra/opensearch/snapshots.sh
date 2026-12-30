#!/usr/bin/env bash
# Snapshots of the search indexes, as root on the host:
#   ./snapshots.sh setup          the repository and a nightly policy that keeps 7 days
#   ./snapshots.sh now            one snapshot, now
#   ./snapshots.sh list
#   ./snapshots.sh test-restore   restore one index of the newest snapshot under another name, compare, delete it
set -euo pipefail
. /opt/duncit-opensearch/admin/passwords.env
REPO=duncit

os() { # method, path, [body]
  docker exec -i duncit-opensearch curl -fsS --cacert config/certs/ca.pem -K - -X "$1" "https://localhost:9200/$2" \
    -H 'content-type: application/json' ${3:+-d "$3"} <<< "user = \"admin:$ADMIN_PASSWORD\""
}
newest() { os GET "_cat/snapshots/$REPO?h=id,status&s=end_epoch" | awk '$2=="SUCCESS"{id=$1} END{print id}'; }

case "${1:-}" in
  setup)
    os PUT "_snapshot/$REPO" '{"type":"fs","settings":{"location":"/snapshots","compress":true}}'; echo
    os POST "_plugins/_sm/policies/nightly" '{
      "description":"Nightly, kept 7 days","enabled":true,
      "creation":{"schedule":{"cron":{"expression":"30 20 * * *","timezone":"UTC"}},"time_limit":"1h"},
      "deletion":{"schedule":{"cron":{"expression":"30 21 * * *","timezone":"UTC"}},"condition":{"max_age":"7d","min_count":3},"time_limit":"1h"},
      "snapshot_config":{"repository":"duncit","indices":"duncit-*","ignore_unavailable":true,"include_global_state":false}}'; echo ;;
  now) os PUT "_snapshot/$REPO/manual-$(date -u +%Y%m%d%H%M%S)?wait_for_completion=true" '{"indices":"duncit-*","include_global_state":false}'; echo ;;
  list) os GET "_cat/snapshots/$REPO?v&s=end_epoch" ;;
  test-restore)
    snapshot=$(newest); [ -n "$snapshot" ] || { echo "no snapshot yet" >&2; exit 1; }
    index=$(os GET "_cat/indices/duncit-staging-user-v*?h=index" | head -1)
    os POST "_snapshot/$REPO/$snapshot/_restore?wait_for_completion=true" "{\"indices\":\"$index\",\"include_aliases\":false,\"rename_pattern\":\"^duncit-staging-\",\"rename_replacement\":\"restore-test-\"}"; echo
    restored=${index/#duncit-staging-/restore-test-}
    echo "live $(os GET "_cat/count/$index?h=count") restored $(os GET "_cat/count/$restored?h=count")"
    os DELETE "$restored"; echo ;;
  *) sed -n '2,7p' "$0"; exit 1 ;;
esac

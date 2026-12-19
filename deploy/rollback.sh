#!/usr/bin/env bash
# Roll back, or release, the images deploy/redeploy.sh kept before replacing
# each container.
#
#   ACTION=rollback SERVICES='server tech' STACK_DIR=... CONTAINER_PREFIX=... rollback.sh
#     Put every listed service back on the image it ran before this deploy.
#   ACTION=release  SERVICES='server tech' STACK_DIR=...                      rollback.sh
#     The deploy passed its runtime checks: drop the kept images.
#
# Database safety: a rollback swaps container images only and never touches
# data. That is safe because Duncit has no down-migrations: every boot-time
# backfill is additive and idempotent (old code ignores fields it does not
# know), so the previous image runs against the database the new one left.
# A change that is NOT backward compatible with the previous image (renaming
# or dropping a field old code reads) must ship in two deploys, expand then
# contract, or this rollback would bring back code that cannot read the data.
set -euo pipefail

STACK_DIR="${STACK_DIR:-/opt/duncit}"
CONTAINER_PREFIX="${CONTAINER_PREFIX:-duncit-}"
ACTION="${ACTION:-}"
ROLLBACK_DIR="$STACK_DIR/.rollback"
cd "$STACK_DIR"

services="$(echo "${SERVICES:-}" | tr ',' ' ')"
if [ -z "$services" ]; then
  echo ">>> No services given; nothing to $ACTION"
  exit 0
fi

# The commit-tagged images redeploy.sh downloaded. A healthy deploy no longer
# needs the extra tag. A rollback keeps them, so the re-run does not download
# everything again.
if [ "$ACTION" = "release" ]; then
  for record in "$STACK_DIR/.pulled"/*; do
    [ -f "$record" ] || continue
    docker rmi "$(cat "$record")" >/dev/null 2>&1 || true
    rm -f "$record"
  done
fi

failed=0
rolled=()
for s in $services; do
  record="$ROLLBACK_DIR/$s"
  if [ ! -f "$record" ]; then
    echo ">>> $s: no kept image (first deploy of this service, or already released)"
    continue
  fi
  read -r image_ref kept_tag run_id < "$record"
  # Only this deploy's own record is a rollback point. One left by an older
  # run that never finished is stale: restoring it could go back several
  # releases. It is released instead.
  if [ "$ACTION" = "rollback" ] && [ -n "${DEPLOY_RUN_ID:-}" ] && [ "$run_id" != "$DEPLOY_RUN_ID" ]; then
    echo "::warning::$s: the kept image belongs to run $run_id, not this one — not rolling back to it"
    docker rmi "$kept_tag" >/dev/null 2>&1 || true
    rm -f "$record"
    continue
  fi
  case "$ACTION" in
    release)
      docker rmi "$kept_tag" >/dev/null 2>&1 || true
      rm -f "$record"
      echo ">>> $s: released $kept_tag"
      ;;
    rollback)
      echo ">>> $s: rolling back to the image it ran before ($kept_tag)"
      # The container may already be gone (it crashed); removing it is best effort.
      docker rm -f "${CONTAINER_PREFIX}${s}" >/dev/null 2>&1 || true
      if docker tag "$kept_tag" "$image_ref" && docker compose up -d --no-deps --pull never "$s"; then
        rolled+=("$s")
        docker rmi "$kept_tag" >/dev/null 2>&1 || true
        rm -f "$record"
      else
        echo "::error::$s: rollback failed — it needs a person"
        failed=1
      fi
      ;;
    *)
      echo "ACTION must be rollback or release (got '$ACTION')"
      exit 2
      ;;
  esac
done

if [ "$ACTION" = "rollback" ]; then
  echo ">>> Rolled back: ${rolled[*]:-nothing}"
  docker ps --format 'table {{.Names}}\t{{.Status}}' | grep -E "NAMES|${CONTAINER_PREFIX}" || true
fi
exit "$failed"

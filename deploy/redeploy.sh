#!/usr/bin/env bash
# Pull newest images and restart ONLY the services that were rebuilt this run.
#
# The GH Actions deploy job passes the rebuilt set via `SERVICES` (e.g.
# `SERVICES='admin crm'`). Services not in that list are left alone — their
# containers keep running on whatever image they were on, so a failing test
# gate (which skips its build) never bounces a healthy service.
#
# When `SERVICES` is empty or unset, we exit cleanly: no rebuilds = nothing to
# restart. Old containers continue running.
#
# The same script drives BOTH stacks. Defaults target production; the staging
# deploy passes STACK_DIR=/opt/duncit-staging CONTAINER_PREFIX=duncit-staging-
# PORT_OFFSET=100 (staging host ports = production + 100).
#
# RELEASE_TAG is the commit tag the images were pushed under. With it, an image
# this release already downloaded is never downloaded again: a retry, or a
# re-run after a rollback, carries on from the service it stopped at. Docker Hub
# counts every download, and a deploy that started over each time met the same
# limit at the same service forever. Without it (a manual run on the VPS) the
# moving tag is pulled.
set -euo pipefail

STACK_DIR="${STACK_DIR:-/opt/duncit}"
CONTAINER_PREFIX="${CONTAINER_PREFIX:-duncit-}"
PORT_OFFSET="${PORT_OFFSET:-0}"
RELEASE_TAG="${RELEASE_TAG:-}"
cd "$STACK_DIR"

# Infra services (redis + its UI) are external images, never build targets, so
# they are not in SERVICES — ensure they're up on every deploy. `|| true`: an
# older compose file without them must not fail the deploy.
echo ">>> Ensuring infra services (redis, redis-ui) are up..."
docker compose up -d --no-deps redis redis-ui || true
# Its own line: a compose file without it must not stop redis coming up.
docker compose up -d --no-deps redis-queue || true
# The CRM email verifier (Reacher). Its own line for the same reason.
docker compose up -d --no-deps reacher || true
# Duncit Intel's vector index (Qdrant). Its own line for the same reason.
docker compose up -d --no-deps qdrant || true
# The WhatsApp gateway on the Baileys engine: started the first time even when the gateway image
# was not rebuilt this deploy (an image rebuild restarts it below, with open-wa). Optional and
# stateful, like open-wa, so it never fails the deploy.
docker compose up -d --no-deps open-wa-baileys || true

ALL_SERVICES=(server admin mweb website partners-website partners-app ads-portal ads-website native crm open-wa whisper finance tech support website-app legal ai products marketing onboarding hr employee status earnwith challenge developers regional-club-admin venues clubs club-admins hosts pods communications logs analytics ecomm-portal ecomm-store lite localization cms-site targets gig-jobs mcp loyalty tests intel uploads workflows agents engagement learning simulator meeting-worker)
declare -A PORT_OF=(
  [server]=2001 [admin]=2002 [mweb]=2003 [website]=2000
  [partners-website]=2004 [partners-app]=2005 [ads-portal]=2006 [ads-website]=2020 [native]=2022
  [crm]=2007 [open-wa]=2024 [finance]=2008 [tech]=2009
  [support]=2010 [website-app]=2011 [legal]=2012
  [ai]=2013 [products]=2014 [marketing]=2015
  [onboarding]=2016 [hr]=2017 [employee]=2018 [status]=2019
  [earnwith]=2025 [challenge]=2026 [developers]=2027 [regional-club-admin]=2029
  [venues]=2030 [clubs]=2031 [club-admins]=2032 [hosts]=2033 [pods]=2034
  [communications]=2035 [logs]=2036 [analytics]=2037
  [ecomm-portal]=2038 [ecomm-store]=2039
  [lite]=2040 [localization]=2042 [cms-site]=2043
  [targets]=2044 [gig-jobs]=2045 [mcp]=2046 [loyalty]=2047 [tests]=2048 [intel]=2049 [uploads]=2050 [workflows]=2051 [agents]=2052 [engagement]=2053 [learning]=2054
)

requested_raw="${SERVICES:-}"
# Accept comma- or whitespace-separated lists. Normalise to whitespace.
requested="$(echo "$requested_raw" | tr ',' ' ')"

# Validate every requested service against the known set so a typo can't
# accidentally rebuild the whole stack.
#
# WARNING: a service missing from ALL_SERVICES above is IGNORED, not an error —
# so a new portal deploys "successfully", nginx proxies to its port, and nothing
# is listening: a 502 with a green deploy. That is exactly what happened to
# venues/clubs/club-admins/hosts/pods. ADD EVERY NEW SERVICE TO BOTH
# ALL_SERVICES AND PORT_OF, in the same change that adds it to compose.
to_restart=()
for s in $requested; do
  match=""
  for valid in "${ALL_SERVICES[@]}"; do
    if [ "$s" = "$valid" ]; then match="$s"; break; fi
  done
  if [ -z "$match" ]; then
    echo ">>> Unknown service '$s' — ignoring (valid: ${ALL_SERVICES[*]})"
    continue
  fi
  to_restart+=("$match")
done

if [ "${#to_restart[@]}" -eq 0 ]; then
  echo ">>> No services to restart. Leaving running containers untouched:"
  docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
  exit 0
fi


# One image, two containers: the simulator's browser worker and its video renderer.
if printf '%s\n' "${to_restart[@]}" | grep -qx simulator; then
  to_restart+=(simulator-render)
fi
# One image, two containers: the WhatsApp gateway on whatsapp-web.js and on Baileys.
if printf '%s\n' "${to_restart[@]}" | grep -qx open-wa; then
  to_restart+=(open-wa-baileys)
fi
echo ">>> Restarting only: ${to_restart[*]}"

# Read-only disk report, so a full disk is diagnosable from the deploy log.
disk_report() {
  echo ">>> Disk:"
  df -h / /var/lib/docker 2>/dev/null | uniq || true
  docker system df || true
  du -sh /opt/duncit*/app-builds /opt/duncit-mongo /var/lib/docker/containers 2>/dev/null || true
}

# Rollback bookkeeping (see deploy/rollback.sh): one line per service in
# $ROLLBACK_DIR/<service> = "<image ref the container ran> <rollback tag> <deploy run id>".
# The tag carries the stack's prefix because both stacks share one Docker host.
ROLLBACK_DIR="$STACK_DIR/.rollback"
ROLLBACK_TAG="rollback-${CONTAINER_PREFIX%-}"
mkdir -p "$ROLLBACK_DIR"
RUN_ID="${DEPLOY_RUN_ID:-manual-$$}"
save_for_rollback() {
  local service="$1" container="$2" image_id image_ref repo
  # The deploy step is retried; on a retry this container may already run the
  # NEW image. A record this same run wrote is the real previous one — keep it.
  if [ -f "$ROLLBACK_DIR/$service" ] && [ "$(cut -d' ' -f3 "$ROLLBACK_DIR/$service")" = "$RUN_ID" ]; then
    echo ">>> $service: rollback image already kept by this run"
    return 0
  fi
  rm -f "$ROLLBACK_DIR/$service"
  image_id="$(docker inspect --format '{{.Image}}' "$container" 2>/dev/null || true)"
  image_ref="$(docker inspect --format '{{.Config.Image}}' "$container" 2>/dev/null || true)"
  if [ -z "$image_id" ] || [ -z "$image_ref" ]; then
    echo ">>> $service: no running container, nothing to keep for rollback"
    return 0
  fi
  repo="${image_ref%:*}"
  if docker tag "$image_id" "$repo:$ROLLBACK_TAG"; then
    echo "$image_ref $repo:$ROLLBACK_TAG $RUN_ID" > "$ROLLBACK_DIR/$service"
    echo ">>> $service: kept $image_ref as $repo:$ROLLBACK_TAG for rollback"
  else
    echo "::warning::$service: could not keep its image for rollback"
  fi
}

# One line per service in $PULLED_DIR/<service>: the commit-tagged image this
# release downloaded. The tag keeps the image through the prunes below and
# through a rollback; rollback.sh drops it once the deploy is judged healthy.
PULLED_DIR="$STACK_DIR/.pulled"
mkdir -p "$PULLED_DIR"

# Images another release downloaded and never put live are dead weight.
drop_stale_pulls() {
  local record tagged
  for record in "$PULLED_DIR"/*; do
    [ -f "$record" ] || continue
    tagged="$(cat "$record")"
    if [ "${tagged##*:}" != "$RELEASE_TAG" ]; then
      docker rmi "$tagged" >/dev/null 2>&1 || true
      rm -f "$record"
    fi
  done
}

# The image compose runs a service on, e.g. me/duncit-tech:staging. Read to the
# end on purpose: leaving early would break the pipe and fail the script.
image_of() {
  docker compose config "$1" | awk -v key="  $1:" '
    $0 == key { inside = 1; next }
    inside && /^  [^ ]/ { inside = 0 }
    inside && /^    image: / && !found { found = $2 }
    END { print found }'
}

# Put this release's image of a service behind the tag compose runs.
pull_service() {
  local service="$1" ref tagged
  if [ -z "$RELEASE_TAG" ]; then
    docker compose pull "$service"
    return
  fi
  ref="$(image_of "$service")"
  if [ -z "$ref" ]; then
    echo "::error::$service: compose names no image for it"
    return 1
  fi
  tagged="${ref%:*}:$RELEASE_TAG"
  if docker image inspect "$tagged" >/dev/null 2>&1; then
    echo ">>> $service: $tagged is already here, not downloading it again"
  else
    docker pull "$tagged" || return 1
  fi
  echo "$tagged" > "$PULLED_DIR/$service"
  docker tag "$tagged" "$ref"
}

# One line per service in $STARTED_DIR/<service>: the deploy run that put it
# live. The workflow gives this script 12 minutes and then starts it again; with
# most services rebuilt that is too short, and each retry used to restart
# everything the one before had already finished.
STARTED_DIR="$STACK_DIR/.started"
mkdir -p "$STARTED_DIR"
started_by_this_run() {
  [ -f "$STARTED_DIR/$1" ] && [ "$(cat "$STARTED_DIR/$1")" = "$RUN_ID" ] \
    && [ "$(docker inspect --format '{{.State.Running}}' "${CONTAINER_PREFIX}$1" 2>/dev/null)" = "true" ]
}

# Both stacks pull a MOVING tag (:latest / :staging); every image is also kept
# in the registry under its commit tag, so an untagged image here is never the
# only copy. A failed or partial deploy leaves such images behind; drop them
# before pulling more. Images any container uses are never removed.
drop_stale_pulls
docker image prune -f
disk_report

# For each changed service: pull its image, stop + remove the named container
# (releasing its host port), start fresh, then drop the image it replaced.
# One service at a time: pulling all of them first needed room for every new
# image beside every old one — a 41-image deploy failed with "no space left on
# device" (run 38942788492). A pull failure still stops before that service is
# touched; services restarted before it keep their new, healthy image.
for s in "${to_restart[@]}"; do
  if started_by_this_run "$s"; then
    echo ">>> $s: this run has already started it, leaving it alone"
    continue
  fi
  echo ">>> Pulling $s..."
  if ! pull_service "$s"; then
    disk_report
    exit 1
  fi

  cname="${CONTAINER_PREFIX}${s}"
  port="${PORT_OF[$s]:-}"
  if [ -n "$port" ]; then port=$((port + PORT_OFFSET)); fi

  # Keep the image this container runs under a rollback tag before replacing
  # it, so deploy/rollback.sh can bring it back if the post-deploy runtime
  # checks fail. Tagged, it survives the prunes below; rollback.sh drops the
  # tag once the deploy is judged healthy, so only one spare image per
  # restarted service exists, and only for the length of the checks.
  save_for_rollback "$s" "$cname"

  if docker ps -a --format '{{.Names}}' | grep -qx "$cname"; then
    # The API is asked to stop first, so queue jobs in flight finish instead of
    # being cut in half. The other containers hold no such work.
    if [ "$s" = server ]; then docker stop -t 30 "$cname" || true; fi
    echo ">>> Removing existing $cname"
    docker rm -f "$cname" || true
  fi

  # Belt-and-braces: another container might still be holding the host port
  # (e.g. an aborted previous deploy left an orphan). Free it.
  if [ -n "$port" ]; then
    ids="$(docker ps -aq --filter "publish=${port}" || true)"
    if [ -n "$ids" ]; then
      echo ">>> Removing container(s) still publishing port ${port}: ${ids}"
      docker rm -f $ids || true
    fi
    for i in {1..30}; do
      if ! ss -H -ltn "sport = :${port}" 2>/dev/null | grep -q .; then break; fi
      if [ "$i" -eq 30 ]; then
        echo ">>> Port ${port} is still allocated after cleanup"
        ss -ltnp "sport = :${port}" || true
        exit 1
      fi
      sleep 1
    done
  fi

  echo ">>> Starting $s"
  docker compose up -d --no-deps "$s"
  echo "$RUN_ID" > "$STARTED_DIR/$s"
  docker image prune -f >/dev/null
done

echo ">>> Waiting for restarted containers to settle..."
for i in {1..30}; do
  names_pattern="$(IFS='|'; echo "${to_restart[*]}")"
  if docker ps --format '{{.Names}} {{.Status}}' \
      | grep -E "${CONTAINER_PREFIX}(${names_pattern})" \
      | grep -vq 'Restarting\|Created'; then
    break
  fi
  sleep 2
done

docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'

echo ">>> Pruning unused images..."
docker image prune -f


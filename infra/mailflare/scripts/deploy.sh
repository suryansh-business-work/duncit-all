#!/usr/bin/env bash
# Deploy or update Mailflare from its GitHub repo. Run on the server as root.
#   /opt/mailflare/scripts/deploy.sh latest     -> newest vX.Y.Z release tag
#   /opt/mailflare/scripts/deploy.sh current    -> keep the live version, apply compose/env changes
#   /opt/mailflare/scripts/deploy.sh v0.6.0     -> a given tag, branch or commit
# Steps: fetch the repo, build the image (the old container keeps serving),
# snapshot ./data, switch, wait for healthy. If the new version is not healthy,
# restore the snapshot (migrations only move forward) and start the previous image.
set -euo pipefail

ROOT=/opt/mailflare
REPO=https://github.com/hieunc229/mailflare
HEALTH_WAIT=180
KEEP_IMAGES=3
KEEP_SNAPSHOTS=10

cd "$ROOT"
umask 077
[ -f mailflare.env ] || { echo "missing $ROOT/mailflare.env (see mailflare.env.example)" >&2; exit 1; }
[ -d src/.git ] || git clone --quiet "$REPO" src
git -C src fetch --quiet --tags --prune origin

PREV=$(sed -n 's/^MAILFLARE_REF=//p' .env 2>/dev/null || true)
REF="${1:-latest}"
case "$REF" in
  latest) REF=$(git -C src tag --list 'v[0-9]*' --sort=-v:refname | head -1) ;;
  current) [ -n "$PREV" ] || { echo "nothing deployed yet; pass a tag" >&2; exit 1; }; REF=$PREV ;;
esac
SHA=$(git -C src rev-parse --verify --quiet "${REF}^{commit}" || git -C src rev-parse --verify "origin/${REF}^{commit}")
SHORT=${SHA:0:12}

if [ "$PREV" = "$SHORT" ] && docker compose ps --status running -q mailflare | grep -q .; then
  docker compose up -d mailflare
  echo "already on $REF ($SHORT); compose/env changes applied"; exit 0
fi

echo "building $REF ($SHORT); live version: ${PREV:-none}"
git -C src checkout --quiet --detach "$SHA"
MAILFLARE_REF=$SHORT docker compose build --pull

mkdir -p data backups
chown 1000:1000 data
SNAP=""
if [ -n "$PREV" ]; then
  docker compose stop mailflare
  SNAP="backups/data-$(date -u +%Y%m%dT%H%M%SZ)-$PREV.tgz"
  tar czf "$SNAP" data
  echo "snapshot: $SNAP"
fi

echo "MAILFLARE_REF=$SHORT" > .env
docker compose up -d mailflare

healthy=""
for _ in $(seq 1 $((HEALTH_WAIT / 5))); do
  state=$(docker inspect -f '{{.State.Health.Status}}' duncit-mailflare 2>/dev/null || echo missing)
  [ "$state" = healthy ] && { healthy=1; break; }
  sleep 5
done

if [ -z "$healthy" ]; then
  echo "NOT healthy after ${HEALTH_WAIT}s; last log lines:" >&2
  docker compose logs --tail 40 mailflare >&2 || true
  if [ -n "$PREV" ]; then
    echo "rolling back to $PREV" >&2
    docker compose stop mailflare
    rm -rf data && tar xzf "$SNAP"
    echo "MAILFLARE_REF=$PREV" > .env
    git -C src checkout --quiet --detach "$PREV"
    docker compose up -d mailflare
  fi
  exit 1
fi

echo "$REF ($SHORT) is live and healthy"

# Housekeeping: keep the newest images and data snapshots only.
docker images duncit-mailflare --format '{{.Tag}}' | grep -vx "$SHORT" | tail -n +"$KEEP_IMAGES" \
  | xargs -r -I{} docker rmi "duncit-mailflare:{}" >/dev/null || true
find backups -maxdepth 1 -name 'data-*.tgz' -printf '%T@ %p\n' | sort -rn \
  | tail -n +$((KEEP_SNAPSHOTS + 1)) | cut -d' ' -f2- | xargs -r rm -f

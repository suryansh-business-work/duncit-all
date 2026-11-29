#!/usr/bin/env bash
# Runs on the NEW server. Moves Exyconn off Atlas onto its own self-hosted
# MongoDB (/opt/exyconn-mongo), kept apart from Duncit's: own data dir, own root
# and app users. Same shape as infra/mongo (mongo 8.0, single-node replica set
# rs0, loopback-only port) and, like it, it joins the stack's default network so
# the Exyconn compose file needs no change: the services reach `exyconn-mongo`.
#
#   exyconn-mongo.sh install          idempotent: files, container, rs0, app user
#   exyconn-mongo.sh import prepare   trial copy Atlas -> here while Atlas is live
#   exyconn-mongo.sh import cutover   final copy after Exyconn stopped on the old
#                                     host; counts must match exactly
#
# The dump runs ON THE OLD HOST (Atlas already admits its IP) and streams over
# SSH straight into mongorestore here, so no archive lands on either disk.
# `import` also points /opt/exyconn/.env at the new database; the GitHub secret
# MONGODB_URI of exyconn-all must be set to secrets/app.uri at cutover, or the
# next deploy writes the Atlas URI back.
#
# Env: OLD_HOST (import only).
set -euo pipefail

CMD="${1:?usage: exyconn-mongo.sh install | import prepare|cutover}"
DIR=/opt/exyconn-mongo
EXYCONN_DIR=/opt/exyconn
CONTAINER=exyconn-mongo
# Every Exyconn database moves (Atlas' sample_mflix too); only the
# server-managed ones stay, the new mongod has its own.
SKIP_DBS='admin local config'

log() { printf '\n>>> %s\n' "$*"; }

as_root_mongosh() {
  docker exec -i "${CONTAINER}" sh -c \
    'mongosh --quiet -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin "$@"' _ "$@"
}

write_compose() {
  cat > "${DIR}/docker-compose.yml" <<'EOF'
# Self-hosted MongoDB for Exyconn — written by infra/terraform/scripts/exyconn-mongo.sh.
name: exyconn-mongo

services:
  mongo:
    image: mongo:8.0
    container_name: exyconn-mongo
    restart: unless-stopped
    command: ["--replSet", "rs0", "--keyFile", "/etc/mongo/keyfile", "--bind_ip_all", "--wiredTigerCacheSizeGB", "1"]
    # One WiredTiger file per collection and index (~300 collections); the
    # container default of 1024 handles runs out mid-restore.
    ulimits:
      nofile: { soft: 64000, hard: 64000 }
    env_file:
      - /opt/exyconn-mongo/mongo.env
    ports:
      # Loopback only — reach it through an SSH tunnel, never publicly.
      - "127.0.0.1:27018:27017"
    volumes:
      - /opt/exyconn-mongo/data:/data/db
      - /opt/exyconn-mongo/keyfile:/etc/mongo/keyfile:ro
      - /opt/exyconn-mongo/dumps:/dumps
    healthcheck:
      test: ["CMD", "mongosh", "--quiet", "--eval", "db.adminCommand('ping').ok"]
      interval: 30s
      timeout: 10s
      retries: 5
      start_period: 30s
    networks:
      - exyconn

networks:
  # Created by the Exyconn compose project (install runs `compose create` first).
  exyconn:
    external: true
    name: exyconn_default
EOF
}

wait_healthy() {
  for _ in $(seq 1 60); do
    [ "$(docker inspect -f '{{.State.Health.Status}}' "${CONTAINER}" 2>/dev/null)" = "healthy" ] && return 0
    sleep 3
  done
  echo "${CONTAINER} did not become healthy" >&2
  return 1
}

do_install() {
  log "Files (${DIR})"
  install -d -m 700 "${DIR}/secrets"
  install -d "${DIR}/data" "${DIR}/dumps"
  if [ ! -f "${DIR}/keyfile" ]; then
    openssl rand -base64 756 > "${DIR}/keyfile"
  fi
  if [ ! -f "${DIR}/mongo.env" ]; then
    printf 'MONGO_INITDB_ROOT_USERNAME=root\nMONGO_INITDB_ROOT_PASSWORD=%s\n' "$(openssl rand -hex 24)" > "${DIR}/mongo.env"
  fi
  if [ ! -f "${DIR}/secrets/app.pw" ]; then
    openssl rand -hex 24 > "${DIR}/secrets/app.pw"
  fi
  # Hex passwords: nothing in them needs URI escaping.
  printf 'mongodb://exyconn_app:%s@exyconn-mongo:27017/?authSource=admin&replicaSet=rs0\n' \
    "$(cat "${DIR}/secrets/app.pw")" > "${DIR}/secrets/app.uri"
  chown 999:999 "${DIR}/keyfile" "${DIR}/data" "${DIR}/dumps"
  chmod 400 "${DIR}/keyfile"
  chmod 600 "${DIR}/mongo.env" "${DIR}/secrets/app.pw" "${DIR}/secrets/app.uri"
  write_compose

  log "Exyconn network (compose create: containers created, none started)"
  (cd "${EXYCONN_DIR}" && docker compose -f docker-compose.prod.yml create --quiet-pull >/dev/null)

  log "mongod"
  (cd "${DIR}" && docker compose up -d)
  wait_healthy

  log "Replica set rs0"
  as_root_mongosh --eval '
    try { rs.status().ok } catch (e) {
      rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "exyconn-mongo:27017" }] });
    }'
  for _ in $(seq 1 30); do
    [ "$(as_root_mongosh --eval 'db.hello().isWritablePrimary')" = "true" ] && break
    sleep 2
  done

  log "App user exyconn_app (readWrite on test, exyconn-track, tinacms)"
  docker exec -i -e APP_PW="$(cat "${DIR}/secrets/app.pw")" "${CONTAINER}" sh -c \
    'mongosh --quiet -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --eval "
      const roles = [\"test\", \"exyconn-track\", \"tinacms\"].map(d => ({ role: \"readWrite\", db: d }));
      const admin = db.getSiblingDB(\"admin\");
      if (admin.getUser(\"exyconn_app\")) admin.updateUser(\"exyconn_app\", { pwd: process.env.APP_PW, roles });
      else admin.createUser({ user: \"exyconn_app\", pwd: process.env.APP_PW, roles });
      print(\"exyconn_app ready\");"'
}

# counts_js — prints "db.collection count" for every collection outside SKIP_DBS.
counts_js() {
  cat <<EOF
const skip = "${SKIP_DBS}".split(" ");
db.adminCommand({ listDatabases: 1, nameOnly: true }).databases
  .map(d => d.name).filter(n => !skip.includes(n)).sort()
  .forEach(n => {
    const d = db.getSiblingDB(n);
    d.getCollectionInfos({ type: "collection" }).map(c => c.name)
      .filter(c => !c.startsWith("system.")).sort()
      .forEach(c => print(n + "." + c + " " + d.getCollection(c).countDocuments({})));
  });
EOF
}

# on_atlas <tool command> — runs a mongo:8.0 tool ON THE OLD HOST against
# Atlas. The Atlas URI never leaves the old host: it is read from its .env
# there and handed to the tool as $URI. stdin/stdout pass through. The .env
# value is quoted, so quotes (and any CR) are stripped: \042 " \047 ' \015 CR.
on_atlas() {
  "${SSH_OLD[@]}" "URI=\$(grep -E '^MONGODB_URI=' ${EXYCONN_DIR}/.env | head -1 | cut -d= -f2- | tr -d '\042\047\015');
    docker run --rm -i --network host -e URI=\"\$URI\" mongo:8.0 sh -c '$1'"
}

# mongosh_file_here / mongosh_file_atlas — run the script on stdin as a file:
# mongosh reading a script from stdin echoes prompts into the output.
mongosh_file_here() {
  docker exec -i "${CONTAINER}" sh -c \
    'cat > /tmp/script.js && mongosh --quiet -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin /tmp/script.js'
}
mongosh_file_atlas() {
  on_atlas 'cat > /tmp/script.js && mongosh --quiet "$URI" /tmp/script.js'
}

do_import() {
  local mode="${1:?import needs prepare|cutover}"
  local old_host="${OLD_HOST:?OLD_HOST is required}"
  SSH_OLD=(ssh -i /root/.ssh/duncit_migration -o BatchMode=yes -o StrictHostKeyChecking=accept-new "root@${old_host}")

  local dbs db
  dbs="$(mongosh_file_atlas <<EOF
const skip = "${SKIP_DBS}".split(" ");
db.adminCommand({ listDatabases: 1, nameOnly: true }).databases
  .map(d => d.name).filter(n => !skip.includes(n)).sort().forEach(n => print(n));
EOF
)"
  [ -n "${dbs}" ] || { echo "No databases listed on Atlas" >&2; return 1; }

  # One stream per database: mongodump has no namespace filter for a whole
  # cluster, and an Atlas app user may not list admin's collections.
  for db in ${dbs}; do
    log "Dump ${db} on the old host -> restore here (${mode})"
    on_atlas "mongodump --quiet --uri=\"\$URI\" --db=${db} --archive --gzip" \
      | docker exec -i "${CONTAINER}" sh -c \
        'mongorestore --quiet -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --archive --gzip --drop --nsInclude="$1.*"' _ "${db}"
  done

  log "Document counts: Atlas vs here"
  local js atlas here
  js="$(counts_js)"
  atlas="$(mongosh_file_atlas <<<"${js}")"
  here="$(mongosh_file_here <<<"${js}")"
  echo "collections: Atlas $(grep -c . <<<"${atlas}"), here $(grep -c . <<<"${here}")"
  if ! diff <(echo "${atlas}") <(echo "${here}"); then
    if [ "${mode}" = "cutover" ]; then
      echo "Counts differ with Exyconn stopped — not switching to the new database" >&2
      return 1
    fi
    echo "--- counts differ: expected while Atlas is still live (prepare)"
  else
    echo "counts match"
  fi

  log "Point ${EXYCONN_DIR}/.env at the new database"
  local uri
  uri="$(tr -d '\n' < "${DIR}/secrets/app.uri")"
  # Rebuilt, not sed-substituted: the URI's `&` means "the whole match" in a
  # sed replacement and once mangled the line into the old Atlas URI.
  { grep -v '^MONGODB_URI=' "${EXYCONN_DIR}/.env" || true; printf 'MONGODB_URI=%s\n' "${uri}"; } \
    > "${EXYCONN_DIR}/.env.new"
  chmod 600 "${EXYCONN_DIR}/.env.new"
  mv "${EXYCONN_DIR}/.env.new" "${EXYCONN_DIR}/.env"
}

case "${CMD}" in
  install) do_install ;;
  import) do_import "${2:-}" ;;
  *) echo "usage: exyconn-mongo.sh install | import prepare|cutover" >&2; exit 2 ;;
esac

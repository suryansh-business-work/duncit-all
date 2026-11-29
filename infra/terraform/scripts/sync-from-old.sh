#!/usr/bin/env bash
# Runs on the NEW server and pulls every piece of Duncit and Exyconn state that
# lives only on the old server. rsync moves only what changed, so the cutover's
# second run is a short delta taken after the stateful services were stopped.
# Exyconn's database is on Atlas, so only its stack files move.
#
# Env (set by infra/terraform/server):
#   OLD_HOST       old server IP
#   NEW_HOST       this server's public IP (coturn binds to it)
#   COPY_VOLUMES   "1" at cutover: also copy SonarQube's docker volumes, which
#                  is only consistent once SonarQube is stopped on the old host
#
# Deliberately NOT copied:
#   (every database IS copied: Mongo, Qdrant, both Redis data dirs, SonarQube)
#   - SignOz's docker volumes: telemetry restarts fresh (history stays on the
#     old host until it is decommissioned; errors/warnings are also in Mongo)
set -euo pipefail

OLD_HOST="${OLD_HOST:?OLD_HOST is required}"
NEW_HOST="${NEW_HOST:?NEW_HOST is required}"
COPY_VOLUMES="${COPY_VOLUMES:-0}"

KEY=/root/.ssh/duncit_migration
SSH_CMD="ssh -i ${KEY} -o BatchMode=yes -o StrictHostKeyChecking=accept-new"
OLD="root@${OLD_HOST}"
# Throwaway image for streaming volumes; GNU tar keeps numeric owners exact.
TAR_IMAGE=debian:bookworm-slim

log() { printf '\n>>> %s\n' "$*"; }
on_old() { ${SSH_CMD} "${OLD}" "$@"; }

# pull <remote path> <local path> [extra rsync args]
# A path missing on the old host is reported and skipped, never fatal: not every
# host has every optional file (e.g. the SignOz ingestion-key snippet).
pull() {
  local src="$1" dst="$2"
  shift 2
  if ! on_old test -e "${src}"; then
    echo "--- not on old server, skipped: ${src}"
    return 0
  fi
  install -d "$(dirname "${dst}")"
  local rc=0
  rsync -aH --delete -e "${SSH_CMD}" "$@" "${OLD}:${src}" "${dst}" || rc=$?
  # 24 = files vanished mid-copy: normal while the source is live (mongod's
  # temp files during prepare). The cutover copy runs with it stopped.
  if [ "${rc}" -eq 24 ]; then
    echo "--- files vanished during the live copy of ${src} (fine before cutover)"
  elif [ "${rc}" -ne 0 ]; then
    return "${rc}"
  fi
}

# copy_volumes <compose project> — recreate each volume with its compose labels
# (so compose adopts it) and stream its contents across.
copy_volumes() {
  local project="$1" vol labels
  for vol in $(on_old docker volume ls -q --filter "label=com.docker.compose.project=${project}"); do
    log "Volume ${vol}"
    if ! docker volume inspect "${vol}" >/dev/null 2>&1; then
      # Single-quoted for the REMOTE shell, so it never expands $k / $v.
      labels="$(on_old "docker volume inspect --format '{{range \$k, \$v := .Labels}}--label {{\$k}}={{\$v}} {{end}}' ${vol}")"
      # shellcheck disable=SC2086 # labels is a flag list on purpose
      docker volume create ${labels} "${vol}" >/dev/null
    fi
    on_old "docker run --rm -v ${vol}:/from:ro ${TAR_IMAGE} tar --numeric-owner -C /from -cf - ." \
      | docker run --rm -i -v "${vol}:/to" "${TAR_IMAGE}" \
          sh -c 'find /to -mindepth 1 -delete && tar --numeric-owner -C /to -xf -'
  done
}

log "Duncit stack directories (compose, env files, app builds, backups, WhatsApp sessions)"
for stack in duncit duncit-staging; do
  # Container-owned files: keep numeric uids, they have no user on the host.
  pull "/opt/${stack}/" "/opt/${stack}/" --numeric-ids
done

# Both stacks' databases. The live (prepare) copy of a running mongod is fuzzy;
# the cutover delta runs after stop-stateful.sh stopped it, so that one is exact.
log "MongoDB (/opt/duncit-mongo: data, keyfile, credentials)"
pull /opt/duncit-mongo/ /opt/duncit-mongo/ --numeric-ids

log "SonarQube and SignOz stack directories"
pull /opt/sonarqube/ /opt/sonarqube/ --numeric-ids
pull /opt/signoz/ /opt/signoz/ --numeric-ids

log "Exyconn stack (compose, .env, meet-bot profile, backup status, deploy scripts)"
for dir in exyconn exyconn-meet-bot exyconn-backup-status exyconn-deploy; do
  pull "/opt/${dir}/" "/opt/${dir}/" --numeric-ids
done
# Its compose hands the host's public IP to the website server.
if [ -f /opt/exyconn/.env ]; then
  sed -i "s/${OLD_HOST//./\\.}/${NEW_HOST}/g" /opt/exyconn/.env
fi

# The old host is deleted after the move, so whatever no stack runs any more
# is kept as an archive (never started): the retired pm2 portal API, the IoT
# broker certificates and the 2026-11-29 cleanup backup.
log "Archive of retired state (/root/old-host-archive)"
for dir in /opt/exyconn-portal /opt/infinity /root/cleanup-backup-2026-11-29; do
  pull "${dir}/" "/root/old-host-archive${dir}/" --numeric-ids
done
pull /root/.pm2/dump.pm2 /root/old-host-archive/root/.pm2/dump.pm2

log "Static web roots (maintenance and error pages)"
pull /var/www/ /var/www/

log "Host cron jobs (Docker image/build-cache pruning)"
for f in $(on_old 'ls -1 /etc/cron.d/docker-* 2>/dev/null'); do
  pull "${f}" "${f}"
done

log "TLS certificates (the whole lineage, so HTTPS works before DNS moves)"
pull /etc/letsencrypt/ /etc/letsencrypt/

log "nginx: main config, snippets and every enabled site (Duncit + Exyconn)"
# nginx.conf carries server_names_hash_* sizes the long Duncit/Exyconn host
# lists need; the snippets are Exyconn's rate limits and headers.
pull /etc/nginx/nginx.conf /etc/nginx/nginx.conf
pull /etc/nginx/snippets/ /etc/nginx/snippets/
for site in $(on_old 'ls -1 /etc/nginx/sites-enabled'); do
  # The certbot-patched copy (with its 443 listeners), not the repo copy.
  pull "/etc/nginx/sites-available/${site}" "/etc/nginx/sites-available/${site}"
  ln -sf "/etc/nginx/sites-available/${site}" "/etc/nginx/sites-enabled/${site}"
done
rm -f /etc/nginx/sites-enabled/default
for f in $(on_old 'ls -1 /etc/nginx/.htpasswd-* /etc/nginx/signoz-otlp-auth*.conf 2>/dev/null'); do
  pull "${f}" "${f}"
done
nginx -t
systemctl reload nginx

log "coturn (config, credentials, certificate copy)"
pull /etc/turnserver.conf /etc/turnserver.conf
pull /etc/default/coturn /etc/default/coturn
pull /root/.turn-credentials /root/.turn-credentials
pull /etc/coturn/ /etc/coturn/
# The relay binds to the public IP, so the old address must become the new one.
sed -i "s/${OLD_HOST//./\\.}/${NEW_HOST}/g" /etc/turnserver.conf
if [ -d /etc/coturn ]; then
  # By name, not uid: the turnserver uid differs between hosts.
  chown -R turnserver:turnserver /etc/coturn
fi
systemctl enable coturn
systemctl restart coturn

log "Docker Hub login (private images)"
pull /root/.docker/config.json /root/.docker/config.json

log "Authorized SSH keys (GitHub Actions deploy key included)"
{
  cat /root/.ssh/authorized_keys 2>/dev/null || true
  # `|| true`: grep exits 1 when the migration key is the only line.
  on_old cat /root/.ssh/authorized_keys | grep -v ' duncit-migration$' || true
} | awk 'NF && !seen[$0]++' > /root/.ssh/authorized_keys.new
install -m 600 /root/.ssh/authorized_keys.new /root/.ssh/authorized_keys
rm -f /root/.ssh/authorized_keys.new

if [ "${COPY_VOLUMES}" = "1" ]; then
  log "SonarQube data volumes"
  docker pull -q "${TAR_IMAGE}" >/dev/null
  on_old docker pull -q "${TAR_IMAGE}" >/dev/null
  copy_volumes sonarqube
fi

log "Sync done"

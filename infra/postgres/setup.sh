#!/usr/bin/env bash
# Prepares PostgreSQL on the host, as root from this folder:
#   ./setup.sh host       folders, the superuser password, the web login
#   ./setup.sh database   the database of this environment, its three roles and its env files
# Every secret is made here and stays here; none is printed. Safe to run again:
# it only makes what is missing and puts the grants back.
set -euo pipefail
umask 077
cd "$(dirname "$(realpath "$0")")"
# Which environment this is; without the file it is staging.
[ ! -f .env ] || . ./.env

STACK=${PG_STACK:-staging}
NAME=${PG_NAME:-duncit-postgres}
ROOT=${PG_ROOT:-/opt/duncit-postgres}
BACKUPS="$ROOT-backups"
# Where the app server's own env files are.
APP=${PG_APP:-/opt/duncit-staging}
PORT=${PG_PORT:-5432}
SECRETS="$ROOT/admin/passwords.env"
WEB_LOGIN="$ROOT/admin/web-login.txt"
HTPASSWD=/etc/nginx/sql.duncit.com.htpasswd
# The image runs as this user.
OWNER=999:999

remember() { # name -> its password, made once
  grep -q "^$1=" "$SECRETS" 2>/dev/null || echo "$1=$(openssl rand -hex 24)" >> "$SECRETS"
  sed -n "s/^$1=//p" "$SECRETS"
}

host() {
  mkdir -p "$ROOT"/{data,admin} "$BACKUPS"
  chown "$OWNER" "$ROOT/data" "$BACKUPS"
  chmod 755 "$ROOT"
  echo "POSTGRES_PASSWORD=$(remember SUPERUSER_PASSWORD)" > "$ROOT/postgres.env"
  # Both web addresses have one login, and staging's folder keeps it.
  [ "$STACK" != staging ] || web_login
  echo "Ready. Next: docker compose up -d postgres, then ./setup.sh database"
}

web_login() {
  local web
  web=$(remember WEB_PASSWORD)
  printf 'https://sql.duncit.com\nuser: duncit\npassword: %s\n' "$web" > "$WEB_LOGIN"
  printf 'duncit:%s\n' "$(printf '%s' "$web" | openssl passwd -6 -stdin)" > "$HTPASSWD"
  chown root:www-data "$HTPASSWD" && chmod 640 "$HTPASSWD"
}

database() {
  local db="finance_$STACK" owner app viewer
  owner=$(remember "${STACK^^}_OWNER_PASSWORD")
  app=$(remember "${STACK^^}_APP_PASSWORD")
  viewer=$(remember "${STACK^^}_VIEWER_PASSWORD")

  # The passwords go in on stdin, so they are never in a process list.
  { printf "\\\\set db '%s'\n\\\\set owner_password '%s'\n\\\\set app_password '%s'\n\\\\set viewer_password '%s'\n" "$db" "$owner" "$app" "$viewer"; cat roles.sql; } |
    docker exec -i "$NAME" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres

  # What the app server reads: one connection to change tables, one for everyday work.
  printf 'POSTGRES_URL=postgres://%s_app:%s@%s:5432/%s\nPOSTGRES_MIGRATE_URL=postgres://%s_owner:%s@%s:5432/%s\n' \
    "$db" "$app" "$NAME" "$db" "$db" "$owner" "$NAME" "$db" > "$APP/postgres.env"
  printf 'PGWEB_DATABASE_URL=postgres://%s_viewer:%s@%s:5432/%s?sslmode=disable\n' "$db" "$viewer" "$NAME" "$db" > "$ROOT/view-$STACK.env"
  # For a person with a desktop client, through an SSH tunnel.
  printf 'read only:  postgres://%s_viewer:%s@127.0.0.1:%s/%s\nread/write: postgres://%s_app:%s@127.0.0.1:%s/%s\n' \
    "$db" "$viewer" "$PORT" "$db" "$db" "$app" "$PORT" "$db" > "$ROOT/admin/connection-$STACK.txt"
  echo "Ready. Next: docker compose up -d view"
}

case "${1:-}" in
  host) host ;;
  database) database ;;
  *) sed -n '2,6p' "$0"; exit 1 ;;
esac

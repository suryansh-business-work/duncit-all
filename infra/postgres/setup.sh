#!/usr/bin/env bash
# Prepares PostgreSQL on the host, as root from this folder:
#   ./setup.sh host       folders, the superuser password, the web login
#   ./setup.sh staging    the staging database, its three roles and its env files
# Every secret is made here and stays here; none is printed. Safe to run again:
# it only makes what is missing and puts the grants back.
set -euo pipefail
umask 077

ROOT=/opt/duncit-postgres
BACKUPS=/opt/duncit-postgres-backups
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

  local web
  web=$(remember WEB_PASSWORD)
  printf 'https://sql.duncit.com\nuser: duncit\npassword: %s\n' "$web" > "$WEB_LOGIN"
  printf 'duncit:%s\n' "$(printf '%s' "$web" | openssl passwd -6 -stdin)" > "$HTPASSWD"
  chown root:www-data "$HTPASSWD" && chmod 640 "$HTPASSWD"
  echo "Ready. Next: docker compose up -d postgres, then ./setup.sh staging"
}

stack() { # staging
  local db="finance_$1" owner app viewer
  owner=$(remember "${1^^}_OWNER_PASSWORD")
  app=$(remember "${1^^}_APP_PASSWORD")
  viewer=$(remember "${1^^}_VIEWER_PASSWORD")

  # The passwords go in on stdin, so they are never in a process list.
  { printf "\\\\set db '%s'\n\\\\set owner_password '%s'\n\\\\set app_password '%s'\n\\\\set viewer_password '%s'\n" "$db" "$owner" "$app" "$viewer"; cat roles.sql; } |
    docker exec -i duncit-postgres psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres

  # What the app server reads: one connection to change tables, one for everyday work.
  printf 'POSTGRES_URL=postgres://%s_app:%s@duncit-postgres:5432/%s\nPOSTGRES_MIGRATE_URL=postgres://%s_owner:%s@duncit-postgres:5432/%s\n' \
    "$db" "$app" "$db" "$db" "$owner" "$db" > "/opt/duncit-$1/postgres.env"
  printf 'PGWEB_DATABASE_URL=postgres://%s_viewer:%s@duncit-postgres:5432/%s?sslmode=disable\n' "$db" "$viewer" "$db" > "$ROOT/view-$1.env"
  # For a person with a desktop client, through an SSH tunnel to 127.0.0.1:5432.
  printf 'read only:  postgres://%s_viewer:%s@127.0.0.1:5432/%s\nread/write: postgres://%s_app:%s@127.0.0.1:5432/%s\n' \
    "$db" "$viewer" "$db" "$db" "$app" "$db" > "$ROOT/admin/connection-$1.txt"
  echo "Ready. Next: docker compose up -d view-$1"
}

case "${1:-}" in
  host) host ;;
  staging) stack "$1" ;;
  *) sed -n '2,6p' "$0"; exit 1 ;;
esac

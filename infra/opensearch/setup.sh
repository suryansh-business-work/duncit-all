#!/usr/bin/env bash
# Prepares /opt/duncit-opensearch on the host: certificates, users and the env file
# the staging server reads. Every secret is made here and stays here. Safe to run
# again: it only makes what is missing. Run as root from this folder:
#   ./setup.sh
set -euo pipefail
umask 077

ROOT=/opt/duncit-opensearch
SNAPSHOTS=/opt/duncit-opensearch-snapshots
STAGING_ENV=/opt/duncit-staging/opensearch.env
IMAGE=duncit-opensearch:3.10.1-icu
# The image runs as this user.
OWNER=1000:1000

secret() { openssl rand -hex 24; }
hash_of() { PW="$1" docker run --rm -e PW --entrypoint bash "$IMAGE" -c 'plugins/opensearch-security/tools/hash.sh -env PW' 2>/dev/null | grep '^\$2' ; }

mkdir -p "$ROOT"/{data,certs,security} "$SNAPSHOTS"
docker image inspect "$IMAGE" >/dev/null 2>&1 || docker compose build opensearch

if [ ! -f "$ROOT/certs/ca.pem" ]; then
  cd "$ROOT/certs"
  openssl req -x509 -newkey rsa:3072 -nodes -days 3650 -subj "/O=Duncit/CN=Duncit Search CA" -keyout ca.key -out ca.pem 2>/dev/null
  issue() { # name, extensions
    openssl req -newkey rsa:3072 -nodes -subj "/O=Duncit/CN=$1" -keyout "$1.raw" -out "$1.csr" 2>/dev/null
    openssl pkcs8 -topk8 -nocrypt -in "$1.raw" -out "$1.key"
    openssl x509 -req -in "$1.csr" -CA ca.pem -CAkey ca.key -CAcreateserial -days 1825 -extfile <(printf '%s\n' "$2") -out "$1.pem" 2>/dev/null
    rm "$1.raw" "$1.csr"
  }
  issue opensearch $'subjectAltName=DNS:duncit-opensearch,DNS:opensearch,DNS:localhost\nextendedKeyUsage=serverAuth,clientAuth'
  mv opensearch.pem node.pem && mv opensearch.key node.key
  issue admin 'extendedKeyUsage=clientAuth'
  # The CA key and the admin certificate can make or change any user: root only, never in the container.
  mkdir -p "$ROOT/admin" && mv ca.key ca.srl admin.key admin.pem "$ROOT/admin/"
  cd - >/dev/null
fi

if [ ! -f "$ROOT/admin/passwords.env" ]; then
  mkdir -p "$ROOT/admin"
  printf 'ADMIN_PASSWORD=%s\nHEALTH_PASSWORD=%s\nSTAGING_PASSWORD=%s\nDASHBOARDS_PASSWORD=%s\n' "$(secret)" "$(secret)" "$(secret)" "$(secret)" > "$ROOT/admin/passwords.env"
fi
# shellcheck disable=SC1091
. "$ROOT/admin/passwords.env"

if [ ! -f "$ROOT/security/internal_users.yml" ]; then
  cp config/security/*.yml "$ROOT/security/"
  cat > "$ROOT/security/internal_users.yml" <<YML
_meta: { type: "internalusers", config_version: 2 }
admin: { hash: "$(hash_of "$ADMIN_PASSWORD")", reserved: true, backend_roles: ["admin"], description: "People, through an SSH tunnel" }
health: { hash: "$(hash_of "$HEALTH_PASSWORD")", reserved: true, description: "The container health check" }
kibanaserver: { hash: "$(hash_of "$DASHBOARDS_PASSWORD")", reserved: true, description: "OpenSearch Dashboards" }
duncit-staging: { hash: "$(hash_of "$STAGING_PASSWORD")", reserved: true, description: "The staging server" }
YML
  [ "$(grep -c 'hash: "\$2' "$ROOT/security/internal_users.yml")" = 4 ] || { rm "$ROOT/security/internal_users.yml"; echo "could not hash the passwords" >&2; exit 1; }
fi

echo "HEALTH_PASSWORD=$HEALTH_PASSWORD" > "$ROOT/opensearch.env"
printf 'OPENSEARCH_USERNAME=kibanaserver\nOPENSEARCH_PASSWORD=%s\n' "$DASHBOARDS_PASSWORD" > "$ROOT/dashboards.env"
cat > "$STAGING_ENV" <<ENV
OPENSEARCH_URL=https://duncit-opensearch:9200
OPENSEARCH_USERNAME=duncit-staging
OPENSEARCH_PASSWORD=$STAGING_PASSWORD
OPENSEARCH_INDEX_PREFIX=duncit-staging
OPENSEARCH_CA_BASE64=$(base64 -w0 "$ROOT/certs/ca.pem")
ENV

chown -R "$OWNER" "$ROOT/data" "$ROOT/certs" "$ROOT/security" "$SNAPSHOTS"
chmod 755 "$ROOT" "$ROOT/certs" && chmod 644 "$ROOT/certs/ca.pem"
echo "Ready. Next: docker compose up -d opensearch"

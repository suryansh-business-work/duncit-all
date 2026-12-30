# OpenSearch for Duncit search

One OpenSearch node answers the text searches of the Duncit server. MongoDB stays the source of
truth: OpenSearch only says **which record ids match a text**; permissions, visibility, sorting,
paging and totals are still applied by MongoDB on every request.

- Code: `server/src/services/search/`. What is searched and what is not: [SEARCH-INVENTORY.md](SEARCH-INVENTORY.md).
- Watch and control it: Tech portal → **Search Engine** (super admins), or the MCP tools of the same names.
- **Staging only for now.** Production has no `OPENSEARCH_URL`, and without it every search runs in MongoDB as before.

| | |
| --- | --- |
| Image | `duncit-opensearch:3.10.1-icu`, built from the `Dockerfile` here (OpenSearch 3.10.1 + `analysis-icu`) |
| On the host | `/opt/duncit-opensearch` (this folder + `data`, `certs`, `security`, `admin`) |
| Network | `duncit-staging_default` only. No published port, nothing in nginx |
| Limits | 2 GB memory (1 GB heap), 2 CPUs, stops writing at 20 GB free disk |
| Snapshots | `/opt/duncit-opensearch-snapshots`, nightly, 7 days |

## Install

```bash
# as root on the host, from a copy of this folder at /opt/duncit-opensearch
docker compose build opensearch
./setup.sh                        # certificates, users, /opt/duncit-staging/opensearch.env
docker compose up -d opensearch   # healthy after about a minute
./snapshots.sh setup
```

`setup.sh` makes every secret on the host and prints none. It writes four users: `admin` (people),
`health` (the container check), `kibanaserver` (Dashboards) and `duncit-staging`, which can only
touch indexes named `duncit-staging-*`. Running it again changes nothing that exists.

The staging server reads `/opt/duncit-staging/opensearch.env` when its container is created, so it
picks up a new file at the next deploy.

## Everyday jobs

| Job | How |
| --- | --- |
| Build indexes the first time | Nothing to do: the server process that leads the scheduler does it at start |
| Rebuild one or all | Search Engine → Rebuild. Searches keep using the old index until the new one is complete |
| Go back to the earlier index | Search Engine → Roll back. The earlier index is refilled first, then swapped |
| Send every search back to MongoDB | Search Engine → **MongoDB**. Takes effect in seconds, no deploy |
| Check it against MongoDB | Search Engine → Compare |
| Records it refused | Search Engine → Try refused records again |

If OpenSearch is down, searches answer "Search is not available right now". They do **not** fall
back to MongoDB by themselves, because that would put full collection scans on the database at the
worst moment. Use the switch above when an outage lasts.

## Roll back

1. **Fast (seconds):** Search Engine → MongoDB.
2. **Without the portal:** remove `/opt/duncit-staging/opensearch.env` and recreate the staging server. No `OPENSEARCH_URL` means no OpenSearch code runs.
3. **Remove it all:** step 2, then `docker compose down` in `/opt/duncit-opensearch`. No original data is lost.

## Snapshots and restore

```bash
./snapshots.sh now            # one snapshot now
./snapshots.sh list
./snapshots.sh test-restore   # restores one index beside the live one, compares the counts, deletes the copy
```

The snapshots are in their own folder but on the **same physical disk** as the data: they protect
against a bad index, not against losing the server. After losing the server, install again and let it
rebuild from MongoDB; nothing here is original data.

## Look inside with Dashboards

```bash
docker compose --profile dashboards up -d dashboards
ssh -L 5601:127.0.0.1:5601 root@<host>      # from your computer; open http://localhost:5601
docker compose --profile dashboards stop dashboards
```

It listens on the host's loopback only. Sign in as `admin`; the password is in
`/opt/duncit-opensearch/admin/passwords.env`.

## Upgrade

1. Change the version in `Dockerfile` and both image names (`docker-compose.yml`, `setup.sh`). OpenSearch and `analysis-icu` must be the same version.
2. Run the cluster tests below against the new image.
3. `./snapshots.sh now`, then `docker compose build opensearch && docker compose up -d opensearch`.

A change to the mapping in `search.mapping.ts` needs nothing here: the server sees the new
signature and builds new indexes by itself.

## Tests against a real node

```bash
docker build -t duncit-opensearch:test infra/opensearch
docker run -d --rm --name os-test -p 127.0.0.1:9288:9200 \
  -e discovery.type=single-node -e DISABLE_SECURITY_PLUGIN=true -e DISABLE_INSTALL_DEMO_CONFIG=true \
  -e OPENSEARCH_JAVA_OPTS="-Xms512m -Xmx512m" duncit-opensearch:test
OPENSEARCH_TEST_URL=http://127.0.0.1:9288 pnpm --filter server test:opensearch
docker stop os-test
```

CI runs the same suite in `server-ci.yml` ("Search on a real OpenSearch").

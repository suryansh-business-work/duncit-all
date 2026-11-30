# MongoDB (self-hosted)

Production and staging moved off Atlas M0 onto this VPS on **2026-09-18**. The
free tier's 512 MB quota had blocked writes, and the cluster sat ~250 ms from
the servers. One `mongod` (8.0, single-node replica set `rs0`) serves both
stacks from `/opt/duncit-mongo`, installed from `docker-compose.yml` here.

| Stack | Database | User | Roles |
| --- | --- | --- | --- |
| production | `test` (the name the old Atlas URI defaulted to) | `duncit_prod` | `readWrite` on `test`, `duncit-staging` (Data Clone writes staging) and `duncit-lite` |
| staging | `duncit-staging` | `duncit_staging` | `readWrite` on `duncit-staging` and `duncit-lite-staging` |

Without a `LITE_MONGO_URI` secret, Duncit Lite logs in as the stack's user above.
That user needs the grant on the Lite database, or the container crash-loops at
boot with `not authorized on duncit-lite`:

```js
// mongosh as root, in the admin database
db.grantRolesToUser("duncit_prod", [{ role: "readWrite", db: "duncit-lite" }])
db.grantRolesToUser("duncit_staging", [{ role: "readWrite", db: "duncit-lite-staging" }])
```

## Duncit Intel's databases

Intel (intel.duncit.com) connects these by itself over the API's own `MONGO_URI`
(`server/src/modules/ai/intel/connectors/intel.builtin.ts`), so it needs no secret
of its own:

| Stack | Databases Intel reaches | Through |
| --- | --- | --- |
| production | `test`, `duncit-staging`, `duncit-lite`, `duncit-lite-staging` | `duncit_prod` |
| staging | `duncit-staging`, `duncit-lite-staging` (never production) | `duncit_staging` |

`duncit_prod` already has `test`, `duncit-staging` and `duncit-lite`. Staging's Lite
database needs one grant, or the production Lite · Staging card cannot list its
collections. Intel only reads by default, so `read` is enough:

```js
// mongosh as root, in the admin database. No restart.
db.grantRolesToUser("duncit_prod", [{ role: "read", db: "duncit-lite-staging" }])
```

## Monitoring role for Tech → Database → Info

The Info page lists every database the user can read, its stats and the
mongod's container log with nothing beyond the grants above. Three parts need
the read-only `clusterMonitor` role, which neither app user has by default:
`serverStatus` (uptime, connections, operation counters, cache), `replSetGetStatus`
/ `replSetGetConfig` (members, lag, priority) and `local.oplog.rs` (the oplog
window). Until it is granted the page shows the server's refusal and this
command in their place:

```js
// mongosh as root, in the admin database. No restart; the next page load fills in.
db.grantRolesToUser("duncit_prod", [{ role: "clusterMonitor", db: "admin" }])
db.grantRolesToUser("duncit_staging", [{ role: "clusterMonitor", db: "admin" }])
```

`clusterMonitor` cannot write, step a member down or change the config.

## Layout on the host

```text
/opt/duncit-mongo/
  docker-compose.yml   copy of this folder's file
  mongo.env            MONGO_INITDB_ROOT_USERNAME/PASSWORD (root, 0600)
  keyfile              replica-set key, uid 999, 0400
  secrets/             prod|staging .pw and .uri, the Atlas-era server.env backups (0700)
  data/                the databases
  dumps/               mongodump archives (/dumps inside the container)
```

## How the servers get the URI

The deploy writes `server.env` from GitHub secrets, so the secrets are the
source of truth. Editing `server.env` alone is undone by the next deploy.

| Secret | Value |
| --- | --- |
| `MONGO_URI` | `duncit_prod` → `duncit-mongo:27017`, `replicaSet=rs0` |
| `STAGING_MONGO_URI` | `duncit_staging` → same host |
| `ATLAS_MONGO_URI` | the old Atlas cluster, frozen at the 10:51 UTC cutover |

The container joins `duncit_default` and `duncit-staging_default`, so both
servers resolve `duncit-mongo`. Start those stacks before this one.

## Connect from a laptop

There is no public port. Tunnel to the loopback-only one:

```bash
ssh -L 27017:127.0.0.1:27017 root@187.126.112.212
# then, with the user's password from secrets/<stack>.pw:
mongosh "mongodb://duncit_staging:<password>@localhost:27017/duncit-staging?authSource=admin&directConnection=true"
```

## Fresh install

```bash
mkdir -p /opt/duncit-mongo/{data,dumps,secrets} && cd /opt/duncit-mongo
openssl rand -base64 756 > keyfile && chown 999:999 keyfile && chmod 400 keyfile
printf 'MONGO_INITDB_ROOT_USERNAME=root\nMONGO_INITDB_ROOT_PASSWORD=%s\n' "$(openssl rand -hex 24)" > mongo.env
chmod 600 mongo.env && chown -R 999:999 data dumps
docker compose up -d
# as root: rs.initiate({_id: "rs0", members: [{_id: 0, host: "duncit-mongo:27017"}]}),
# then createUser for duncit_prod / duncit_staging with the roles above.
```

`ulimits.nofile` in the compose file is required: at the host's default of 1024,
WiredTiger ran out of file handles mid-restore and `mongod` panicked.

## Backups

Tech → Database → Backups writes nightly archives to `/opt/duncit/db-backups`,
which is on this same disk. There is no off-VPS copy yet, and Atlas holds only
the cutover snapshot. Pointing back at Atlas loses every write since then.

A server move copies `/opt/duncit-mongo` (see `infra/terraform/README.md`).

## Exyconn's database (`/opt/exyconn-mongo`)

Exyconn moved off Atlas onto its own `mongod` during the 2026-11-29 KVM8
migration. It is a separate instance, not a database inside `duncit-mongo`:
own data directory, root user and app user. `infra/terraform/scripts/exyconn-mongo.sh`
installs it (same shape as above: mongo 8.0, single-node `rs0`, keyfile) and
copies the data.

| Database | User | Roles |
| --- | --- | --- |
| `test` (Exyconn's default), `exyconn-track`, `tinacms` | `exyconn_app` | `readWrite` on each |

- Joins `exyconn_default`, so the Exyconn services reach it as `exyconn-mongo`.
- Loopback port `127.0.0.1:27018` (27017 is Duncit's). Tunnel with
  `ssh -L 27018:127.0.0.1:27018 root@<host>` and add `directConnection=true`.
- The URI is in `/opt/exyconn-mongo/secrets/app.uri`; the exyconn-all deploy writes
  `/opt/exyconn/.env` from its `MONGODB_URI` secret, so that secret holds it.
- Every Exyconn database was copied, Atlas' `sample_mflix` demo data included.

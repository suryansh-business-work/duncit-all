# Duncit Deploy

## One-time server bootstrap (VPS: 187.126.112.212)

```bash
# from your laptop
ssh root@187.126.112.212 'DOCKERHUB_USERNAME=<dockerhub-user> bash -s' < deploy/bootstrap-server.sh
```

This installs Docker + nginx, writes `/opt/duncit/docker-compose.yml`,
adds nginx site configs for **server.duncit.com**, **admin.duncit.com**,
**mweb.duncit.com**, **duncit.com**, **partners.duncit.com**, and
**partners-app.duncit.com**, then reloads nginx.

GitHub Actions installs/expands the Certbot nginx certificate for
`duncit.com`, `www.duncit.com`, `partners.duncit.com`, and
`partners-app.duncit.com` during deploy.

Edit secrets in `/opt/duncit/server.env` (Mongo URI, JWT_SECRET, etc.)
and run `cd /opt/duncit && docker compose up -d`.

## GitHub Secrets required

| Secret             | Value                                |
| ------------------ | ------------------------------------ |
| `SSH_HOST`         | `187.126.112.212`                    |
| `SSH_USER`         | `root`                               |
| `SSH_PRIVATE_KEY`  | Contents of `~/.ssh/id_ed25519`      |

Docker image push uses DockerHub secrets: `DOCKERHUB_USERNAME` and
`DOCKERHUB_TOKEN`.

## What happens on `git push`

1. `typecheck` job builds every workspace (`tsc -b`).
2. Workspace-specific Docker jobs build and push images to DockerHub:
   - `duncit-server` (Node 20 — runs `node dist/index.js` on :2001)
   - `duncit-admin`  (nginx static — admin SPA)
   - `duncit-mweb`   (nginx static — mobile-web SPA)
   - `duncit-website` (nginx static — public website on :2000)
   - `duncit-partners-website` (nginx static — partners landing on :2004)
   - `duncit-partners-app` (nginx static — partner React app on :2005)
3. `deploy` SSHes to the VPS, runs `/opt/duncit/redeploy.sh` and **loops health checks** (24 retries × 15 s) until every container is responding. Job fails only if it never goes green.
   A deploy that stops part-way (Docker Hub's pull limit, a lost connection) keeps the
   images it downloaded under their commit tag, even through the rollback. Re-run the
   failed job and it downloads only what is missing. The tags go once a deploy is healthy.

## Duncit Lite (lite.duncit.com + lite-portal.duncit.com)

One image (`duncit-lite`, built from `lite/Dockerfile`) runs as the `lite` service on
:2040 (staging :2140). It is its own API + web app + console with its own database
(`lite.env`: `LITE_MONGO_DB_NAME=duncit-lite`, staging `duncit-lite-staging`). nginx
proxies both hostnames to that one port; the process serves the console shell for
`lite-portal.*` and the web app for `lite.*`. The workflow renders `lite.env` from the
optional `LITE_MONGO_URI`, `LITE_JWT_SECRET` and `LITE_ADMIN_EMAILS` secrets and folds
both hostnames into the certbot certificate once their DNS resolves (they are in the
DNS-gated list, so a missing record never fails the certificate).

## Adding a new portal (DNS + HTTPS)

Do these before the first deploy, or the new hostname has no certificate and
falls through to another site's:

1. **DNS first.** Add both A records through the Tech portal MCP tool
   `tech_add_dns_record` (or Tech › DNS Config › DNS Records): `name: <portal>` and
   `name: staging.<portal>`, type `A`, value = the VPS address above. Check with
   `nslookup <portal>.duncit.com`.
2. **nginx.** Add a server block to `deploy/nginx/duncit.com` and
   `deploy/nginx/staging.duncit.com` (copy the Intel one; port 20xx / 21xx).
   Port 80 only — certbot writes the `listen 443 ssl` lines and the HTTP→HTTPS
   redirect on the host; never commit them.
3. **Certificate lists.** Append `<portal>.duncit.com` to the DNS-gated list of
   "Configure nginx + TLS (production)" and `staging.<portal>.duncit.com` to the
   staging list in `.github/workflows/deploy.yml`.
4. **redeploy.sh.** Add the service to BOTH `ALL_SERVICES` and `PORT_OF` in
   `deploy/redeploy.sh`. One missing from `ALL_SERVICES` is ignored: the deploy is
   green and the host answers 502.

On the next deploy `scripts/configure-nginx-tls.sh` expands the `duncit.com` /
`staging.duncit.com` certificate with `certbot --nginx --expand`. A DNS-gated
name joins only when it resolves to this host (its interfaces or the address of
the certificate's primary name); a name with no record, or one still pointing at
another box, is skipped with a warning instead of failing the whole certificate.
A `server_name` in the vhost that is missing from both lists is added as
DNS-gated with a `::warning::`, so a forgotten list entry still gets HTTPS. After
certbot the script proves every name serves a valid certificate over 443 and
restores the previous vhost if one does not.

## Local Husky

```bash
pnpm install      # triggers `husky` install via the prepare script
```

## Manual redeploy on the VPS

```bash
ssh root@187.126.112.212
cd /opt/duncit && ./redeploy.sh
```

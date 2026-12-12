# Mailflare (mail.duncit.com)

Self-hosted [Mailflare](https://github.com/hieunc229/mailflare) (AGPL-3.0) for extra duncit.com
mailboxes that don't need a Google Workspace licence. Google Workspace stays the primary
mail system: its MX records are not changed.

## Layout on the server (`/opt/mailflare`, production VPS)

| Path | What |
|---|---|
| `src/` | Upstream git checkout, detached at the deployed release |
| `docker-compose.yml` | From this folder. Container `duncit-mailflare`, `127.0.0.1:2061 -> 3000` |
| `mailflare.env` | Secrets, mode 600, **only on the server** (template: `mailflare.env.example`) |
| `.env` | `MAILFLARE_REF=<commit>`, written by `deploy.sh` |
| `data/` | SQLite database, attachments, Mailflare's own daily backups (`data/blobs/backups`) |
| `backups/` | `data/` snapshot taken before every version change (last 10 kept) |
| `/etc/nginx/sites-enabled/mail.duncit.com.conf` | From `nginx/`, plus certbot's 443 lines |

## Deploy and update (from GitHub)

GitHub → Actions → **Mailflare Deploy** → Run workflow, with `ref` set to:

- a release tag such as `v0.6.0`: build and switch to that version,
- `latest`: the newest upstream release tag,
- `current`: keep the live version and apply compose/env changes only.

A push to `main` that changes `infra/mailflare/**` syncs the files and runs `current`.
`scripts/deploy.sh` builds the new image while the old one keeps serving, snapshots `data/`,
switches over and waits for the health check. If the new version is not healthy, it restores
the snapshot and starts the previous image, because upstream migrations only move forward.
Read the upstream changelog before choosing `latest`.

On the server: `/opt/mailflare/scripts/deploy.sh v0.6.0`.

## First admin (once)

`/setup` and `/api/auth/register` are blocked in nginx. Registration also closes in the app
after the first account. Create the admin through a tunnel:

```bash
ssh -i ~/.ssh/duncit_vps -L 2061:127.0.0.1:2061 root@187.126.112.212
# then open http://localhost:2061/setup
```

Use a username that is **not** a Google Workspace user (for example `mailadmin`). Turn on
TOTP or a passkey right after the first sign-in.

## Not live yet (needs decisions)

- **Inbound SMTP:** port 25 is not published. Google split delivery, the `smtp.duncit.com`
  record, its certificate, and `DOCKER-USER` firewall rules limited to Google's ranges come next.
- **Outbound relay** (`SMTP_URL`): SES, Resend or Google's SMTP relay, with DKIM on duncit.com.
- **Durability:** upstream keeps jobs in memory, so a restart can lose mail being processed.
  See `docs/INFRASTRUCTURE-AUDIT.md`.

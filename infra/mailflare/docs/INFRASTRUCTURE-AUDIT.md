# Mailflare: infrastructure audit (baseline, 2026-12-12 12:40 UTC)

Read-only audit. Nothing on the server, in DNS or in Google Workspace has been changed.
Baseline backup: `/root/mailflare-baseline-20261212T124003Z/` on 187.126.112.212 (mode 700):
nginx tree, UFW config, iptables/ip6tables/nft rules, container list, public DNS answers.

## Server (production VPS: Duncit prod, Duncit staging and Exyconn all run here)

| Item | Value |
|---|---|
| Host | 187.126.112.212, srv2188301 (Hostinger KVM8), Ubuntu 26.04.1, x86_64 |
| CPU | 8 vCPU; load average 9.3 / 6.7 / 6.0 at audit time (above core count) |
| RAM | 32 GB; 19.6 GB available |
| Swap | 4 GB, **96% used** (3.9 GB) |
| Disk | 387 GB, 71% used (113 GB free) |
| IPv6 | 2a02:4780:63:2a9a::1/48 |
| PTR | 187.126.112.212 → `srv2188301.hstgr.cloud` (not a duncit.com name) |
| Compose projects | duncit (59), duncit-staging (58), exyconn (38), duncit-mongo, exyconn-mongo, signoz, sonarqube |
| Reverse proxy | Host nginx 1.28.3; `sites-enabled/duncit.com` holds 108 server blocks |
| TLS | Let's Encrypt via certbot `--nginx` (HTTP-01); `duncit.com` cert valid to 2027-03-04; no wildcard |
| Mail software on host | None (no Postfix/Exim/Dovecot/OpenDKIM running) |
| Ports listening publicly | 80 and 443 (nginx), TURN. Nothing on 25/465/587/993 |
| Container ports | All bound to 127.0.0.1, except internal-only ones |

### Firewall

- UFW active, default deny incoming. Allowed: OpenSSH, 80, 443, 3478, 5349, 49160-49260/udp (v4 + v6).
- `DOCKER-USER` chain is **empty**. A Docker `ports: "25:25"` publish would bypass UFW and open
  port 25 to the whole internet. Any SMTP publish needs explicit `DOCKER-USER` rules (v4 and v6).
- Outbound TCP 25 and 587 from the VPS: **open** (tested to aspmx.l.google.com:25 and smtp.gmail.com:587).
- Inbound TCP 25 at the Hostinger network edge: not yet tested (nothing is listening).

## DNS (public answers via 1.1.1.1)

| Record | Value |
|---|---|
| NS | `ns09/ns10.domaincontrol.com` → **GoDaddy**, not Cloudflare |
| MX | Google: aspmx (1), alt1/alt2 (5), alt3/alt4 (10) |
| SPF | `v=spf1 include:dc-aa8e722993._spfm.duncit.com ~all` (GoDaddy-managed SPF macro) |
| DMARC | `v=DMARC1; p=quarantine; adkim=r; aspf=r; rua=mailto:dmarc_rua@onsecureserver.net` |
| Google DKIM | `google._domainkey.duncit.com`: **no record** (pre-existing gap) |
| mail / smtp | No A records. Both names are free |
| MTA-STS / TLS-RPT | None |
| CAA | None found |
| Other TXT | apple-domain-verification, google-site-verification |

The repo's Cloudflare console and `infra/terraform/dns` target a Cloudflare zone, but the live
nameservers are still GoDaddy, so GoDaddy is the authoritative place for any change.

## Mailflare (upstream, v0.6.0 tagged 2026-12-11, AGPL-3.0)

- Image `ghcr.io/hieunc229/mailflare`; pin a `sha-<commit>` tag.
- SQLite by default; PostgreSQL/MySQL via `DATABASE_URL`.
- Inbound: its own SMTP listener on 25 (STARTTLS when `SMTP_TLS_KEY`/`SMTP_TLS_CERT` are set);
  checks SPF/DKIM/DMARC itself; reject rules answer 550.
- Outbound: `SMTP_URL` relay, Resend, SES or Cloudflare Email Sending. It does not deliver directly.
- Clients: **JMAP only**. No IMAP serving and no authenticated SMTP submission (587/465) are documented.
- MCP: `/mcp`, Streamable HTTP, Bearer key per user; mailbox-scoped; categories Read / Draft /
  Organize / Request send / Calendar. Admin key is separate and cannot read mail. `request_send`
  needs a human confirmation in Mailflare. Bearer tokens are **not rate-limited**; no key expiry.
- Login rate limiting is off unless `LOGIN_RATE_LIMIT`/`DEVICE_LOGIN_RATE_LIMIT` are bound.
- No antivirus (attachments are flagged by name/type only).
- **Durability:** "Jobs live in memory and are lost on restart." Mail accepted with 250 whose
  parse job is lost stays unparsed, and its raw file is deleted after 24 h.
- Account management docs say Pro/Team licence; the self-host docs don't say whether that applies.

## Blockers and conflicts with the brief

1. **DNS is GoDaddy, not Cloudflare.** Phase 6 has to use GoDaddy (Tech → Domain console / API).
   Cloudflare proxying and the Cloudflare SSL settings do not apply.
2. **Host pressure.** Full swap and load above core count, on the box that runs production.
   Mailflare fits in RAM with limits, but it puts a public port 25 on the production host.
3. **Queue durability** fails the brief's production-acceptance rule as shipped. Upstream
   needs a fix (a durable job queue) or a tested recovery job before production routing.
4. **No outbound relay chosen.** An authenticated relay with DKIM on duncit.com is needed for
   DMARC alignment (p=quarantine).
5. **Google Admin routing** cannot be driven through any connector available here. It has to be
   done by hand in admin.google.com.
6. **Pre-existing:** Google Workspace DKIM is not published. Gmail-sent mail passes DMARC on SPF
   only. Not part of this rollout, but worth fixing separately in Google Admin.

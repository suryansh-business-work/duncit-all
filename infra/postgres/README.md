# PostgreSQL for Duncit's financial records

One PostgreSQL 19 server per environment for the money Duncit itself handles: payments, refunds, wallets, coins,
payouts. Pods, users, venues and every café bill stay in MongoDB. **MongoDB is the owner of
every record** until somebody switches it over ([PostgreSQL owns the records](#postgresql-owns-the-records));
each step before that is a switch of its own.

| | |
| --- | --- |
| Images | `postgres:19.0-trixie`, `sosedoff/pgweb:0.17.0` for the web view |
| On the host | `/opt/duncit-postgres` for staging, `/opt/duncit-postgres-production` (`stack` is a copy of this folder; `data` and `admin` are made there) |
| Containers | `duncit-postgres` and `duncit-postgres-production`. Commands below name staging's |
| Network | each on its own app's network only, so neither environment can reach the other. Host ports on loopback only: 5432 staging, 5434 production |
| Limits | 1.5 GB memory, 2 CPUs, 60 connections |
| Web view | `https://sql.duncit.com` for production, `https://staging.sql.duncit.com` for staging, behind one login, read only |
| Backups | `/opt/duncit-postgres-backups` and `/opt/duncit-postgres-production-backups`, nightly, 14 days |
| Standby | `<container>-standby`, on the same machine for now |

## Who can do what

`setup.sh` makes one database per environment (`finance_staging`, `finance_production`) with three roles, here for staging:

| Role | Used by | May |
| --- | --- | --- |
| `finance_staging_owner` | the server's migrations | change tables |
| `finance_staging_app` | the server | read, add and update. Never delete a row, never drop a table |
| `finance_staging_viewer` | the web view | read schema `finance` |

Personal data that Finance does not need on a screen (billing addresses, raw gateway payloads, bank
account numbers, gift card codes and passcodes) goes in schema `restricted`, which the viewer cannot
open. So do salaries: who may read those is decided by the HR portal's own permissions. A database role enforces each of these rules, so a
mistake in the server or in the web view cannot break them.

## Install

```bash
# as root on the host, from a copy of this folder at /opt/duncit-postgres/stack
# for production: at /opt/duncit-postgres-production/stack, and first `cp production.env .env`
./setup.sh host                    # folders, superuser password, web login
docker compose up -d postgres
./setup.sh database                # database, roles, postgres.env beside the app's own env files
docker compose up -d view
./backup.sh schedule
./standby.sh start
```

Every secret is made on the host and none is printed. Running a step again changes no existing
password and puts the grants back.

For the web address, add an A record `sql`, then:

```bash
cp nginx/sql.duncit.com.conf nginx/staging.sql.duncit.com.conf /etc/nginx/sites-enabled/   # the first time, without the certbot lines
nginx -t && systemctl reload nginx
certbot --nginx -d sql.duncit.com --redirect
certbot --nginx -d staging.sql.duncit.com --redirect
```

## Where the passwords are

In the folder `admin` of each environment, readable by root only; the web login is only in staging's:

| File | Holds |
| --- | --- |
| `web-login.txt` | the login for `https://sql.duncit.com` |
| `connection-<stack>.txt` | connection strings for a desktop client |
| `passwords.env` | everything `setup.sh` made |

The connection strings use `127.0.0.1`, so open a tunnel first and keep it open:

```bash
ssh -L 5432:127.0.0.1:5432 root@<host>
```

To change the web login, delete its line (`WEB_PASSWORD=`) from `passwords.env` and run `./setup.sh host`.
To change a database password, delete its line, run `./setup.sh database`, then recreate the container
that uses it.

## Backups and restore

```bash
./backup.sh now
./backup.sh list
./backup.sh test-restore    # restores the newest beside the live database, compares every table, deletes the copy
```

A real restore, after stopping the staging server:

```bash
docker exec duncit-postgres psql -U postgres -c "ALTER DATABASE finance_staging RENAME TO finance_staging_old"
docker exec duncit-postgres psql -U postgres -c "CREATE DATABASE finance_staging OWNER finance_staging_owner"
docker exec duncit-postgres pg_restore -U postgres --exit-on-error -d finance_staging /backups/<file>
./setup.sh database          # the grants
```

The same can be done in the Tech portal, Database > PostgreSQL (`SUPER_ADMIN`): sizes, the schedule, a backup now, download, delete, and copies of the database. The page writes to the same folder, on by default at 02:15 India time and keeping 14, as the cron does; its cleaning up never touches a backup made by hand, the cron's does after 14 days. Switch one of the two off once the page has made its first nightly backup.

**Not enough for production yet.** The backups and the standby below are on the same machine as the data.
Before any money flow moves there, this needs continuous log archiving to another place and a standby on
a second server.

## The standby

`duncit-postgres-standby` is a second PostgreSQL that follows the first one all the time, with its own data in
`/opt/duncit-postgres/standby`. **It is temporary and runs on the same machine**: it helps when the database or
its files break, not when the machine or its disk does. It can also be read, on `127.0.0.1:5433` (production: 5435).

```bash
./standby.sh start        # make it, or make it again from nothing; the first database keeps running
./standby.sh status       # whether it follows, and how many bytes it is behind
./standby.sh take-over    # stop the first database and let the standby answer under its name
./standby.sh go-back      # after a take-over: the first database gets what the standby has, and is followed again
```

- Nothing takes over by itself: a person runs `take-over`. The server keeps its address and needs no restart.
- When the first database is stopped in order, nothing is lost. When it breaks, the last moment before it may be missing
  here; MongoDB has it, and the copy brings it.
- Between `take-over` and `go-back`, do not run `docker compose up`, `backup.sh` or the page in the Tech portal: they
  look for the first database.
- `go-back` keeps what the first database had before in `/opt/duncit-postgres/data.before-<time>`. Delete it once all is well.
- While the standby is away, the first database keeps at most 4 GB of changes for it. After longer than that, run `start`.

Tried on staging on 2026-12-30: the standby answered 1.5 seconds after `take-over` was run, going back took 8 seconds, and all 55 tables
had the same number of rows before, between and after.

To remove it: `docker rm -f duncit-postgres-standby`, then
`docker exec duncit-postgres psql -U postgres -c "SELECT pg_drop_replication_slot('standby')"` and delete its folder.

## Writing in both databases at once

A movement of a wallet, of coins or of a gift card can be written in PostgreSQL in the same moment as in
MongoDB, instead of a moment later by the copy. It is off until someone turns it on, and it can be turned
off at any time; the servers notice within ten seconds:

```sh
docker exec duncit-postgres psql -U postgres -d finance_staging \
  -c "UPDATE finance.write_switch SET together = true, changed_at = now() WHERE flow = 'balances'"
```

- MongoDB still decides, unless `decides` is on too (below). When PostgreSQL is away, or comes to another
  balance, only its part is undone, the payment goes on, and the copy brings the movement. After a failure
  PostgreSQL is left alone for one second, and twice as long each time it fails again, up to 30 seconds.
- A payment waits at most about one second for a PostgreSQL that does not answer.
- The copy lets payments go first. Only when they leave it no gap for two seconds does it queue, and then for at
  most 0.2 seconds at a time, because every payment that comes after it has to wait too.
- A whole booking (seats, ticket, order, rental, coupon and coins) takes about 7 ms longer with both switches on.
  Counting, and whatever the copy checks again anyway, is left out of the payment.
- The row `movements written together` of `finance.shadow_read` counts them; `finance.shadow_difference`
  names each one that came to another balance.

The row `records` of the same table does this for every other financial record a transaction writes: payments,
refunds, releases, withdrawals, orders, rentals, venue plans and payroll. They are copied as the transaction
leaves them, just before it ends, and counted in the row `records written together`. What is written outside a
transaction is copied right after, in the background, so nobody waits for it; it is held against the rules too,
but it has already happened. Deletes and `bulkWrite` still come with the copy, and so do records when more than
five are on their way at once. A new financial model takes part with
`schema.plugin(copiedInTransaction)`.

### Reports read from PostgreSQL

`UPDATE finance.write_switch SET together = true, decides = true, changed_at = now() WHERE flow = 'reports'`

- The payment totals of the founder dashboard and of a member's payment summary are then added up here, and so are
  the Revenue & Finance, Payouts, Payment Health, Expenses, and Coins & Gift Cards pages of the Analytics console,
  with the ticket money and coupons on its other pages. Nothing is
  written by this switch, and no checkout reads through it.
- MongoDB answers instead when PostgreSQL does not, when the payments were not copied whole and checked within two
  days, and for people who may see only some cities. Going back is `SET decides = false`.
- While `records` is on as well, every list of financial records (payments, refunds, releases, withdrawals, transfers,
  expenses, gift cards, orders, returns, rentals, backouts, payroll) is searched, filtered and sorted here too, and
  handed out from `restricted.source_document` exactly as MongoDB had it. MongoDB answers a question that cannot be
  said in SQL with the same meaning, and every question for ten seconds after a
  delete or a write that comes only with the copy, so nobody sees what they have just changed as it was before.
  Coins, wallet and gift card movements are still listed from MongoDB.
- With the same two switches, every other read of those records made by a GraphQL query comes from here as well
  (`financeDb.look.ts`), over connections of its own that nobody waits for longer than 300 ms. A mutation, a webhook, a
  job and anything inside a transaction read MongoDB, so a payment is never decided on this copy.
- The totals such a query adds up (`aggregate`) are said in SQL by `financeDb.totals.ts` when that can be done with the
  same meaning. MongoDB still adds up what joins other collections, such as the best sellers of the store.

### PostgreSQL has the last word

`UPDATE finance.write_switch SET together = true, decides = true, changed_at = now() WHERE flow = 'balances'`

- A movement PostgreSQL refuses, or of which it comes to another balance, happens in neither database. It is
  first tried again for about one second, because the copy may be in the middle of something; after that
  the person is asked to try again in a few minutes, and the difference is in `finance.shadow_difference`.
- When PostgreSQL does not know an earlier movement of that account it is behind, as after it was away. Nobody
  waits for that: MongoDB goes on alone at once and the copy brings both movements.
- The balance of a wallet and of coins is read from PostgreSQL.
- While PostgreSQL is away, MongoDB goes on alone and is asked for the balances. Both hold every movement,
  so going back is `SET decides = false`, at any moment, and loses nothing.

### Rules of money

`finance.broken_rule` names every record that breaks a rule, and the rule: more refunded than was paid, one
Razorpay payment for two checkouts, more approved than asked for, more of an
order or rental given back than it cost, a withdrawal or release that differs from the
wallet. It is always empty; the daily check `rules: records that break a rule of money` says so.

- Records are held against the rules marked `at_once` just before their transaction ends. A broken one is
  counted as a difference of `records written together`, and the transaction goes on.
- `UPDATE finance.write_switch SET together = true, decides = true, changed_at = now() WHERE flow = 'records'`
  makes it stop the transaction instead, in both databases, after the same second of trying again. So
  does a record that does not fit its table. The person reads that the amounts do not add up (`MONEY_RULE_BROKEN`).
- Before turning it on, look at `SELECT * FROM finance.broken_rule`: a record that is already there can no
  longer be changed in a transaction until it is put right.
- What is written outside a transaction is never stopped, only counted and named.
- A new rule is a new migration that replaces the view. It must be one the code already keeps.

## PostgreSQL owns the records

`UPDATE finance.write_switch SET owns = true, changed_at = now() WHERE flow = 'records'`

It needs `together` and `decides` of both `balances` and `records`, and a server started with
`max_prepared_transactions` above 0 (in `docker-compose.yml`). A container made before that line was there has to be
recreated first, **the standby before the main one**: `docker compose --profile standby up -d standby`, then
`docker compose up -d postgres`. PostgreSQL refuses the switch when one of these is missing. Look at
`SELECT * FROM finance.migration_check WHERE NOT ok` and `finance.broken_rule` before; both should be empty.

- A write to a financial record then happens in both databases or in neither, also one outside a transaction: it gets
  one of its own. PostgreSQL locks the record and checks that the change was made to the version it has, holds
  its unique keys and the rules of money, and promises to keep the transaction (`PREPARE TRANSACTION`). Only then
  does MongoDB commit, with a note in its collection `finance_commits`, and PostgreSQL keeps what it promised.
- **While PostgreSQL is away nothing financial is written.** The person reads that nothing was changed and to try
  again in a few minutes (`FINANCE_DB_AWAY`). A server that starts while it is away knows this from the note `owner`
  in `finance_commits`. Keep the standby running.
- **MongoDB is still needed.** It works out what each update makes of a record, and holds the unique keys that depend
  on a status, such as one open release for each person. Its collections cannot be archived yet.
- After a crash between the two commits, any server settles the promise within about seven seconds: with its note in
  MongoDB it is kept, without one after five minutes it is undone. Until then its records stay locked, so nothing
  older is written over them. `SELECT * FROM pg_prepared_xacts` lists them. **Never settle one by hand** without
  looking for its `gid` in `finance_commits`.
- A record changed in MongoDB by hand or by a script is still copied, and named in `finance.shadow_difference` under
  `records changed without PostgreSQL`. Until it has been copied, the app cannot change it.
- Only expenses, pod expenses, employee expenses and payroll drafts can be deleted, through
  `finance.remove_records`. Deleting anything else is refused.
- Mutations, webhooks and jobs read the records here too, except inside a transaction. The daily comparison of answers
  (`finance.shadow_read`) then says little, because both answers may come from here; `finance.migration_check` still
  compares the two databases.
- What Razorpay sends (`razorpaywebhookevents`) and the finance settings stay owned by MongoDB. The first must be kept
  even while PostgreSQL is away.
- Going back is `SET owns = false`, at any moment, and loses nothing: MongoDB has every record. The servers notice
  within ten seconds.

## Load and crash test

Done on staging on 2026-12-29, with marked records of people who do not exist: 6,000 records a minute, the
staging server killed once, then PostgreSQL for eleven seconds. 21,276 records were written, none was lost
or doubled, and all balances were equal 0.4 seconds after the last write. A record arrives in half a second;
after the server was killed it took up to 80 seconds, until the next one took over the copying.

Tests like this are for staging's container only.

## Remove

```bash
rm /etc/nginx/sites-enabled/{sql,staging.sql}.duncit.com.conf && systemctl reload nginx
rm /etc/cron.d/duncit-postgres-backup /opt/duncit-staging/postgres.env
docker compose down         # the data stays in /opt/duncit-postgres/data
```

While MongoDB owns the records, nothing is lost by removing this. Set `owns = false` first and wait ten seconds:
while PostgreSQL owns them, removing it stops every payment.

## Upgrade

A minor version (19.0 to 19.1): change the image tag, `./backup.sh now`, `docker compose up -d postgres`.
A major version needs a dump and restore into a new `data` folder: PostgreSQL cannot open the files of
an older major version.

## Production

Made on 2026-12-30. Its first copy was taken that day by a one-off run that only read MongoDB: 877 records of 37
collections, all 126 checks equal, every balance and 508 lists, counts and totals the same in both databases.
The app itself starts keeping the copy in step with the first release that has `financeDb`, because
`/opt/duncit/postgres.env` is there already; it then copies everything again. All switches are off, so MongoDB
decides everything. To keep a release from using PostgreSQL at all, move that file away and recreate the server.

## The copy of the financial records

The server copies all of Duncit's own financial records here (payments, refunds,
wallets, coins, gift cards, withdrawals, transfers, expenses, the money side of orders, rentals and venue plans,
salaries) and keeps the copy in step
(`server/src/services/financeDb`). It runs only where `POSTGRES_URL` is set, on the scheduler leader.

- At start-up `POSTGRES_MIGRATE_URL` (the owner role) makes the tables from `financeDb/migrations`. A migration
  that already ran is never edited: add the next one.
- Every change in MongoDB is copied within seconds. Once a day each collection is read again whole and compared,
  and `finance.copy_state` says when that was and how many rows it had to correct.
- A value that cannot be copied as it is goes to `finance.migration_exception`. Nothing is guessed.
- A record removed from MongoDB is taken out here by the owner role; the everyday role can never delete.
- Every movement of a wallet, of coins and of a gift card is also an entry of a double-entry ledger
  (`finance.journal_entry`, `finance.journal_line`). The database refuses an entry whose lines do not add up to zero.
- Once a day both databases are asked for their number of records and the total of every amount, and each balance is
  compared with its movements and each approved release with what reached the wallet. The answers are in `finance.migration_check`: `ok` is false where they differ. A failed
  check is made again after ten minutes and logged.
- When somebody opens their wallet, coins, gift cards, withdrawals or payments, the app still gets the answer of
  MongoDB. PostgreSQL is then asked the same and the two are compared (`finance.shadow_read`,
  `finance.shadow_difference`: which fields, never the amounts). Once a day this is done for everybody.
- Once a day every movement of every wallet and coin account is also posted again by `financeDb.post`, the code that
  will write them when PostgreSQL owns the balances, in a transaction that is always undone. It must come to the same
  balances; the outcome is the row `movements posted again` of `finance.shadow_read`.
- Contact details and the original documents are in the schema `restricted`, which the web view cannot read.

To read it, open the web view, or ask Duncit MCP for the payment logs: `finance_finance_database` lists the tables
and how fresh they are, `finance_finance_database_rows` returns rows. Both need the Finance Manager or Super Admin
role and only read.

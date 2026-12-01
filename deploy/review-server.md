# Review server

App store reviewers use the Duncit CRM app against this server. It holds sample
leads and nothing else. Nothing in CI installs it, and the app offers no demo
workspace until its address is saved in the Tech portal.

Why it is separate: the CRM app lets in only `CRM_MANAGER` and `SUPER_ADMIN`,
and both read every lead. Staging is no substitute: Data Clone can copy
production into it, and without `STAGING_JWT_SECRET` it signs with production's
JWT secret.

## Install (a person, once)

1. Make `/opt/duncit-review/server.env` with a new `JWT_SECRET`, a new
   `SIMULATOR_VAULT_KEYS` and a new `DEFAULT_SUPER_ADMIN_PASSWORD`. Copy no value
   from another stack, and add no provider key.
2. Start `docker-compose.review.yml`. On the first start, initiate the replica
   set: `docker exec duncit-review-mongo mongosh --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"mongo:27017"}]})'`.
3. Point a DNS record at the host and proxy it, over HTTPS, to `127.0.0.1:2201`.
   The name must end in `.duncit.com`.
4. Check `/health`: `environment` must be `review`. The boot seeds six sample leads.
5. On this server only, make the reviewer's account with the role `CRM_MANAGER`
   and a password, without two-step verification, and turn off Security
   Verification in CRM Mobile App > Settings. Production's setting stays on.
6. In the production Tech portal, save Duncit CRM Demo Server URL under App Store
   Connect. Sign in from a release build, then give the stores the account.

## Take it away

Clear Duncit CRM Demo Server URL first (the app stops offering it), then stop
the stack. Removing the `review-mongo` volume removes everything it held.

## What reviewers will not see working

Calls through Twilio, email, WhatsApp and AI have no keys here. Say so in the
review notes. Placing a call from the phone's own SIM does work, so the sample
numbers are from the range kept for fiction.

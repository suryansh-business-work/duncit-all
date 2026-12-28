-- One stack's database and its three roles. Run by setup.sh, which sets :db and the passwords.
--   <db>_owner   changes tables (the server's migrations)
--   <db>_app     everyday work: reads, adds and updates. It can never delete a row or drop a table
--   <db>_viewer  the web view: reads schema finance only
\set owner :db _owner
\set app :db _app
\set viewer :db _viewer

SELECT format('CREATE ROLE %I LOGIN', name) FROM unnest(ARRAY[:'owner', :'app', :'viewer']) AS name
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = name) \gexec
ALTER ROLE :"owner" PASSWORD :'owner_password' CONNECTION LIMIT 5;
ALTER ROLE :"app" PASSWORD :'app_password' CONNECTION LIMIT 30;
ALTER ROLE :"viewer" PASSWORD :'viewer_password' CONNECTION LIMIT 8;
ALTER ROLE :"app" SET lock_timeout = '10s';
ALTER ROLE :"app" SET statement_timeout = '30s';
ALTER ROLE :"viewer" SET default_transaction_read_only = on;
ALTER ROLE :"viewer" SET statement_timeout = '15s';

SELECT format('CREATE DATABASE %I OWNER %I', :'db', :'owner')
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = :'db') \gexec
REVOKE ALL ON DATABASE :"db", postgres, template1 FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db" TO :"app", :"viewer";
ALTER ROLE :"viewer" IN DATABASE :"db" SET search_path = finance;

\connect :db
-- finance: everything a person may look at. restricted: gateway payloads and other personal data.
CREATE SCHEMA IF NOT EXISTS finance AUTHORIZATION :"owner";
CREATE SCHEMA IF NOT EXISTS restricted AUTHORIZATION :"owner";
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA finance TO :"app", :"viewer";
GRANT USAGE ON SCHEMA restricted TO :"app";

GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA finance, restricted TO :"app";
GRANT USAGE ON ALL SEQUENCES IN SCHEMA finance, restricted TO :"app";
GRANT SELECT ON ALL TABLES IN SCHEMA finance TO :"viewer";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner" IN SCHEMA finance, restricted GRANT SELECT, INSERT, UPDATE ON TABLES TO :"app";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner" IN SCHEMA finance, restricted GRANT USAGE ON SEQUENCES TO :"app";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner" IN SCHEMA finance GRANT SELECT ON TABLES TO :"viewer";

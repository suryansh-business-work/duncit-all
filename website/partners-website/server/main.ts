/**
 * partners.duncit.com's HTML server (Node, not nginx), like duncit.com's.
 *
 * It serves the built Astro site with the answers the nginx runner gave
 * (src/lib/site-server.ts), and keeps the Venue Smart flags fresh in the
 * background so the Venue Studio card lists only the features switched on in
 * the Tech portal right now. GRAPHQL_URL is set by the Docker runner from the
 * same value the pages were built with, so a staging image reads staging.
 */
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cachedGqlOutcome } from '@duncit/brand/site-server/graphql-client';
import { createVenueSmartLive, type VenueSmartFlagsData } from '@duncit/brand/venue-smart-live';
import { createSiteHandler, siteServerConfig } from '../src/lib/site-server';

const config = siteServerConfig(process.env);

/** TTL 0: each background refresh asks the API; the flag list in memory is the cache. */
const venueSmart = createVenueSmartLive({
  ask: (query) => cachedGqlOutcome<VenueSmartFlagsData>(query, 0, {}),
  warn: console.warn,
});

const handle = createSiteHandler({
  distDir: join(dirname(fileURLToPath(import.meta.url)), '..', 'dist'),
  production: config.production,
  venueSmart,
});

const server = createServer((req, res) => {
  try {
    handle(req, res);
  } catch (error) {
    console.error('[partners.duncit.com] request failed', { url: req.url, error: String(error) });
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
});

// The Venue Smart flags come from the Tech portal, refreshed in the background.
venueSmart.keepFresh();

server.listen(config.port, () => {
  process.stdout.write(`partners.duncit.com html server listening on :${config.port}\n`);
});

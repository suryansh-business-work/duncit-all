// Vite sets `import.meta.env.DEV` automatically: true during `vite dev`,
// false during `vite build`. This means local development always points at
// localhost and production builds always point at the production server,
// without needing a per-app .env file. The URL can still be overridden via
// VITE_GRAPHQL_URL for special setups.
const isDevelopment = import.meta.env.DEV;

const fallback = isDevelopment
  ? { graphqlUrl: 'http://localhost:2001/graphql' }
  : { graphqlUrl: 'https://server.duncit.com/graphql' };

const graphqlUrl = import.meta.env.VITE_GRAPHQL_URL || fallback.graphqlUrl;

/**
 * The Uploads console, where the Media Organizer now lives. A staging build
 * bakes in only its API URL, so the sibling console follows it: a staging Tech
 * must never send someone to production.
 */
function siblingUploadsUrl(): string {
  if (isDevelopment) return 'http://localhost:2050';
  return graphqlUrl.includes('://staging.') ? 'https://staging.uploads.duncit.com' : 'https://uploads.duncit.com';
}

/** Which environment's values this console edits: it talks to one server, and that server keeps one store. */
const environment = graphqlUrl.includes('://staging.') ? ('STAGING' as const) : ('PRODUCTION' as const);

/** The same console for the other environment. Its values are never reachable from here. */
const otherTechUrl = environment === 'STAGING' ? 'https://tech.duncit.com' : 'https://staging.tech.duncit.com';

export const urlConfigs = {
  isDevelopment,
  graphqlUrl,
  uploadsUrl: siblingUploadsUrl(),
  environment,
  otherTechUrl,
};

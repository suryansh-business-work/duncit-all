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
 * Another console, for the pages that moved there. A staging build bakes in
 * only its API URL, so the sibling console follows it: a staging Tech must
 * never send someone to production.
 */
function siblingUrl(host: string, devPort: number): string {
  if (isDevelopment) return `http://localhost:${devPort}`;
  return graphqlUrl.includes('://staging.') ? `https://staging.${host}.duncit.com` : `https://${host}.duncit.com`;
}

/** Which environment's values this console edits: it talks to one server, and that server keeps one store. */
const environment = graphqlUrl.includes('://staging.') ? ('STAGING' as const) : ('PRODUCTION' as const);

/** The same console for the other environment. Its values are never reachable from here. */
const otherTechUrl = environment === 'STAGING' ? 'https://tech.duncit.com' : 'https://staging.tech.duncit.com';

export const urlConfigs = {
  isDevelopment,
  graphqlUrl,
  uploadsUrl: siblingUrl('uploads', 2050),
  analyticsUrl: siblingUrl('analytics', 2037),
  communicationsUrl: siblingUrl('communications', 2035),
  environment,
  otherTechUrl,
};

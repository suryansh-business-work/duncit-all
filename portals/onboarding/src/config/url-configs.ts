// Vite sets `import.meta.env.DEV` automatically: true during `vite dev`,
// false during `vite build`. This means local development always points at
// localhost and production builds always point at the production server,
// without needing a per-app .env file. The URL can still be overridden via
// VITE_GRAPHQL_URL for special setups.
const isDevelopment = import.meta.env.DEV;

const fallback = isDevelopment
  ? {
      graphqlUrl: 'http://localhost:2001/graphql',
      mwebUrl: 'http://localhost:2003',
      earnwithUrl: 'http://localhost:2025',
    }
  : {
      graphqlUrl: 'https://server.duncit.com/graphql',
      mwebUrl: 'https://mweb.duncit.com',
      earnwithUrl: 'https://earnwith.duncit.com',
    };

export const urlConfigs = {
  isDevelopment,
  graphqlUrl: import.meta.env.VITE_GRAPHQL_URL || fallback.graphqlUrl,
  mwebUrl: import.meta.env.VITE_MWEB_URL || fallback.mwebUrl,
  // Earn with Duncit: where the public meeting-booking page's "Back" link goes.
  earnwithUrl: import.meta.env.VITE_EARNWITH_URL || fallback.earnwithUrl,
};

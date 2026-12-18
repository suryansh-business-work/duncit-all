import { environmentUrl, productDomain } from '@duncit/utils';

const isDevelopment = import.meta.env.DEV;
const graphqlUrl: string = import.meta.env.VITE_GRAPHQL_URL || (isDevelopment ? 'http://localhost:2001/graphql' : 'https://server.duncit.com/graphql');

export const urlConfigs = {
  /** The Partners console, where a venue's own POS link opens: Tech › Product Domains first, else this environment's built-in address. */
  get partnersAppUrl(): string {
    return productDomain('partners_app_url', environmentUrl({ graphqlUrl, isDevelopment, dev: 'http://localhost:2005', prod: 'https://partners-app.duncit.com' }));
  },
};

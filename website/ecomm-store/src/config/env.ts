import { environmentUrl, productDomain } from '@duncit/utils';

/**
 * Store configuration. The API endpoint comes from the `VITE_GRAPHQL_URL`
 * build variable (local `vite dev` and a production build that was not handed
 * one fall back to the defaults below). Every other Duncit address comes from
 * Tech → Environment → Product Domains at runtime: the HTML server fetches
 * them, renders with them and hands the same values to the browser before it
 * hydrates (see src/app/product-domains-boot.ts), so they are read through the
 * functions below at render time, never captured at import.
 */
const pick = (value: string | undefined, fallback: string): string => {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? fallback : trimmed;
};

const DEFAULT_API = import.meta.env.PROD
  ? 'https://server.duncit.com/graphql'
  : 'http://localhost:2001/graphql';

export const GRAPHQL_URL = pick(import.meta.env.VITE_GRAPHQL_URL, DEFAULT_API);

/** A store pointed at a local API links to the local sites too; staging and production are told apart by the endpoint. */
const IS_LOCAL_API = GRAPHQL_URL.includes('://localhost');

/** This environment's address for a site when the Tech portal has not answered. */
const fallbackUrl = (dev: string, prod: string): string =>
  environmentUrl({ graphqlUrl: GRAPHQL_URL, isDevelopment: IS_LOCAL_API, dev, prod });

/** mWeb, where a shopper's Duncit account lives. */
export const mwebUrl = (): string => productDomain('mweb_url', fallbackUrl('http://localhost:2003', 'https://mweb.duncit.com'));

/** Where "Create an account" sends a new shopper. */
export const signupUrl = (): string => `${mwebUrl()}/signup`;

/** The main website, where the privacy policy the consent banner links to lives. */
export const mainSiteUrl = (): string => productDomain('main_site_url', fallbackUrl('http://localhost:2000', 'https://duncit.com'));

/** Earn with Duncit, where the store's earn promotion sends people. */
export const earnwithUrl = (): string => productDomain('earnwith_url', fallbackUrl('http://localhost:2025', 'https://earnwith.duncit.com'));

/** The app key the API's rate limiter and change log file this client under. */
export const APP_KEY = 'ecomm';

/** The store sells in India: every phone it collects is a 10-digit Indian mobile. */
export const DIAL_CODE = '+91';

/** And ships only within it. */
export const COUNTRY = 'India';

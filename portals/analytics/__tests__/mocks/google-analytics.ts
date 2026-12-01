import type { MockedResponse } from '@apollo/client/testing';
import { flattenCatalogue, TECH_BUNDLE } from '@duncit/app-settings';
import type { GoogleAnalyticsConnection, GoogleAnalyticsSite } from '@duncit/gql-types';
import { GOOGLE_ANALYTICS_SETUP, GOOGLE_ANALYTICS_SITES } from '../../src/pages/google-analytics/queries';

/** The website tags' shipped copy, which kept its Tech keys. */
export const TECH_COPY = flattenCatalogue(TECH_BUNDLE);

export const site = (over: Partial<GoogleAnalyticsSite> = {}): GoogleAnalyticsSite => ({
  __typename: 'GoogleAnalyticsSite',
  site: 'MAIN',
  measurement_id: 'G-LIVE12345',
  enabled: true,
  updated_at: '2026-01-02T03:04:00.000Z',
  ...over,
});

/** One website live, one switched off, one with no tag. */
export const SITES: GoogleAnalyticsSite[] = [
  site(),
  site({ site: 'PARTNERS', measurement_id: 'G-OFF123456', enabled: false, updated_at: null }),
  site({ site: 'ADS', measurement_id: null, enabled: false, updated_at: null }),
];

export const connection = (over: Partial<GoogleAnalyticsConnection> = {}): GoogleAnalyticsConnection => ({
  __typename: 'GoogleAnalyticsConnection',
  configured: true,
  client_email: 'ga@x.test',
  problem: null,
  setup_url: 'https://tech.example.test/?section=GOOGLE_ANALYTICS',
  ...over,
});

export const setupMock = (over: Partial<GoogleAnalyticsConnection> = {}, sites = SITES): MockedResponse => ({
  request: { query: GOOGLE_ANALYTICS_SETUP },
  result: { data: { googleAnalyticsSites: sites, googleAnalyticsConnection: connection(over) } },
});

export const sitesMock = (sites = SITES): MockedResponse => ({
  request: { query: GOOGLE_ANALYTICS_SITES },
  maxUsageCount: Number.POSITIVE_INFINITY,
  result: { data: { googleAnalyticsSites: sites } },
});

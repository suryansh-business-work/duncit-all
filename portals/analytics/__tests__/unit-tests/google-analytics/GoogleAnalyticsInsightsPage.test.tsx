import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, useLocation } from 'react-router';
import { GraphQLError } from 'graphql';
import GoogleAnalyticsInsightsPage from '../../../src/pages/google-analytics/insights/GoogleAnalyticsInsightsPage';
import { GOOGLE_ANALYTICS_PAGE } from '../../../src/pages/google-analytics/insights/page';
import { GOOGLE_ANALYTICS_SETUP } from '../../../src/pages/google-analytics/queries';
import type { AnalyticsPageSpec } from '../../../src/pages/entity-analytics/pages';
import { byTestId, chooseOption, click, mount, queryTestId, waitUntil } from '../../dom';
import { COPY } from '../../mocks/analytics';
import { setupMock, site, SITES, TECH_COPY } from '../../mocks/google-analytics';

// The dashboard itself is EntityAnalyticsPage's subject; this page owns which
// website it shows, and what it says when there is nothing to show.
vi.mock('../../../src/pages/entity-analytics/EntityAnalyticsPage', () => ({
  default: ({ page, site: shown, actions }: Readonly<{ page: AnalyticsPageSpec; site: string; actions: ReactNode }>) => (
    <div data-testid="dashboard" data-entity={page.entity} data-site={shown}>
      {actions}
    </div>
  ),
}));

function Address() {
  const { pathname, search } = useLocation();
  return <div data-testid="address">{`${pathname}${search}`}</div>;
}

const open = (url: string, mocks: MockedResponse[], delay = 0) =>
  mount(
    <MemoryRouter initialEntries={[url]}>
      <MockedProvider mockLinkDefaultOptions={{ delay }} mocks={mocks}>
        <GoogleAnalyticsInsightsPage />
      </MockedProvider>
      <Address />
    </MemoryRouter>,
  );

const page = () => byTestId('google-analytics-insights-page');

describe('GoogleAnalyticsInsightsPage', () => {
  it('opens straight on the insights of the first website with a tag', async () => {
    await open('/google-analytics', [setupMock({}, [site({ site: 'ADS', measurement_id: null }), site()])]);
    await waitUntil(() => expect(queryTestId('dashboard')).not.toBeNull());
    expect(byTestId('dashboard').dataset.entity).toBe('GOOGLE_ANALYTICS');
    expect(byTestId('dashboard').dataset.site).toBe('MAIN');
    expect(queryTestId('google-analytics-setup')).toBeNull();
  });

  it('opens the website the link names', async () => {
    await open('/google-analytics?site=PARTNERS', [setupMock()]);
    await waitUntil(() => expect(queryTestId('dashboard')).not.toBeNull());
    expect(byTestId('dashboard').dataset.site).toBe('PARTNERS');
  });

  it('falls back to a website that exists when the link names one that does not', async () => {
    await open('/google-analytics?site=NOWHERE', [setupMock()]);
    await waitUntil(() => expect(queryTestId('dashboard')).not.toBeNull());
    expect(byTestId('dashboard').dataset.site).toBe('MAIN');
  });

  it('keeps the chosen website in the URL, beside whatever else the link carried', async () => {
    await open('/google-analytics?from=mail', [setupMock()]);
    await waitUntil(() => expect(queryTestId('dashboard')).not.toBeNull());
    await chooseOption('google-analytics-website', TECH_COPY['tech.googleAnalytics.sites.PARTNERS']);
    expect(byTestId('dashboard').dataset.site).toBe('PARTNERS');
    expect(byTestId('address').textContent).toBe('/google-analytics?from=mail&site=PARTNERS');
  });

  it('shows no numbers for a website with no tag, and leads to the tags', async () => {
    await open('/google-analytics?site=ADS', [setupMock()]);
    await waitUntil(() => expect(queryTestId('google-analytics-no-tag')).not.toBeNull());
    expect(queryTestId('dashboard')).toBeNull();
    const notice = byTestId('google-analytics-no-tag');
    expect(notice.textContent).toContain(
      COPY['analytics.googleAnalytics.noTagTitle'].replace('{website}', TECH_COPY['tech.googleAnalytics.sites.ADS']),
    );
    expect(notice.querySelector('a')?.getAttribute('href')).toBe('/google-analytics/tags');
    // Another website can still be chosen from here.
    expect(queryTestId('google-analytics-website')).not.toBeNull();
  });

  it('shows the setup steps and no numbers until a key is saved', async () => {
    await open('/google-analytics', [setupMock({ configured: false, client_email: null })]);
    await waitUntil(() => expect(queryTestId('google-analytics-setup')).not.toBeNull());
    expect(queryTestId('dashboard')).toBeNull();
    const notice = byTestId('google-analytics-setup');
    expect([...notice.querySelectorAll('li')].map((step) => step.textContent)).toEqual([
      COPY['analytics.googleAnalytics.setup.stepProject'],
      COPY['analytics.googleAnalytics.setup.stepKey'],
      COPY['analytics.googleAnalytics.setup.stepViewer'],
    ]);
    expect(notice.querySelector('a')?.getAttribute('href')).toBe('https://tech.example.test/?section=GOOGLE_ANALYTICS');
  });

  it('says what is wrong with a saved key, with no link where the console has no address', async () => {
    await open('/google-analytics', [setupMock({ configured: false, problem: 'The service account key is not valid JSON.', setup_url: null })]);
    await waitUntil(() => expect(queryTestId('google-analytics-setup')).not.toBeNull());
    expect(byTestId('google-analytics-setup').textContent).toContain('The service account key is not valid JSON.');
    expect(byTestId('google-analytics-setup').querySelector('a')).toBeNull();
  });

  it('shows both when a website has no tag and there is no key either', async () => {
    await open('/google-analytics?site=ADS', [setupMock({ configured: false })]);
    await waitUntil(() => expect(queryTestId('google-analytics-no-tag')).not.toBeNull());
    expect(queryTestId('google-analytics-setup')).not.toBeNull();
  });

  it('has nothing to choose while the server lists no website', async () => {
    await open('/google-analytics', [setupMock({}, [])]);
    await waitUntil(() => expect(page().textContent).toContain(TECH_COPY['tech.googleAnalytics.empty']));
    expect(queryTestId('dashboard')).toBeNull();
  });

  it('shows its heading and a loader while it asks', async () => {
    await open('/google-analytics', [setupMock()], 60_000);
    expect(page().textContent).toContain(COPY[GOOGLE_ANALYTICS_PAGE.title]);
    expect(queryTestId('loader')).not.toBeNull();
  });

  it('explains a failed read and asks again on Retry', async () => {
    const failed: MockedResponse = { request: { query: GOOGLE_ANALYTICS_SETUP }, result: { errors: [new GraphQLError('Not allowed')] } };
    await open('/google-analytics', [failed, setupMock()]);
    await waitUntil(() => expect(page().textContent).toContain('Not allowed'));
    const retry = [...document.querySelectorAll('button')].find((button) => button.textContent === COPY['analytics.page.retry']);
    if (!retry) throw new Error('no Retry button');
    await click(retry);
    await waitUntil(() => expect(queryTestId('dashboard')).not.toBeNull());
  });

  it('ships the words of every heading it names', () => {
    for (const key of [GOOGLE_ANALYTICS_PAGE.title, GOOGLE_ANALYTICS_PAGE.subtitle, GOOGLE_ANALYTICS_PAGE.note ?? '']) {
      expect(COPY[key]).toBeTruthy();
    }
    expect(SITES.every((row) => TECH_COPY[`tech.googleAnalytics.sites.${row.site}`])).toBe(true);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderCampaigns, whereabouts } from '../campaign-testkit';
import { answer, makeCampaign, makeCampaignFigures, makeOccasion, makeOccasionFigures, permissionsMock, refuse, sitesMock } from '../mocks/website-experience.mock';

interface ChartProps {
  data: { labels: string[]; datasets: { label: string; data: (number | null)[] }[] };
}

// chart.js draws on a canvas jsdom does not have: what it is given is what is checked.
const charts = vi.hoisted(() => new Map<string, unknown>());
vi.mock('react-chartjs-2', () => {
  const stub = (props: { 'aria-label': string }) => {
    charts.set(props['aria-label'], props);
    return <div role="img" aria-label={props['aria-label']} />;
  };
  return { Bar: stub, Line: stub, Doughnut: stub };
});
vi.mock('@duncit/table', async () => (await import('../mocks/competitors.mock')).competitorTable());

import WebsiteCampaignsPage from '../../src/pages/website-campaigns';
import WebsiteCampaignDetailPage from '../../src/pages/website-campaigns/detail';
import { WEBSITE_CAMPAIGN, WEBSITE_CAMPAIGN_ANALYTICS } from '../../src/pages/website-campaigns/queries';
import WebsiteOccasionsPage from '../../src/pages/website-occasions';
import WebsiteOccasionDetailPage from '../../src/pages/website-occasions/detail';
import { WEBSITE_OCCASION, WEBSITE_OCCASION_ANALYTICS, WEBSITE_OCCASION_TYPES } from '../../src/pages/website-occasions/queries';

/** What was counted: the days and the websites asked for, the totals, and every way they are split. */

type Asked = { input: Record<string, unknown> }[];
const WINDOW = '&from=2026-11-01&to=2026-11-02';
const chart = (label: string) => {
  const props = charts.get(label) as ChartProps | undefined;
  if (!props) throw new Error(`"${label}" was not drawn`);
  return { labels: props.data.labels, series: props.data.datasets.map(({ label: name, data }) => [name, data]) };
};
const rowsOf = async (title: string) => (await within(await screen.findByRole('region', { name: title })).findAllByTestId('table-row')).map((row) => within(row));

const campaignFigures = (over: Record<string, unknown> = {}) => ({
  __typename: 'WebsiteCampaignAnalytics',
  from: '2026-11-01',
  to: '2026-11-02',
  totals: makeCampaignFigures('total', { impressions: 54321, ctr: 8.25, conversion_rate: null }),
  by_campaign: [makeCampaignFigures('c1', { label: 'Diwali offer' }), makeCampaignFigures('c2', { label: 'Referral', ctr: null, conversion_rate: null })],
  by_site: [makeCampaignFigures('MAIN'), makeCampaignFigures('NEW_SITE', { label: 'New site' })],
  by_page: [makeCampaignFigures('/'), makeCampaignFigures('OTHER')],
  by_device: [makeCampaignFigures('MOBILE'), makeCampaignFigures('WATCH', { label: '' })],
  by_component: [makeCampaignFigures('comp-1', { label: 'Diwali: PROMO_POPUP' }), makeCampaignFigures('comp-2', { label: 'ANNOUNCEMENT_BAR' }), makeCampaignFigures('comp-3', { label: 'Old: GONE_TYPE' })],
  by_variant: [],
  by_day: [makeCampaignFigures('2026-11-01', { impressions: 10, clicks: 1, conversions: 0 }), makeCampaignFigures('2026-11-02', { impressions: 20, clicks: 4, conversions: 2 })],
  ...over,
});
const occasionFigures = (over: Record<string, unknown> = {}) => ({
  __typename: 'WebsiteOccasionAnalytics',
  from: '2026-11-01',
  to: '2026-11-02',
  totals: makeOccasionFigures('total', { eligible_visits: 98765 }),
  by_occasion: [makeOccasionFigures('o1', { label: 'Diwali lights' })],
  by_site: [makeOccasionFigures('MAIN')],
  by_device: [makeOccasionFigures('DESKTOP')],
  by_component: [makeOccasionFigures('comp-1', { label: 'CONFETTI' })],
  by_day: [makeOccasionFigures('2026-11-01', { eligible_visits: 7, impressions: 5, interactions: 1 })],
  durations: [{ __typename: 'WebsiteOccasionDuration', id: 'o1', name: 'Diwali lights', hours: 47.5 }],
  ...over,
});
const campaigns = (over: Record<string, unknown> = {}, asked: Asked = []) => answer(WEBSITE_CAMPAIGN_ANALYTICS, { websiteCampaignAnalytics: campaignFigures(over) }, asked as never);
const occasions = (over: Record<string, unknown> = {}, asked: Asked = []) => answer(WEBSITE_OCCASION_ANALYTICS, { websiteOccasionAnalytics: occasionFigures(over) }, asked as never);

const open = (page: 'campaigns' | 'occasions', mocks: MockedResponse[], search = WINDOW) =>
  renderCampaigns(page === 'campaigns' ? <WebsiteCampaignsPage /> : <WebsiteOccasionsPage />, { mocks: [...mocks, permissionsMock(), sitesMock()], entry: `/${page}/website?selectedtab=analytics${search}` });

beforeEach(() => charts.clear());

describe('what campaigns did', () => {
  it('is totalled, with a rate nobody can work out left blank', async () => {
    const asked: Asked = [];
    open('campaigns', [campaigns({}, asked)]);
    expect(await screen.findByText('54,321')).toBeInTheDocument();
    expect(screen.getByText('8.3%')).toBeInTheDocument();
    expect(screen.getByText('Only visitors who allowed analytics are counted, and no person is followed.')).toBeInTheDocument();
    expect(asked[0]).toEqual({ input: { from: '2026-11-01', to: '2026-11-02' } });
    expect(asked[0].input).not.toHaveProperty('sites');
  });

  it('is drawn by day, in the admin’s dates', async () => {
    open('campaigns', [campaigns()]);
    await screen.findByText('54,321');
    expect(chart('By day')).toEqual({
      labels: ['1 Nov 2026', '2 Nov 2026'],
      series: [
        ['Impressions', [10, 20]],
        ['Clicks', [1, 4]],
        ['Conversions', [0, 2]],
      ],
    });
  });

  it('is split in the console’s own words, and in the server’s where it has none', async () => {
    open('campaigns', [campaigns()]);
    await screen.findByText('54,321');
    expect(chart('By website').labels).toEqual(['Duncit Main Website', 'New site']);
    expect(chart('By page').labels).toEqual(['/', 'Other pages']);
    expect(chart('By screen').labels).toEqual(['Phone', 'WATCH']);
    expect(chart('By component').labels).toEqual(['Diwali: Promotional popup', 'Announcement bar', 'Old: GONE_TYPE']);
    expect(chart('By campaign').series.map(([name]) => name)).toEqual(['Impressions', 'Clicks', 'Conversions']);
    expect(screen.getByTestId('website-campaigns-by-variant-empty')).toBeInTheDocument();
    const [first, second] = await rowsOf('By campaign');
    expect(first.getByTestId('cell-ctr')).toHaveTextContent('8%');
    expect(first.getByTestId('cell-conversion_rate')).toHaveTextContent('2.5%');
    expect(second.getByTestId('cell-ctr')).toHaveTextContent('—');
    expect(first.getByTestId('cell-submissions')).toHaveTextContent('12');
  });

  it('draws the first ten of a long list, and lists all of it', async () => {
    const pages = Array.from({ length: 12 }, (_, index) => makeCampaignFigures(`/page-${index}`));
    open('campaigns', [campaigns({ by_page: pages })]);
    await screen.findByText('54,321');
    expect(chart('By page').labels).toHaveLength(10);
    expect(await rowsOf('By page')).toHaveLength(12);
  });

  it('is of one campaign on its own page, which is not split by campaign', async () => {
    const asked: Asked = [];
    renderCampaigns(<WebsiteCampaignDetailPage />, {
      mocks: [campaigns({ by_variant: [makeCampaignFigures('A', { label: 'A: Control' })] }, asked), answer(WEBSITE_CAMPAIGN, { record: makeCampaign() }), permissionsMock(), sitesMock()],
      entry: `/campaigns/website/c1?selectedtab=analytics${WINDOW}`,
      path: '/campaigns/website/:id',
    });
    await screen.findByText('54,321');
    expect(asked[0]).toEqual({ input: { from: '2026-11-01', to: '2026-11-02', id: 'c1' } });
    expect(chart('By variant').labels).toEqual(['A: Control']);
    expect(charts.has('By campaign')).toBe(false);
  });

  it('is of the websites and the days that are picked, kept in the address', async () => {
    const asked: Asked = [];
    open('campaigns', [campaigns({}, asked)], `${WINDOW}&sites=ADS,NOWHERE`);
    await screen.findByText('54,321');
    expect(asked[0].input).toEqual({ from: '2026-11-01', to: '2026-11-02', sites: ['ADS'] });
    const picker = within(screen.getByTestId('analytics-sites')).getByRole('combobox');
    expect(picker).toHaveTextContent('Duncit Ads');
    fireEvent.mouseDown(picker);
    fireEvent.click(await screen.findByRole('option', { name: /Duncit Partner/ }));
    await waitFor(() => expect(asked.at(-1)?.input).toMatchObject({ sites: ['ADS', 'PARTNERS'] }));
    expect(whereabouts()).toContain('sites=ADS%2CPARTNERS');
    fireEvent.click(screen.getByRole('option', { name: /Duncit Partner/ }));
    await waitFor(() => expect(whereabouts()).toContain('sites=ADS'));
    fireEvent.click(screen.getByRole('option', { name: /Duncit Ads/ }));
    await waitFor(() => expect(whereabouts()).not.toContain('sites='));
    expect(picker).toHaveTextContent('All websites');
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /7 days/ }));
    await waitFor(() => expect(asked.at(-1)?.input.from).not.toBe('2026-11-01'));
  });

  it('says when nothing was counted, and when it could not be', async () => {
    const none = makeCampaignFigures('total', { impressions: 0, clicks: 0, submissions: 0, dismissals: 0 });
    const { unmount } = open('campaigns', [campaigns({ totals: none })]);
    expect(await screen.findByText('Nothing was counted in these days')).toBeInTheDocument();
    expect(charts.size).toBe(0);
    unmount();
    open('campaigns', [refuse(WEBSITE_CAMPAIGN_ANALYTICS, 'The days are too many.')]);
    expect(await screen.findByText('The days are too many.')).toBeInTheDocument();
  });
});

describe('what occasions did', () => {
  it('is totalled, split, and shown with how long each was up', async () => {
    const asked: Asked = [];
    open('occasions', [occasions({}, asked)]);
    expect(await screen.findByText('98,765')).toBeInTheDocument();
    expect(asked[0]).toEqual({ input: { from: '2026-11-01', to: '2026-11-02' } });
    expect(chart('By day')).toEqual({
      labels: ['1 Nov 2026'],
      series: [
        ['Visits it could show on', [7]],
        ['Impressions', [5]],
        ['Interactions', [1]],
      ],
    });
    expect(chart('How long it showed')).toEqual({ labels: ['Diwali lights'], series: [['Hours', [47.5]]] });
    expect(chart('By occasion').labels).toEqual(['Diwali lights']);
    expect(chart('By screen').labels).toEqual(['Desktop']);
    expect(chart('By component').labels).toEqual(['Confetti']);
    const [row] = await rowsOf('By occasion');
    expect(row.getByTestId('cell-eligible_visits')).toHaveTextContent('5000');
    expect(row.getByTestId('cell-dismissals')).toHaveTextContent('30');
  });

  it('is of one occasion on its own page', async () => {
    const asked: Asked = [];
    renderCampaigns(<WebsiteOccasionDetailPage />, {
      mocks: [occasions({ durations: [] }, asked), answer(WEBSITE_OCCASION, { record: makeOccasion() }), answer(WEBSITE_OCCASION_TYPES, { websiteOccasionTypes: [] }), permissionsMock(), sitesMock()],
      entry: `/occasions/website/o1?selectedtab=analytics${WINDOW}`,
      path: '/occasions/website/:id',
    });
    await screen.findByText('98,765');
    expect(asked[0].input).toMatchObject({ id: 'o1' });
    expect(charts.has('By occasion')).toBe(false);
    expect(charts.has('How long it showed')).toBe(false);
    expect(screen.getByText('Nothing was counted here.')).toBeInTheDocument();
  });

  it('is shown for one that was up and that nobody came to', async () => {
    const none = makeOccasionFigures('total', { eligible_visits: 0, impressions: 0, interactions: 0 });
    const { unmount } = open('occasions', [occasions({ totals: none })]);
    expect(await screen.findByRole('img', { name: 'How long it showed' })).toBeInTheDocument();
    unmount();
    open('occasions', [occasions({ totals: none, durations: [] })]);
    expect(await screen.findByText('Nothing was counted in these days')).toBeInTheDocument();
  });

  it('says when it could not be read', async () => {
    open('occasions', [refuse(WEBSITE_OCCASION_ANALYTICS, 'Counting failed')]);
    expect(await screen.findByText('Counting failed')).toBeInTheDocument();
  });
});

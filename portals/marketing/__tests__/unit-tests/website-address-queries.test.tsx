import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { MockedResponse } from '@apollo/client/testing';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderCampaigns, whereabouts } from '../campaign-testkit';
import { answer, componentsMock, makeCampaign, makeCampaignFigures, makeOccasion, permissionsMock, sitesMock } from '../mocks/website-experience.mock';

vi.mock('react-chartjs-2', () => {
  const stub = (props: { 'aria-label': string }) => <div role="img" aria-label={props['aria-label']} />;
  return { Bar: stub, Line: stub, Doughnut: stub };
});
vi.mock('@duncit/table', async () => (await import('../mocks/competitors.mock')).competitorTable());

import WebsiteCampaignsPage from '../../src/pages/website-campaigns';
import WebsiteCampaignDetailPage from '../../src/pages/website-campaigns/detail';
import WebsiteCampaignEditorPage from '../../src/pages/website-campaigns/editor';
import { DUPLICATE_WEBSITE_CAMPAIGN, WEBSITE_CAMPAIGN, WEBSITE_CAMPAIGN_ANALYTICS } from '../../src/pages/website-campaigns/queries';
import WebsiteOccasionDetailPage from '../../src/pages/website-occasions/detail';
import { WEBSITE_OCCASION, WEBSITE_OCCASION_TYPES } from '../../src/pages/website-occasions/queries';

/**
 * The address changes inside a React transition. A query that reads it directly
 * goes back and forth between the old and the new address, and asks again each
 * time, until the move is done. Every page here asks once.
 */

type Asked = Record<string, unknown>[];
/** More than any page may ask, so that asking too often is seen and not refused. */
const PLENTY = 1000;

const campaigns = (asked: Asked) => answer(WEBSITE_CAMPAIGN, ({ id }) => ({ record: makeCampaign({ id: String(id), name: `Campaign ${id}` }) }), asked, PLENTY);
const occasions = (asked: Asked) => answer(WEBSITE_OCCASION, ({ id }) => ({ record: makeOccasion({ id: String(id), name: `Occasion ${id}` }) }), asked, PLENTY);
const typesMock = () => answer(WEBSITE_OCCASION_TYPES, { websiteOccasionTypes: [{ __typename: 'WebsiteOccasionType', key: 'DIWALI', name: 'Diwali', movable: true }] });

/** Outside `act`, as a browser does it: the move is free to interleave with the answers. */
async function asABrowser(press: () => void): Promise<void> {
  const env = globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean };
  env.IS_REACT_ACT_ENVIRONMENT = false;
  press();
  await new Promise((resolve) => setTimeout(resolve, 300));
  env.IS_REACT_ACT_ENVIRONMENT = true;
}

const open = (page: ReactNode, mocks: MockedResponse[], entry: string, path: string) =>
  renderCampaigns(
    <>
      <Link to={path.replace(':id', 'second')}>Go to the second</Link>
      {page}
    </>,
    { mocks: [...mocks, permissionsMock(), sitesMock()], entry, path },
  );

const ids = (asked: Asked) => asked.map(({ id }) => id);

describe('moving from one record to another', () => {
  it('reads each campaign once', async () => {
    const asked: Asked = [];
    open(<WebsiteCampaignDetailPage />, [campaigns(asked)], '/campaigns/website/first', '/campaigns/website/:id');
    expect(await screen.findByRole('heading', { name: 'Campaign first' })).toBeInTheDocument();
    await asABrowser(() => screen.getByText('Go to the second').click());
    expect(await screen.findByRole('heading', { name: 'Campaign second' })).toBeInTheDocument();
    expect(ids(asked)).toEqual(['first', 'second']);
  });

  it('reads each occasion once', async () => {
    const asked: Asked = [];
    open(<WebsiteOccasionDetailPage />, [occasions(asked), typesMock()], '/occasions/website/first', '/occasions/website/:id');
    expect(await screen.findByRole('heading', { name: 'Occasion first' })).toBeInTheDocument();
    await asABrowser(() => screen.getByText('Go to the second').click());
    expect(await screen.findByRole('heading', { name: 'Occasion second' })).toBeInTheDocument();
    expect(ids(asked)).toEqual(['first', 'second']);
  });

  it('reads each campaign once in the editor', async () => {
    const asked: Asked = [];
    open(<WebsiteCampaignEditorPage />, [campaigns(asked), componentsMock()], '/campaigns/website/first/edit', '/campaigns/website/:id/edit');
    expect(await screen.findByDisplayValue('Campaign first')).toBeInTheDocument();
    await asABrowser(() => screen.getByText('Go to the second').click());
    expect(await screen.findByDisplayValue('Campaign second')).toBeInTheDocument();
    expect(ids(asked)).toEqual(['first', 'second']);
  });

  it('opens a copy without reading what it was made from again', async () => {
    const asked: Asked = [];
    open(
      <WebsiteCampaignDetailPage />,
      [campaigns(asked), answer(DUPLICATE_WEBSITE_CAMPAIGN, { record: makeCampaign({ id: 'copy', name: 'Campaign copy' }) })],
      '/campaigns/website/first',
      '/campaigns/website/:id',
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Duplicate' }));
    await screen.findByRole('dialog');
    const yes = screen.getAllByRole('button', { name: 'Duplicate' }).at(-1);
    await asABrowser(() => yes?.click());
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/website/copy'));
    expect(await screen.findByRole('heading', { name: 'Campaign copy' })).toBeInTheDocument();
    expect(ids(asked)).toEqual(['first', 'copy']);
  });
});

describe('changing the days of the figures', () => {
  it('asks once for the new days', async () => {
    const asked: { input: Record<string, unknown> }[] = [];
    const figures = {
      __typename: 'WebsiteCampaignAnalytics',
      from: '2026-11-01',
      to: '2026-11-02',
      totals: makeCampaignFigures('total', { impressions: 54321 }),
      by_campaign: [],
      by_site: [],
      by_page: [],
      by_device: [],
      by_component: [],
      by_variant: [],
      by_day: [],
    };
    const path = '/campaigns/website';
    open(
      <WebsiteCampaignsPage />,
      [answer(WEBSITE_CAMPAIGN_ANALYTICS, { websiteCampaignAnalytics: figures }, asked as never, PLENTY)],
      `${path}?selectedtab=analytics&from=2026-11-01&to=2026-11-02`,
      path,
    );
    expect(await screen.findByText('54,321')).toBeInTheDocument();
    expect(asked).toEqual([{ input: { from: '2026-11-01', to: '2026-11-02' } }]);
    await asABrowser(() => screen.getByRole('button', { name: '7 days' }).click());
    expect(await screen.findByText('54,321')).toBeInTheDocument();
    expect(asked).toHaveLength(2);
    expect(whereabouts()).toContain(`from=${asked[1].input.from}&to=${asked[1].input.to}`);
    expect(asked[1].input.from).not.toBe('2026-11-01');
  });
});

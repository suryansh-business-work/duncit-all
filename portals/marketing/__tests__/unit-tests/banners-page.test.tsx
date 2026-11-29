import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { Route } from 'react-router';
import { renderWithProviders } from '../testkit';
import { __setTableRows } from './table-mock';
import type { PodBannerRow } from '../../src/pages/banners-page/queries';

vi.mock('@duncit/table', async () => import('./table-mock'));
const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_MANAGER'] as string[] }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: userCtx.roles } }),
}));
vi.mock('../../src/pages/activity-page/RunsGuide', () => ({ default: () => null }));

import BannersPage from '../../src/pages/banners-page';

const row = (over: Partial<PodBannerRow> = {}): PodBannerRow => ({
  id: 'b1',
  name: 'Sunset run · Portrait',
  pod_title: 'Sunset run',
  club_name: 'Run Club',
  city_name: 'Pune',
  engine: 'TEMPLATE',
  size: 'PORTRAIT',
  image_url: 'https://ik.imagekit.io/duncit/banners/b1.jpg',
  created_by_name: 'Asha',
  created_at: '2026-11-28T10:00:00.000Z',
  ...over,
});

const mount = () =>
  renderWithProviders(<BannersPage />, {
    initialEntries: ['/studio/banners'],
    routes: (
      <>
        <Route path="/studio/banners" element={<BannersPage />} />
        <Route path="/studio/banners/new" element={<div>new-banner-route</div>} />
        <Route path="/studio/banners/:id" element={<div>banner-detail-route</div>} />
      </>
    ),
  });

beforeEach(() => {
  userCtx.roles = ['MARKETING_MANAGER'];
  __setTableRows([row(), row({ id: 'b2', name: 'Chat layout', engine: 'CUSTOM', size: 'STORY', city_name: '' })]);
});

afterEach(() => {
  __setTableRows([]);
  vi.clearAllMocks();
});

describe('Banners list', () => {
  it('lists each banner with its picture, pod, size with pixels and how it was designed', async () => {
    mount();
    const rows = await screen.findAllByTestId('table-row');
    expect(within(rows[0]).getByRole('img', { name: 'Banner: Sunset run · Portrait' })).toHaveAttribute('src', 'https://ik.imagekit.io/duncit/banners/b1.jpg');
    expect(within(rows[0]).getByTestId('cell-pod_title')).toHaveTextContent('Run Club · Pune');
    expect(within(rows[0]).getByTestId('cell-size')).toHaveTextContent('Portrait · 1080 × 1350');
    expect(within(rows[0]).getByTestId('cell-engine')).toHaveTextContent('Duncit style');
    expect(within(rows[1]).getByTestId('cell-size')).toHaveTextContent('Story · 1080 × 1920');
    expect(within(rows[1]).getByTestId('cell-engine')).toHaveTextContent('AI chat layout');
    // A pod without a city shows only its club, with no dangling separator.
    expect(within(rows[1]).getByTestId('cell-pod_title')).toHaveTextContent(/Run Club$/);
  });

  it('opens a banner from its row', async () => {
    mount();
    await screen.findAllByTestId('table-row');
    fireEvent.click(screen.getByText('rowclick-1'));
    expect(await screen.findByText('banner-detail-route')).toBeInTheDocument();
  });

  it('goes to New banner from the header', async () => {
    mount();
    fireEvent.click(screen.getByTestId('banners-new'));
    expect(await screen.findByText('new-banner-route')).toBeInTheDocument();
  });

  it('lets a reader browse but not make a banner', async () => {
    userCtx.roles = ['MARKETING_READER'];
    mount();
    await screen.findAllByTestId('table-row');
    expect(screen.queryByTestId('banners-new')).not.toBeInTheDocument();
  });

  it('says so when no banner was made yet', async () => {
    __setTableRows([]);
    mount();
    expect(await screen.findByTestId('table-empty')).toHaveTextContent('No banners yet. Press New banner to make the first one.');
  });
});

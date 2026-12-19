import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/** One onboarded venue's tabs. Each tab's content has its own specs; here it shows what it was given. */
const session = vi.hoisted(() => ({ user: null as { roles: string[] } | null }));

vi.mock('@duncit/user-context', async (original) => ({ ...(await original<typeof import('@duncit/user-context')>()), useUserData: () => session }));
vi.mock('./VenueOverviewCard', () => ({ default: () => <div>Overview content</div> }));
vi.mock('./VenuePodsTab', () => ({ default: ({ venueId }: { venueId: string }) => <div>Pods of {venueId}</div> }));
vi.mock('@duncit/shell', async (original) => ({
  ...(await original<typeof import('@duncit/shell')>()),
  BannerKitPanel: ({ id }: { id: string }) => <div>Kit of {id}</div>,
  PodBannersPanel: ({ filter }: { filter: { value: string } }) => <div>Banners of {filter.value}</div>,
}));
vi.mock('@duncit/venue-smart/cameras', () => ({ AdminVenueLive: ({ venueId }: { venueId: string }) => <div data-testid="live">{venueId}</div> }));
vi.mock('@duncit/venue-smart/plans', () => ({
  AdminVenuePlan: ({ venueId, posOrigin, canRecord }: { venueId: string; posOrigin: string; canRecord: boolean }) => (
    <div data-testid="plan">{[venueId, posOrigin, String(canRecord)].join(' | ')}</div>
  ),
}));

import { VENUE_DETAILS } from './queries';
import VenueDetailsPage from './VenueDetailsPage';

const VENUE = {
  __typename: 'Venue',
  id: 'v-1',
  venue_name: 'Cafe Chaupal',
  venue_type: 'CAFE',
  description: '',
  cover_image_url: null,
  capacity: 40,
  status: 'APPROVED',
  city: 'Lucknow',
  state: 'Uttar Pradesh',
  locality: 'Gomti Nagar',
  country: 'India',
  postal_code: '226010',
  address_line1: 'Vibhuti Khand',
  owner_name: 'Asha',
  owner_email: 'owner@example.com',
  owner_phone: '9000000000',
  tags: [],
  submitted_at: null,
  approved_at: null,
};

const answer = (venue: unknown) => ({ request: { query: VENUE_DETAILS, variables: { venue_doc_id: 'v-1' } }, result: { data: { venue } } });

const mount = (tab: string, venue: unknown = VENUE) =>
  render(
    <MockedProvider mocks={[answer(venue)]}>
      <MemoryRouter initialEntries={[`/venues/v-1?selectedtab=${tab}`]}>
        <Routes>
          <Route path="/venues" element={<p>The list</p>} />
          <Route path="/venues/:venueId" element={<VenueDetailsPage />} />
        </Routes>
      </MemoryRouter>
    </MockedProvider>,
  );

beforeEach(() => {
  session.user = { roles: ['ONBOARDING_MANAGER'] };
});

describe('VenueDetailsPage', () => {
  it('opens the venue’s plan with its POS link on the Partners console', async () => {
    mount('plan');
    expect(await screen.findByTestId('plan')).toHaveTextContent('v-1 | http://localhost:2005 | true');
    // How its live camera picture travels is on the same tab.
    expect(screen.getByTestId('live')).toHaveTextContent('v-1');
    expect(screen.getByRole('tab', { name: 'Plan & usage' })).toHaveAttribute('aria-selected', 'true');
  });

  it('keeps recording money from a reader who may not', async () => {
    session.user = null;
    mount('plan');
    expect(await screen.findByTestId('plan')).toHaveTextContent('false');
  });

  it.each([
    ['overview', 'Overview content'],
    ['pods', 'Pods of v-1'],
    ['bannerKit', 'Kit of v-1'],
    ['banners', 'Banners of v-1'],
  ])('keeps the %s tab', async (tab, content) => {
    mount(tab);
    expect(await screen.findByText(content)).toBeInTheDocument();
  });

  it('goes back to the list', async () => {
    mount('overview', { ...VENUE, venue_name: '' });
    expect(await screen.findByText('Untitled venue')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to venues' }));
    expect(await screen.findByText('The list')).toBeInTheDocument();
  });

  it('says when there is no such venue', async () => {
    mount('overview', null);
    expect(await screen.findByText('Venue not found.')).toBeInTheDocument();
  });
});

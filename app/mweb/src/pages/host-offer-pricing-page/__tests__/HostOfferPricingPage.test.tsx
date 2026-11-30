import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { gql } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MY_VENUE_PRICING_INCLUSION_SDL } from '@duncit/utils';
import HostOfferPricingPage from '..';

const userInfo = vi.fn();
vi.mock('../../../user-info/useUserInfo', () => ({ useUserInfo: () => userInfo() }));

/** The host's own switches: GST left to follow the venue, commission set on top. */
const ownMock = {
  request: { query: gql(MY_VENUE_PRICING_INCLUSION_SDL) },
  result: {
    data: {
      myVenuePricingInclusion: {
        __typename: 'VenuePricingInclusion',
        venue_gst_inclusive: null,
        venue_commission_inclusive: false,
      },
      venuePricingInclusionDefaults: {
        __typename: 'VenuePricingInclusionDefaults',
        gst_inclusive: true,
        commission_inclusive: true,
      },
    },
  },
};

const renderPage = () =>
  render(
    <MockedProvider mocks={[ownMock]}>
      <MemoryRouter initialEntries={['/host/offer-pricing']}>
        <Routes>
          <Route path="/host/offer-pricing" element={<HostOfferPricingPage />} />
          <Route path="/" element={<span data-testid="home" />} />
        </Routes>
      </MemoryRouter>
    </MockedProvider>
  );

describe('HostOfferPricingPage', () => {
  beforeEach(() => userInfo.mockReset());

  it('shows a host their own venue-offer pricing switches under the option’s title', async () => {
    userInfo.mockReturnValue({ me: { roles: ['USER', 'HOST'] }, loading: false });
    renderPage();
    expect(screen.getByTestId('studio-page-header-title')).toHaveTextContent('Venue Offer Pricing');
    // The card reads the host's own switches and saves them as the host's (level HOST).
    expect(await screen.findByTestId('host-pricing-inclusion')).toBeInTheDocument();
    expect(screen.queryByTestId('home')).not.toBeInTheDocument();
  });

  it('holds the card back while the account is still loading', () => {
    userInfo.mockReturnValue({ me: undefined, loading: true });
    renderPage();
    expect(screen.getByTestId('host-offer-pricing-page-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('host-pricing-inclusion')).not.toBeInTheDocument();
    expect(screen.queryByTestId('home')).not.toBeInTheDocument();
  });

  it.each([
    ['a member who is not a host', { roles: ['USER', 'VENUE_OWNER'] }],
    ['an account with no roles', {}],
  ])('sends %s home', (_who, me) => {
    userInfo.mockReturnValue({ me, loading: false });
    renderPage();
    expect(screen.getByTestId('home')).toBeInTheDocument();
    expect(screen.queryByTestId('host-offer-pricing-page')).not.toBeInTheDocument();
  });
});

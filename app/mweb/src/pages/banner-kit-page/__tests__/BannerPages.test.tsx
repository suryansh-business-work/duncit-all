import { render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BannerKitPage from '../BannerKitPage';
import BannersPage from '../BannersPage';
import { MY_VENUES_SWITCHER } from '../../venue-manage-page/queries';
import { SELECTED_VENUE_KEY } from '../../../hooks/useSelectedVenue';

const card = vi.fn();
vi.mock('../BannerKitCard', () => ({
  default: (props: { entity: string; venueId: string }) => {
    card(props);
    return <div data-testid="banner-kit-card" />;
  },
}));

const pods = vi.fn();
vi.mock('../PodBannersCard', () => ({
  default: (props: { filter: { field: string; value: string } }) => {
    pods(props.filter);
    return <div data-testid="pod-banners-card" />;
  },
}));

let me: { user_id: string } | undefined = { user_id: 'u-host' };
vi.mock('../../../user-info/useUserInfo', () => ({ useUserInfo: () => ({ me }) }));

const venue = (id: string, venue_name: string) => ({ __typename: 'Venue', id, venue_name, city: 'Lucknow', status: 'APPROVED' });
const venuesMock = (myVenues: unknown[]) => ({ request: { query: MY_VENUES_SWITCHER }, result: { data: { myVenues } } });
const TWO_VENUES = venuesMock([venue('v-turf', 'Turf'), venue('v-hall', 'Hall')]);

function renderWith(ui: ReactElement, mocks: unknown[] = [TWO_VENUES]) {
  return render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks as never}>
      <MemoryRouter>{ui}</MemoryRouter>
    </MockedProvider>,
  );
}

afterEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  me = { user_id: 'u-host' };
});

describe('BannerKitPage', () => {
  it('gives a host their own kit, with no venue switcher', () => {
    renderWith(<BannerKitPage entity="HOST" />);
    expect(screen.getByTestId('host-banner-kit-page')).toBeInTheDocument();
    expect(card).toHaveBeenCalledWith({ entity: 'HOST', venueId: '' });
    expect(screen.queryByTestId('venue-switcher')).not.toBeInTheDocument();
  });

  it('gives a venue the picked venue’s kit, once the list is in', async () => {
    localStorage.setItem(SELECTED_VENUE_KEY, 'v-hall');
    renderWith(<BannerKitPage entity="VENUE" />);
    expect(screen.getByTestId('venue-page-frame-loading')).toBeInTheDocument();
    expect(await screen.findByTestId('venue-banner-kit-page')).toBeInTheDocument();
    expect(screen.getByTestId('venue-switcher')).toBeInTheDocument();
    expect(card.mock.calls.map(([props]) => props)).toEqual([{ entity: 'VENUE', venueId: 'v-hall' }]);
  });

  it('says so when the owner has no venue yet', async () => {
    renderWith(<BannerKitPage entity="VENUE" />, [venuesMock([])]);
    expect(await screen.findByTestId('no-venues-alert')).toBeInTheDocument();
    expect(card).not.toHaveBeenCalled();
  });

  it('shows a failed venue list', async () => {
    renderWith(<BannerKitPage entity="VENUE" />, [{ request: { query: MY_VENUES_SWITCHER }, error: new Error('Network down') }]);
    expect(await screen.findByTestId('venue-page-frame-error')).toHaveTextContent('Network down');
    expect(card).not.toHaveBeenCalled();
  });
});

describe('BannersPage', () => {
  it('lists the pods the host runs, by their account id', () => {
    renderWith(<BannersPage entity="HOST" />);
    expect(screen.getByTestId('host-banners-page')).toBeInTheDocument();
    expect(pods).toHaveBeenCalledWith({ field: 'host_user_id', value: 'u-host' });
  });

  it('waits for the account before listing a host’s pods', () => {
    me = undefined;
    renderWith(<BannersPage entity="HOST" />);
    expect(pods).toHaveBeenCalledWith({ field: 'host_user_id', value: '' });
  });

  it('lists the picked venue’s pods', async () => {
    renderWith(<BannersPage entity="VENUE" />);
    expect(await screen.findByTestId('venue-banners-page')).toBeInTheDocument();
    expect(pods).toHaveBeenLastCalledWith({ field: 'venue_id', value: 'v-turf' });
  });
});

import '@testing-library/jest-dom/vitest';
import type { ReactElement } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';

const navigate = vi.fn();
vi.mock('react-router', async (importOriginal) => ({
  // Spread, not replace: a factory mock IS the module, so every export it does
  // not name arrives as undefined — which is how useSearchParams became 'No
  // export is defined on the mock' the day a shared component started paging
  // through the URL.
  ...(await importOriginal<typeof import('react-router')>()),
  useNavigate: () => navigate,
}));

import ClubsPage, { ALL_CLUBS } from '../ClubsPage';
import { NEAR_CLUBS } from '../clubs-page/useNearClubIds';
import { ACTIVE_ADS } from '../../components/ads/useActiveAds';
import { SEARCH_CATEGORIES } from '../search-page/queries';
import { OPEN_LOCATION_PICKER_EVENT } from '../../components/app-header/queries';
import { DuncitLocalizationProvider } from '@duncit/app-settings';

const club = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  club_id: `pub-${id}`,
  club_name: `Club ${id}`,
  club_description: `Desc ${id}`,
  category_id: 'cat-a',
  super_category_id: 's1',
  location_id: 'loc-1',
  locality: 'Kothrud',
  club_feature_images_and_videos: [],
  ...over,
});

const categoriesData = [
  { id: 'cat-a', name: 'Badminton', slug: 'badminton', icon: null, level: 'CATEGORY', parent_id: 's1' },
  { id: 'cat-b', name: 'Tennis', slug: 'tennis', icon: null, level: 'CATEGORY', parent_id: 's1' },
];

const catMock = {
  request: { query: SEARCH_CATEGORIES },
  result: { data: { categories: categoriesData } },
};

const adMock = (ads: unknown[] = []) => ({
  request: { query: ACTIVE_ADS, variables: { position: 'CLUB_LIST' } },
  result: { data: { activeAds: ads } },
});

const allClubsMock = (
  vars: { locationId: string | undefined; locality: string | undefined },
  clubs: unknown[],
  pods: unknown[] = [],
) => ({
  request: { query: ALL_CLUBS, variables: vars },
  result: {
    data: {
      superCategories: [{ id: 's1', slug: 'sports' }],
      locations: [{ id: 'loc-1', location_name: 'Pune', city: 'Pune', location_image: null }],
      clubs,
      pods,
    },
  },
});

const noVars = { locationId: undefined, locality: undefined };

// The opened city lives in `?city=`; by default the page opens inside Pune so
// its clubs are listed. Pass '/clubs' to land on the city cards instead.
const setup = (mocks: unknown[], ui: ReactElement, entry = '/clubs?city=loc-1') =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks as never}>
      <MemoryRouter initialEntries={[entry]}>
        <DuncitLocalizationProvider>
          {ui}
        </DuncitLocalizationProvider>
      </MemoryRouter>
    </MockedProvider>,
  );

afterEach(() => {
  vi.clearAllMocks();
});

describe('ClubsPage', () => {
  it('shows the loading spinner before data resolves', () => {
    setup([allClubsMock(noVars, []), catMock, adMock()], <ClubsPage />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('renders the header, clubs and pod counts', async () => {
    setup(
      [
        allClubsMock(noVars, [club('1'), club('2')], [
          { id: 'p1', club_id: '1' },
          { id: 'p2', club_id: '1' },
        ]),
        catMock,
        adMock(),
      ],
      <ClubsPage />,
    );
    expect(await screen.findByText('Club 1')).toBeInTheDocument();
    expect(screen.getByText('Club 2')).toBeInTheDocument();
    // sorted + pod count chip: Club 1 has 2 pods, Club 2 has 0
    expect(screen.getByText('2 pods')).toBeInTheDocument();
    expect(screen.getByText('0 pods')).toBeInTheDocument();
    // The page title is visually hidden but still names the page.
    expect(screen.getByTestId('clubs-page-title')).toHaveTextContent('Clubs');
    // Inside the opened city, clubs are grouped under their locality.
    expect(screen.getByTestId('clubs-locality-heading-title')).toHaveTextContent('Kothrud');
  });

  it('lists the city cards first and opens a city to show its clubs', async () => {
    setup([allClubsMock(noVars, [club('1'), club('2')]), catMock, adMock()], <ClubsPage />, '/clubs');
    const cityCard = await screen.findByRole('button', { name: 'Pune' });
    expect(screen.getByText('2 clubs')).toBeInTheDocument();
    expect(screen.queryByText('Club 1')).not.toBeInTheDocument();

    fireEvent.click(cityCard);
    expect(await screen.findByText('Club 1')).toBeInTheDocument();
    expect(screen.getByText('Club 2')).toBeInTheDocument();
    expect(screen.getByTestId('clubs-city-heading-title')).toHaveTextContent('Pune');

    // "All cities" returns to the city cards.
    fireEvent.click(screen.getByRole('button', { name: 'All cities' }));
    expect(await screen.findByRole('button', { name: 'Pune' })).toBeInTheDocument();
    expect(screen.queryByText('Club 1')).not.toBeInTheDocument();
  });

  it('renders category chips and filters by a selected chip', async () => {
    setup(
      [
        allClubsMock(noVars, [
          club('1', { category_id: 'cat-a' }),
          club('2', { category_id: 'cat-b', club_name: 'Club 2' }),
        ]),
        catMock,
        adMock(),
      ],
      <ClubsPage />,
    );
    expect(await screen.findByText('Club 1')).toBeInTheDocument();
    // Badminton chip appears (category-level)
    fireEvent.click(screen.getByRole('button', { name: 'Badminton' }));
    await waitFor(() => expect(screen.queryByText('Club 2')).not.toBeInTheDocument());
    expect(screen.getByText('Club 1')).toBeInTheDocument();
  });

  it('lists the category chips by name, whatever order the server sends them in', async () => {
    const reversed = { request: catMock.request, result: { data: { categories: [...categoriesData].reverse() } } };
    setup([allClubsMock(noVars, [club('1')]), reversed, adMock()], <ClubsPage />);

    const tennis = await screen.findByRole('button', { name: 'Tennis' });
    const badminton = screen.getByRole('button', { name: 'Badminton' });

    expect(badminton.compareDocumentPosition(tennis) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('filters clubs by the search input and shows the empty state', async () => {
    setup(
      [allClubsMock(noVars, [club('1'), club('2')]), catMock, adMock()],
      <ClubsPage />,
    );
    await screen.findByText('Club 1');
    fireEvent.change(screen.getByPlaceholderText('Search clubs'), {
      target: { value: 'zzz-no-match' },
    });
    expect(await screen.findByText('No clubs found.')).toBeInTheDocument();
  });

  it('adds the clubs the server finds under another spelling', async () => {
    setup(
      [
        allClubsMock(noVars, [club('1', { club_name: 'Lucknow Badminton' }), club('2', { club_name: 'Chess' })]),
        catMock,
        adMock(),
        { request: { query: NEAR_CLUBS, variables: { search: 'badmintan' } }, result: { data: { clubs: [{ id: '1' }] } } },
      ],
      <ClubsPage />,
    );
    const box = (await screen.findAllByPlaceholderText('Search clubs'))[0];
    await screen.findByText('Chess');
    fireEvent.change(box, { target: { value: 'badmintan' } });
    expect(await screen.findByText('No clubs found.')).toBeInTheDocument();
    expect(await screen.findByText('Lucknow Badminton')).toBeInTheDocument();
    expect(screen.queryByText('Chess')).not.toBeInTheDocument();
  });

  it('navigates to the club detail on open', async () => {
    setup([allClubsMock(noVars, [club('9')]), catMock, adMock()], <ClubsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Club 9, Kothrud' }));
    expect(navigate).toHaveBeenCalledWith('/club/pub-9');
  });

  it('files a club with no locality under Other areas', async () => {
    setup([allClubsMock(noVars, [club('3', { locality: '' })]), catMock, adMock()], <ClubsPage />);
    expect(await screen.findByTestId('clubs-locality-heading-title')).toHaveTextContent('Other areas');
  });

  it("opens the club's next pod from its card", async () => {
    const pod = { id: 'p1', pod_id: 'pod-1', club_id: '9', club_slug: 'pub-9', pod_title: 'Open Court' };
    setup([allClubsMock(noVars, [club('9')], [pod]), catMock, adMock()], <ClubsPage />);
    fireEvent.click(await screen.findByTestId('pod-card-pod-1'));
    expect(navigate).toHaveBeenCalledWith('/club/pub-9/pod/pod-1');
  });

  it('shows the error alert when the query fails', async () => {
    setup(
      [
        { request: { query: ALL_CLUBS, variables: noVars }, error: new Error('boom') },
        catMock,
        adMock(),
      ],
      <ClubsPage />,
    );
    expect(await screen.findByText('boom')).toBeInTheDocument();
  });

  it('shows the no-clubs-at-location state and resets on button tap', async () => {
    const dispatchSpy = vi.spyOn(globalThis, 'dispatchEvent');
    setup(
      [allClubsMock({ locationId: 'loc-1', locality: undefined }, []), catMock, adMock()],
      <ClubsPage locationId="loc-1" />,
    );
    expect(
      await screen.findByText('No Clubs operating at the selected location,'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reset Location' }));
    expect(
      dispatchSpy.mock.calls.some(([e]) => (e as CustomEvent).type === OPEN_LOCATION_PICKER_EVENT),
    ).toBe(true);
    dispatchSpy.mockRestore();
  });

  it('scopes category chips to the header super category', async () => {
    setup(
      [allClubsMock(noVars, [club('1')]), catMock, adMock()],
      <ClubsPage superCategorySlug="sports" />,
    );
    // super slug 'sports' -> s1; both cat-a/cat-b are under s1
    expect(await screen.findByText('Club 1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Badminton' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tennis' })).toBeInTheDocument();
  });
});

describe('ClubsPage with sign-up interests', () => {
  it("lists the clubs on the viewer's picks first, each half by name", async () => {
    setup(
      [
        allClubsMock(noVars, [
          club('1', { club_name: 'Alpha', matches_interests: false }),
          club('2', { club_name: 'Zulu', matches_interests: true }),
          club('3', { club_name: 'Mike', matches_interests: true }),
        ]),
        catMock,
        adMock(),
      ],
      <ClubsPage />,
    );
    const mike = await screen.findByText('Mike');
    const zulu = screen.getByText('Zulu');
    const alpha = screen.getByText('Alpha');

    expect(mike.compareDocumentPosition(zulu) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(zulu.compareDocumentPosition(alpha) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

import type { ComponentProps } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { gql } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmProvider } from '@duncit/dialogs';
import { STUDIO_APPS_QUERY, STUDIO_OPTION_LIST, STUDIO_SHARED_SECTIONS, VENUE_SMART_FLAGS, type PartnerStudioMode } from '@duncit/utils';
import StudioOptionsPage from '..';
import { MY_VENUES_SWITCHER } from '../../venue-manage-page/queries';
import { SELECTED_VENUE_KEY } from '../../../hooks/useSelectedVenue';

const userInfo = vi.fn();
vi.mock('../../../user-info/useUserInfo', () => ({ useUserInfo: () => userInfo() }));
const autoPodsOn = vi.fn();
const productsOn = vi.fn();
// The server's public flags, where each Studio option's Admin app flag lives (undefined = not loaded yet).
const appFlags = vi.fn();
vi.mock('../../../hooks/useFeatureFlag', () => ({
  useFeatureFlag: (key: string) => (key === 'auto_pods' ? autoPodsOn() : productsOn()),
  usePublicFeatureFlags: () => appFlags(),
}));
const setMode = vi.fn();
vi.mock('@duncit/user-context', () => ({ useUserData: () => ({ logout: vi.fn() }) }));
vi.mock('../../../StudioModeContext', () => ({ useStudioMode: () => ({ mode: 'USER', setMode }) }));

const venuesMock = {
  request: { query: MY_VENUES_SWITCHER },
  result: {
    data: {
      myVenues: [
        { __typename: 'Venue', id: 'v-turf', venue_name: 'Turf', city: 'Lucknow', status: 'APPROVED' },
        { __typename: 'Venue', id: 'v-hall', venue_name: 'Hall', city: 'Kanpur', status: 'APPROVED' },
      ],
    },
  },
  maxUsageCount: Number.POSITIVE_INFINITY,
};

function Where() {
  return <span data-testid="where">{useLocation().pathname}</span>;
}

function renderPage(
  mode: PartnerStudioMode,
  roles: string[],
  verified = true,
  mocks: ComponentProps<typeof MockedProvider>['mocks'] = [venuesMock],
  // The options are the Studio tab; the page itself opens on the dashboard.
  entry = '/options?view=studio',
) {
  userInfo.mockReturnValue({ me: { roles, is_email_verified: verified }, loading: false });
  return render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <MemoryRouter initialEntries={[entry]}>
        <ConfirmProvider>
          <Routes>
            <Route path="/options" element={<StudioOptionsPage mode={mode} />} />
            <Route path="*" element={<Where />} />
          </Routes>
        </ConfirmProvider>
      </MemoryRouter>
    </MockedProvider>,
  );
}

beforeEach(() => {
  autoPodsOn.mockReturnValue(true);
  productsOn.mockReturnValue(true);
  appFlags.mockReturnValue(undefined);
});

function Back() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(-1)}>
      back
    </button>
  );
}

/** The Studio mounted on its real role paths, so a switch can be followed. */
function renderStudio(start: string, roles: string[], verified = true) {
  userInfo.mockReturnValue({ me: { roles, is_email_verified: verified }, loading: false });
  return render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[venuesMock]}>
      <MemoryRouter initialEntries={['/before', start]} initialIndex={1}>
        <ConfirmProvider>
          <Back />
          <Routes>
            <Route path="/host/options" element={<StudioOptionsPage mode="HOST" />} />
            <Route path="/venues/options" element={<StudioOptionsPage mode="VENUE" />} />
            <Route path="/clubs/options" element={<StudioOptionsPage mode="CLUB" />} />
            <Route path="/products/options" element={<StudioOptionsPage mode="ECOMM" />} />
            <Route path="*" element={<Where />} />
          </Routes>
        </ConfirmProvider>
      </MemoryRouter>
    </MockedProvider>,
  );
}

afterEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

/** A studio's catalogue as the apps list it — every option, in group order — then MCP, Help, Gig Jobs and Earn.
 * Venue Smart's options stay hidden here: none of their flags is on until the server says so. */
const appOptionIds = (mode: PartnerStudioMode) => [
  ...STUDIO_OPTION_LIST[mode].filter((option) => !option.featureFlags).map((option) => `studio-option-${option.key}`),
  ...STUDIO_SHARED_SECTIONS.flatMap((section) => section.items.map((item) => `studio-option-${item.key}`)),
];

/** The option rows on screen (not their info buttons, counts or external marks), in order. */
const renderedRows = () =>
  within(screen.getByTestId('studio-options-list'))
    .getAllByTestId(/^studio-option-[a-z-]+$/)
    .map((row) => row.getAttribute('data-testid'))
    .filter((id) => !/-(external|info|count)$/.test(id ?? ''));

describe('StudioOptionsPage', () => {
  // The order Native and the Partner console show too: all three render the
  // one shared catalogue, so this pins mWeb to it option for option.
  it.each([
    ['VENUE', ['VENUE_OWNER']],
    ['HOST', ['HOST']],
    ['CLUB', ['CLUB_ADMIN']],
    ['ECOMM', ['ECOMM_MANAGER']],
  ] as const)('lists the %s options in the shared catalogue’s groups and order, then MCP, Help, Gig Jobs and Earn', (mode, roles) => {
    renderPage(mode, [...roles]);
    expect(renderedRows()).toEqual(appOptionIds(mode));
  });


  it('lists every Host option with its hint, under the entry title', () => {
    renderPage('HOST', ['HOST']);
    expect(screen.getByTestId('studio-page-header-title')).toHaveTextContent('Host Options');
    const list = screen.getByTestId('studio-options-list');
    expect(within(list).getByText('Your Pods')).toBeInTheDocument();
    expect(within(list).getByText('Your published pods: upcoming, live and past')).toBeInTheDocument();
    expect(within(list).getByText('Requested Pods')).toBeInTheDocument();
    expect(within(list).getByText('Draft Pods')).toBeInTheDocument();
    expect(within(list).getByText('Publish Your Host Page')).toBeInTheDocument();
    expect(screen.getByTestId('studio-option-auto-pods')).toBeInTheDocument();
  });

  it('heads each group as the Partner sidebar does, and folds a group away on tap', () => {
    renderPage('VENUE', ['VENUE_OWNER']);
    const headings = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(headings).toEqual(['Insights', 'Venues', 'Pods', 'Requests', 'Food', 'Finance', 'AI assistant', 'Help', 'Gig Jobs', 'Earn']);
    const toggle = screen.getByTestId('studio-group-food-toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens a venue setup page in the app now that it has one, not in the Partner app', () => {
    renderPage('VENUE', ['VENUE_OWNER']);
    fireEvent.click(screen.getByTestId('studio-option-price-rules'));
    expect(screen.getByTestId('where')).toHaveTextContent('/venues/price-rules');
  });

  it('explains an option in a bottom sheet from its info button', async () => {
    renderPage('HOST', ['HOST']);
    fireEvent.click(screen.getByRole('button', { name: 'About Draft Pods' }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText(/Pods you started but did not publish/)).toBeInTheDocument();
    fireEvent.click(within(sheet).getByTestId('studio-info-close'));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('puts the focus in the search box when the header search icon opened it', () => {
    renderPage('HOST', ['HOST'], true, [venuesMock], '/options?search=1');
    expect(screen.getByTestId('studio-search')).toHaveFocus();
  });

  it('leaves the focus alone when the Studio is opened any other way', () => {
    renderPage('HOST', ['HOST']);
    expect(screen.getByTestId('studio-search')).not.toHaveFocus();
  });

  it('searches every studio held by title and synonym, naming each result’s studio', () => {
    renderPage('HOST', ['HOST', 'VENUE_OWNER']);
    fireEvent.change(screen.getByTestId('studio-search'), { target: { value: 'dishes' } });
    const results = within(screen.getByTestId('studio-group-results'));
    expect(results.getByText('Food Menu · Venue')).toBeInTheDocument();
    // The groups give way to the results while searching.
    expect(screen.queryByTestId('studio-group-pods')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('studio-option-food-menu'));
    // A result from another studio switches into it first.
    expect(setMode).toHaveBeenCalledWith('VENUE');
    expect(screen.getByTestId('where')).toHaveTextContent('/venues/food-menu');
  });

  it('says so when nothing matches, and lists the pages opened lately once the search is cleared', () => {
    localStorage.setItem('mweb_studio_recent', JSON.stringify(['HOST:publish']));
    renderPage('HOST', ['HOST']);
    expect(within(screen.getByTestId('studio-group-recent')).getByText('Publish Your Host Page · Host')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('studio-search'), { target: { value: 'zzzz' } });
    expect(screen.getByTestId('studio-search-empty')).toHaveTextContent('Nothing matches “zzzz”');
    fireEvent.click(screen.getByTestId('studio-search-clear'));
    expect(screen.getByTestId('studio-group-recent')).toBeInTheDocument();
  });

  it('remembers a page opened from the Studio among the recent ones', () => {
    renderPage('HOST', ['HOST']);
    fireEvent.click(screen.getByTestId('studio-option-publish'));
    expect(JSON.parse(localStorage.getItem('mweb_studio_recent') ?? '[]')).toEqual(['HOST:publish']);
  });

  it('opens an option’s page when tapped', () => {
    renderPage('HOST', ['HOST']);
    fireEvent.click(screen.getByTestId('studio-option-publish'));
    expect(screen.getByTestId('where')).toHaveTextContent('/host/publish');
  });

  it('drops Auto Pods while its flag is off', () => {
    autoPodsOn.mockReturnValue(false);
    renderPage('CLUB', ['CLUB_ADMIN']);
    expect(screen.getByTestId('studio-option-monitoring')).toBeInTheDocument();
    expect(screen.queryByTestId('studio-option-auto-pods')).not.toBeInTheDocument();
  });

  it('hides an option whose Admin app flag is off, and keeps one the server does not list', () => {
    appFlags.mockReturnValue([{ key: 'app_studio_venue_calendar', enabled: false }]);
    renderPage('VENUE', ['VENUE_OWNER']);
    expect(screen.queryByTestId('studio-option-calendar')).not.toBeInTheDocument();
    expect(screen.getByTestId('studio-option-amenities')).toBeInTheDocument();
  });

  it('hides an option whose Studio flag a staff console switched off, as the Partner app does', () => {
    appFlags.mockReturnValue([{ key: 'studio_venue_food_menu', enabled: false }]);
    renderPage('VENUE', ['VENUE_OWNER']);
    expect(screen.queryByTestId('studio-option-food-menu')).not.toBeInTheDocument();
    expect(screen.getByTestId('studio-option-food-orders')).toBeInTheDocument();
  });

  it('lists Venue Smart once its flags are on, each opening its own mWeb page', () => {
    appFlags.mockReturnValue(Object.values(VENUE_SMART_FLAGS).map((key) => ({ key, enabled: true })));
    renderPage('VENUE', ['VENUE_OWNER']);
    const smart = STUDIO_OPTION_LIST.VENUE.filter((option) => option.group === 'smart');
    expect(renderedRows()).toEqual(expect.arrayContaining(smart.map((option) => `studio-option-${option.key}`)));
    fireEvent.click(screen.getByTestId('studio-option-smart-pos'));
    expect(screen.getByTestId('where')).toHaveTextContent('/venues/smart/pos');
  });

  it('keeps a Venue Smart option hidden while every one of its flags is off', () => {
    appFlags.mockReturnValue([{ key: VENUE_SMART_FLAGS.TABLES, enabled: true }]);
    renderPage('VENUE', ['VENUE_OWNER']);
    expect(screen.getByTestId('studio-option-smart-tables')).toBeInTheDocument();
    expect(screen.queryByTestId('studio-option-smart-pos')).not.toBeInTheDocument();
  });

  it('opens the brand pages in the app', () => {
    renderPage('ECOMM', ['ECOMM_MANAGER']);
    fireEvent.click(screen.getByTestId('studio-option-brands'));
    expect(screen.getByTestId('where')).toHaveTextContent('/products/brands');
  });

  it('shows no role switcher to a partner with a single role', () => {
    renderStudio('/host/options?view=studio', ['HOST']);
    expect(screen.getByTestId('studio-options-list')).toBeInTheDocument();
    expect(screen.queryByTestId('studio-role-switcher')).not.toBeInTheDocument();
  });

  it('lists only the roles the partner holds on the switcher, the open one selected', () => {
    renderStudio('/host/options?view=studio', ['HOST', 'VENUE_OWNER', 'CLUB_ADMIN']);
    const switcher = screen.getByRole('tablist', { name: 'Choose a role' });
    expect(within(switcher).getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Host',
      'Venue',
      'Club Admin',
    ]);
    expect(within(switcher).getByRole('tab', { name: 'Host' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByTestId('studio-role-ecomm')).not.toBeInTheDocument();
  });

  it('swaps to the picked role’s options in place, remembers the role and moves the path', () => {
    renderStudio('/host/options?view=studio', ['HOST', 'VENUE_OWNER']);
    expect(screen.getByTestId('studio-option-create')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('studio-role-venue'));

    expect(setMode).toHaveBeenCalledWith('VENUE');
    // Still the Studio — now every Venue option, none of the Host-only ones.
    expect(screen.getByTestId('studio-options-venue')).toBeInTheDocument();
    expect(screen.getByTestId('studio-page-header-title')).toHaveTextContent('Venue Options');
    expect(renderedRows()).toEqual(appOptionIds('VENUE'));
    expect(screen.queryByTestId('studio-option-create')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Venue' })).toHaveAttribute('aria-selected', 'true');

    // The switch replaced the Host entry, so Back leaves the Studio rather
    // than stepping back through the role that was looked at.
    fireEvent.click(screen.getByRole('button', { name: 'back' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/before');
  });

  it('offers the Brand role only while products are switched on', () => {
    productsOn.mockReturnValue(false);
    const { unmount } = renderStudio('/host/options?view=studio', ['HOST', 'ECOMM_MANAGER']);
    // Products off leaves the host one role to be in — nothing to switch to.
    expect(screen.queryByTestId('studio-role-switcher')).not.toBeInTheDocument();
    unmount();

    productsOn.mockReturnValue(true);
    renderStudio('/host/options?view=studio', ['HOST', 'ECOMM_MANAGER']);
    fireEvent.click(screen.getByRole('tab', { name: 'Brand' }));
    expect(setMode).toHaveBeenCalledWith('ECOMM');
    expect(screen.getByTestId('studio-options-ecomm')).toBeInTheDocument();
    expect(screen.getByTestId('studio-option-brands')).toBeInTheDocument();
  });

  it('sends a visitor without the studio role home', () => {
    renderPage('VENUE', ['HOST']);
    expect(screen.getByTestId('where')).toHaveTextContent('/');
    expect(screen.queryByTestId('studio-options-list')).not.toBeInTheDocument();
  });

  it('waits for the account before deciding', () => {
    userInfo.mockReturnValue({ me: undefined, loading: true });
    render(
      <MockedProvider mocks={[]}>
        <MemoryRouter>
          <ConfirmProvider>
            <StudioOptionsPage mode="HOST" />
          </ConfirmProvider>
        </MemoryRouter>
      </MockedProvider>,
    );
    expect(screen.getByTestId('studio-options-loading')).toBeInTheDocument();
    // An unanswered account is not yet "unverified" — no gate flashes.
    expect(screen.queryByTestId('studio-email-gate')).not.toBeInTheDocument();
  });

  it.each([
    ['HOST', ['HOST']],
    ['VENUE', ['VENUE_OWNER']],
    ['CLUB', ['CLUB_ADMIN']],
  ] as const)('keeps the %s options behind "verify your email first" while the email is unverified', (mode, roles) => {
    renderPage(mode, [...roles], false);
    expect(screen.getByTestId('studio-email-gate')).toHaveTextContent('Verify your email first');
    expect(screen.queryByTestId('studio-options-list')).not.toBeInTheDocument();
  });

  it.each(['/options', '/options?view=account', '/options?view=more'])('keeps the whole studio behind the gate, its dashboard too (%s)', (entry) => {
    renderPage('HOST', ['HOST'], false, [venuesMock], entry);
    expect(screen.getByTestId('studio-email-gate')).toBeInTheDocument();
    expect(screen.queryByTestId('studio-dashboard')).not.toBeInTheDocument();
    expect(screen.queryByTestId('studio-account')).not.toBeInTheDocument();
  });

  it('does not mount the venue picker behind the gate — its venues are never asked for', async () => {
    const venuesAsked = vi.fn(() => venuesMock.result);
    renderPage('VENUE', ['VENUE_OWNER'], false, [{ ...venuesMock, result: venuesAsked }]);
    expect(screen.getByTestId('studio-email-gate')).toBeInTheDocument();
    // A mounted picker would have sent its query by the next task.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(venuesAsked).not.toHaveBeenCalled();
  });

  it('asks for the venues once the email is verified (the control for the test above)', async () => {
    const venuesAsked = vi.fn(() => venuesMock.result);
    renderPage('VENUE', ['VENUE_OWNER'], true, [{ ...venuesMock, result: venuesAsked }]);
    expect(await screen.findByTestId('venue-switcher')).toBeInTheDocument();
    expect(venuesAsked).toHaveBeenCalled();
  });

  it('sends the unverified partner to verify their email from the gate', () => {
    renderPage('HOST', ['HOST'], false);
    fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/profile');
  });

  it('still lists the Brand options on an unverified email', () => {
    renderPage('ECOMM', ['ECOMM_MANAGER'], false);
    expect(screen.getByTestId('studio-options-list')).toBeInTheDocument();
    expect(screen.queryByTestId('studio-email-gate')).not.toBeInTheDocument();
  });

  it('explains instead of switching to a gated role from the switcher, and remembers nothing', async () => {
    renderStudio('/products/options?view=studio', ['HOST', 'ECOMM_MANAGER'], false);
    fireEvent.click(screen.getByRole('tab', { name: 'Host' }));
    const dialog = await screen.findByRole('dialog', { name: 'Verify your email first' });
    expect(setMode).not.toHaveBeenCalled();
    expect(screen.getByTestId('studio-options-ecomm')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Verify email' }));
    expect(await screen.findByTestId('where')).toHaveTextContent('/profile');
    expect(setMode).not.toHaveBeenCalled();
  });

  it('lets a venue owner pick THE venue every venue option opens for', async () => {
    renderPage('VENUE', ['VENUE_OWNER']);
    const picker = await screen.findByTestId('venue-switcher');
    expect(screen.getByText('Every venue option opens for this venue')).toBeInTheDocument();
    fireEvent.mouseDown(within(picker).getByRole('combobox'));
    fireEvent.click(await screen.findByRole('option', { name: /Hall/ }));
    expect(localStorage.getItem(SELECTED_VENUE_KEY)).toBe('v-hall');
    expect(within(picker).getByRole('combobox')).toHaveTextContent('Hall');
  });
});

describe('StudioOptionsPage — the studio’s tabs', () => {
  it('opens on the studio’s dashboard under its app’s name, with no options or role switcher', async () => {
    renderPage('VENUE', ['VENUE_OWNER', 'HOST'], true, [venuesMock], '/options');
    expect(screen.getByTestId('studio-dashboard-greeting')).toHaveTextContent('Hello');
    expect(screen.getByTestId('studio-page-header-title')).toHaveTextContent('Venue Studio');
    expect(screen.queryByTestId('studio-options-list')).not.toBeInTheDocument();
    expect(screen.queryByTestId('studio-role-switcher')).not.toBeInTheDocument();
    // Its figures are one venue's, so the venue is picked above them.
    expect(await screen.findByTestId('venue-switcher')).toBeInTheDocument();
  });

  it.each([
    ['account', 'studio-account'],
    ['more', 'venue-smart-more'],
  ])('shows the %s tab its address names, with no venue to pick', async (view, testId) => {
    renderPage('VENUE', ['VENUE_OWNER'], true, [venuesMock], `/options?view=${view}`);
    expect(screen.getByTestId(testId)).toBeInTheDocument();
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(screen.queryByTestId('venue-switcher')).not.toBeInTheDocument();
  });
});

describe('StudioOptionsPage — the studio app card', () => {
  const studioAppsMock = {
    request: { query: gql(STUDIO_APPS_QUERY) },
    result: {
      data: {
        studioApps: [
          { __typename: 'StudioApp', studio: 'club', name: 'Club Admin Studio', mode: 'CLUB', play_store_url: 'https://play.google.com/store/apps/details?id=com.duncit.club', app_store_url: null },
          { __typename: 'StudioApp', studio: 'host', name: 'Host Studio', mode: 'HOST', play_store_url: null, app_store_url: null },
        ],
      },
    },
  };

  it("ends the page with the open studio's app and its store", async () => {
    renderPage('CLUB', ['CLUB_ADMIN'], true, [venuesMock, studioAppsMock]);
    expect(await screen.findByRole('heading', { name: 'Get the Club Admin Studio app' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Get it on Google Play, opens in a new tab' })).toBeInTheDocument();
  });

  it('shows no card for a studio whose app is on no store yet', async () => {
    renderPage('HOST', ['HOST'], true, [venuesMock, studioAppsMock]);
    expect(await screen.findByTestId('studio-options-host')).toBeInTheDocument();
    await act(async () => undefined);
    expect(screen.queryByTestId('studio-app-card')).not.toBeInTheDocument();
  });
});

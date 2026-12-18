import { Linking } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { STUDIO_OPTION_LIST, STUDIO_SHARED_SECTIONS, VENUE_SMART_FLAGS } from '@duncit/utils';

import { MobileStudioAppsDocument } from '@/graphql/studio-apps';
import { useFeatureFlag, usePublicFeatureFlags } from '@/hooks/useFeatureFlag';
import { useMe } from '@/hooks/useMe';
import { useMyVenues } from '@/hooks/useMyVenues';
import {
  BrandOptionsScreen,
  ClubOptionsScreen,
  HostOptionsScreen,
  VenueOptionsScreen,
} from '@/screens/StudioOptionsScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { useStudioModeStore } from '@/stores/studio-mode.store';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
const mockReplace = jest.fn();
let mockRouteParams: { search?: string } | undefined;
jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ params: mockRouteParams }),
  useNavigation: () => ({
    canGoBack: () => true,
    navigate: mockNavigate,
    replace: mockReplace,
    goBack: jest.fn(),
  }),
}));
jest.mock('@/hooks/useMe', () => ({ useMe: jest.fn() }));
// The app-wide flag list is still loading here, so it hides no option; the Auto Pods flag is
// driven per test through useFeatureFlag.
jest.mock('@/hooks/useFeatureFlag', () => ({
  useFeatureFlag: jest.fn(),
  usePublicFeatureFlags: jest.fn(() => undefined),
}));
jest.mock('@/hooks/useMyVenues', () => ({ useMyVenues: jest.fn() }));
// The red counts read the server; these screens are about the menu, so the reads never answer.
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: jest.fn(() => new Promise(() => undefined)),
}));

const mockedMe = useMe as jest.Mock;
const mockedFlag = useFeatureFlag as jest.Mock;
const mockedAppFlags = usePublicFeatureFlags as jest.Mock;
const mockedVenues = useMyVenues as jest.Mock;

const HALL = { id: 'v1', venue_name: 'Hall', city: 'Pune', status: 'APPROVED' };
const TURF = { id: 'v2', venue_name: 'Turf', city: 'Pune', status: 'SUBMITTED' };

const signedIn = (roles: string[], verified = true) =>
  mockedMe.mockReturnValue({
    data: { me: { roles, is_email_verified: verified } },
    isLoading: false,
  });

const venuesState = (over: Record<string, unknown> = {}) => ({
  venues: [HALL, TURF],
  venue: HALL,
  venueId: 'v1',
  selectVenue: jest.fn(),
  isLoading: false,
  error: null,
  ...over,
});

/** Tamagui hands the selected state down as either prop, by platform build. */
const isSelected = (testID: string) => {
  const { props } = screen.getByTestId(testID);
  return props.accessibilityState?.selected === true || props['aria-selected'] === true;
};

/** Every flag on, except the ones named off. */
const flagsOff = (...off: string[]) =>
  mockedFlag.mockImplementation((key: string) => !off.includes(key));

beforeEach(() => {
  jest.clearAllMocks();
  mockRouteParams = undefined;
  mockedFlag.mockReturnValue(true);
  mockedAppFlags.mockReturnValue(undefined);
  mockedVenues.mockReturnValue(venuesState());
  useStudioModeStore.setState({ mode: 'USER' });
});

describe('Studio Options screens', () => {
  // The order mWeb and the Partner console show too: all three render the one
  // shared catalogue, so this pins native to it option for option.
  it.each([
    ['VENUE', ['VENUE_OWNER'], VenueOptionsScreen],
    ['HOST', ['HOST'], HostOptionsScreen],
    ['CLUB', ['CLUB_ADMIN'], ClubOptionsScreen],
    ['ECOMM', ['ECOMM_MANAGER'], BrandOptionsScreen],
  ] as const)('lists the %s options in the shared catalogue order', (mode, roles, Screen) => {
    signedIn([...roles]);
    renderWithProviders(<Screen />);
    const rendered = screen
      .getAllByTestId(/^studio-option-[a-z-]+$/)
      .map((row) => row.props.testID)
      .filter((id: string) => !/-(external|info|count)$/.test(id));
    expect(rendered).toEqual([
      // Every option, in group order: one with no screen here opens the Partner app.
      // Venue Smart's stay hidden: none of their flags is on until the server says so.
      ...STUDIO_OPTION_LIST[mode]
        .filter((option) => !option.featureFlags)
        .map((option) => `studio-option-${option.key}`),
      ...STUDIO_SHARED_SECTIONS.flatMap((section) =>
        section.items.map((item) => `studio-option-${item.key}`),
      ),
    ]);
  });

  it('lists Venue Smart once its flags are on, each opening its own screen', () => {
    mockedAppFlags.mockReturnValue(
      Object.values(VENUE_SMART_FLAGS).map((key) => ({ key, enabled: true })),
    );
    signedIn(['VENUE_OWNER']);
    renderWithProviders(<VenueOptionsScreen />);
    for (const option of STUDIO_OPTION_LIST.VENUE.filter((each) => each.group === 'smart')) {
      expect(screen.getByTestId(`studio-option-${option.key}`)).toBeOnTheScreen();
    }
    fireEvent.press(screen.getByTestId('studio-option-smart-pos'));
    expect(mockNavigate).toHaveBeenCalledWith('VenueSmartPos');
  });

  it('keeps a Venue Smart option hidden while every one of its flags is off', () => {
    mockedAppFlags.mockReturnValue([
      { key: VENUE_SMART_FLAGS.TABLES, enabled: true },
      { key: VENUE_SMART_FLAGS.POS, enabled: false },
    ]);
    signedIn(['VENUE_OWNER']);
    renderWithProviders(<VenueOptionsScreen />);
    expect(screen.getByTestId('studio-option-smart-tables')).toBeOnTheScreen();
    expect(screen.queryByTestId('studio-option-smart-pos')).toBeNull();
  });

  it('lists every Venue option with its hint and opens the chosen screen', () => {
    signedIn(['VENUE_OWNER']);
    renderWithProviders(<VenueOptionsScreen />);

    expect(screen.getByTestId('venue-options-screen-title')).toHaveTextContent('Venue Options');
    // The page is about the venue picked at the top — several venues, so a switcher.
    expect(screen.getByTestId('venue-switcher')).toBeOnTheScreen();
    expect(screen.getByTestId('selected-venue-hint')).toBeOnTheScreen();

    const dashboard = screen.getByTestId('studio-option-dashboard');
    expect(dashboard).toHaveTextContent(/Dashboard/);
    expect(screen.getByTestId('studio-option-pods')).toHaveTextContent(/Pods at Your Venue/);
    expect(screen.getByTestId('studio-option-auto-pods')).toBeOnTheScreen();

    fireEvent.press(dashboard);
    expect(mockNavigate).toHaveBeenCalledWith('VenueManage');
    fireEvent.press(screen.getByTestId('studio-option-publish'));
    expect(mockNavigate).toHaveBeenCalledWith('VenuePublish');
  });

  it('names the one venue instead of a switcher, and drops Auto Pods while its flag is off', () => {
    signedIn(['VENUE_OWNER']);
    mockedFlag.mockReturnValue(false);
    mockedVenues.mockReturnValue(venuesState({ venues: [HALL] }));
    renderWithProviders(<VenueOptionsScreen />);

    expect(screen.queryByTestId('venue-switcher')).toBeNull();
    expect(screen.getByTestId('selected-venue-single')).toHaveTextContent(/Hall/);
    expect(screen.queryByTestId('studio-option-auto-pods')).toBeNull();
  });

  it('says so when the owner has no venues, and shows a failed load as an error', () => {
    signedIn(['VENUE_OWNER']);
    mockedVenues.mockReturnValue(venuesState({ venues: [], venue: null, venueId: null }));
    const { unmount } = renderWithProviders(<VenueOptionsScreen />);
    expect(screen.getByTestId('selected-venue-empty')).toHaveTextContent('You have no venues yet.');
    unmount();

    mockedVenues.mockReturnValue(
      venuesState({ venues: [], venue: null, venueId: null, error: 'Offline' }),
    );
    renderWithProviders(<VenueOptionsScreen />);
    expect(screen.getByTestId('selected-venue-error')).toHaveTextContent('Offline');
    expect(screen.queryByTestId('selected-venue-empty')).toBeNull();
  });

  it('opens Your Brands on the app’s own brand screen, not in the Partner app', () => {
    signedIn(['ECOMM_MANAGER']);
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderWithProviders(<BrandOptionsScreen />);

    expect(screen.getByTestId('brand-options-screen-title')).toHaveTextContent('Brand Options');
    // The brand list is an app screen now, so it carries no "Opens in the Partner app" marker.
    expect(screen.queryByTestId('studio-option-brands-external')).toBeNull();

    fireEvent.press(screen.getByTestId('studio-option-brands'));
    expect(mockNavigate).toHaveBeenCalledWith('BrandList');
    expect(open).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it('shows Host and Club options without a venue picker', () => {
    signedIn(['HOST', 'CLUB_ADMIN']);
    const { unmount } = renderWithProviders(<HostOptionsScreen />);
    expect(screen.queryByTestId('venue-switcher')).toBeNull();
    expect(mockedVenues).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('studio-option-publish'));
    expect(mockNavigate).toHaveBeenCalledWith('HostPublish');
    unmount();

    renderWithProviders(<ClubOptionsScreen />);
    fireEvent.press(screen.getByTestId('studio-option-clubs'));
    expect(mockNavigate).toHaveBeenCalledWith('ClubManage');
  });

  it('shows no role switcher to a partner with a single role', () => {
    signedIn(['HOST']);
    renderWithProviders(<HostOptionsScreen />);
    expect(screen.getByTestId('studio-options-list')).toBeOnTheScreen();
    expect(screen.queryByTestId('studio-role-switcher')).toBeNull();
  });

  it('lists only the roles the partner holds on the switcher, the open one selected', () => {
    signedIn(['HOST', 'VENUE_OWNER', 'CLUB_ADMIN']);
    renderWithProviders(<VenueOptionsScreen />);
    expect(screen.getByTestId('studio-role-switcher')).toBeOnTheScreen();
    expect(screen.getByTestId('studio-role-host')).toHaveTextContent('Host');
    expect(screen.getByTestId('studio-role-club')).toHaveTextContent('Club Admin');
    expect(isSelected('studio-role-venue')).toBe(true);
    expect(isSelected('studio-role-host')).toBe(false);
    expect(screen.queryByTestId('studio-role-ecomm')).toBeNull();
  });

  it('switches role from inside the Studio: remembers it and swaps to that role’s screen', () => {
    signedIn(['HOST', 'VENUE_OWNER']);
    renderWithProviders(<HostOptionsScreen />);

    fireEvent.press(screen.getByTestId('studio-role-venue'));

    expect(useStudioModeStore.getState().mode).toBe('VENUE');
    // Replaced, not pushed — Back leaves the Studio.
    expect(mockReplace).toHaveBeenCalledWith('VenueOptions');
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('offers the Brand role only while products are switched on', () => {
    signedIn(['HOST', 'ECOMM_MANAGER']);
    flagsOff('is_product_visible');
    const { unmount } = renderWithProviders(<HostOptionsScreen />);
    // Products off leaves the host one role to be in — nothing to switch to.
    expect(screen.queryByTestId('studio-role-switcher')).toBeNull();
    unmount();

    flagsOff();
    renderWithProviders(<HostOptionsScreen />);
    fireEvent.press(screen.getByTestId('studio-role-ecomm'));
    expect(useStudioModeStore.getState().mode).toBe('ECOMM');
    expect(mockReplace).toHaveBeenCalledWith('BrandOptions');
  });

  it('lists nothing once the studio role is gone', () => {
    signedIn([]);
    renderWithProviders(<HostOptionsScreen />);
    expect(screen.queryByTestId('studio-options-list')).toBeNull();
  });

  it.each([
    ['HOST', ['HOST'], HostOptionsScreen],
    ['VENUE', ['VENUE_OWNER'], VenueOptionsScreen],
    ['CLUB', ['CLUB_ADMIN'], ClubOptionsScreen],
  ] as const)(
    'keeps the %s options behind "verify your email first" while the email is unverified',
    (_mode, roles, Screen) => {
      signedIn([...roles], false);
      renderWithProviders(<Screen />);
      expect(screen.getByTestId('studio-email-gate')).toHaveTextContent(/Verify your email first/);
      expect(screen.queryByTestId('studio-options-list')).toBeNull();
      expect(screen.queryByTestId('venue-switcher')).toBeNull();
    },
  );

  it('sends the unverified partner to verify their email from the gate', () => {
    signedIn(['HOST'], false);
    renderWithProviders(<HostOptionsScreen />);
    fireEvent.press(screen.getByTestId('studio-email-gate-action'));
    expect(mockNavigate).toHaveBeenCalledWith('Profile', { verifyEmail: true });
  });

  it('waits for the account before showing the gate', () => {
    mockedMe.mockReturnValue({ data: undefined, isLoading: true });
    renderWithProviders(<HostOptionsScreen />);
    expect(screen.queryByTestId('studio-email-gate')).toBeNull();
  });

  it('still lists the Brand options on an unverified email', () => {
    signedIn(['ECOMM_MANAGER'], false);
    renderWithProviders(<BrandOptionsScreen />);
    expect(screen.getByTestId('studio-options-list')).toBeOnTheScreen();
    expect(screen.queryByTestId('studio-email-gate')).toBeNull();
  });

  it('explains instead of switching to a gated role from the switcher, and remembers nothing', () => {
    signedIn(['HOST', 'ECOMM_MANAGER'], false);
    renderWithProviders(<BrandOptionsScreen />);
    fireEvent.press(screen.getByTestId('studio-role-host'));
    expect(screen.getByTestId('studio-email-gate-dialog')).toBeOnTheScreen();
    expect(useStudioModeStore.getState().mode).toBe('USER');
    expect(mockReplace).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('studio-email-gate-dialog-confirm'));
    expect(mockNavigate).toHaveBeenCalledWith('Profile', { verifyEmail: true });
    expect(mockReplace).not.toHaveBeenCalled();
  });
});

describe('Studio menu groups, search and info', () => {
  it('heads each group as the Partner sidebar does, and folds a group away on tap', () => {
    signedIn(['VENUE_OWNER']);
    renderWithProviders(<VenueOptionsScreen />);
    expect(screen.getByTestId('studio-group-food-toggle')).toHaveTextContent(/Food/);
    expect(screen.getByTestId('studio-group-help-toggle')).toHaveTextContent(/Help/);
    expect(screen.getByTestId('studio-option-food-menu')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('studio-group-food-toggle'));
    expect(screen.queryByTestId('studio-option-food-menu')).toBeNull();
  });

  it('opens Price Rules on its app screen, and leaves it out while its app flag is off', () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    signedIn(['VENUE_OWNER']);
    const { unmount } = renderWithProviders(<VenueOptionsScreen />);
    fireEvent.press(screen.getByTestId('studio-option-price-rules'));
    expect(mockNavigate).toHaveBeenCalledWith('VenuePriceRules');
    expect(open).not.toHaveBeenCalled();
    open.mockRestore();
    unmount();

    // The server switches the app's Price Rules screen off: the option goes, the rest stay.
    mockedAppFlags.mockReturnValue([{ key: 'app_studio_venue_price_rules', enabled: false }]);
    renderWithProviders(<VenueOptionsScreen />);
    expect(screen.queryByTestId('studio-option-price-rules')).toBeNull();
    expect(screen.getByTestId('studio-option-fees')).toBeOnTheScreen();
  });

  it('leaves out an option whose Studio flag a staff console switched off, as the Partner app does', () => {
    signedIn(['VENUE_OWNER']);
    mockedAppFlags.mockReturnValue([{ key: 'studio_venue_fees', enabled: false }]);
    renderWithProviders(<VenueOptionsScreen />);
    expect(screen.queryByTestId('studio-option-fees')).toBeNull();
    expect(screen.getByTestId('studio-option-price-rules')).toBeOnTheScreen();
  });

  it('explains an option in a sheet from its info button', () => {
    signedIn(['HOST']);
    renderWithProviders(<HostOptionsScreen />);
    fireEvent.press(screen.getByTestId('studio-option-drafts-info'));
    expect(screen.getByTestId('studio-info-sheet')).toHaveTextContent(
      /Pods you started but did not publish/,
    );
  });

  it('puts the focus in the search box when the header search icon opened it', () => {
    signedIn(['HOST']);
    mockRouteParams = { search: '1' };
    renderWithProviders(<HostOptionsScreen />);
    expect(screen.getByTestId('studio-search')).toHaveProp('autoFocus', true);
  });

  it('leaves the focus alone when the Studio is opened any other way', () => {
    signedIn(['HOST']);
    renderWithProviders(<HostOptionsScreen />);
    expect(screen.getByTestId('studio-search')).toHaveProp('autoFocus', false);
  });

  it('searches every studio held by synonym, naming each result’s studio, and switches studio to open it', () => {
    signedIn(['HOST', 'VENUE_OWNER']);
    renderWithProviders(<HostOptionsScreen />);
    fireEvent.changeText(screen.getByTestId('studio-search'), 'dishes');
    expect(screen.getByTestId('studio-group-results')).toHaveTextContent(/Food Menu · Venue/);
    expect(screen.queryByTestId('studio-group-pods')).toBeNull();
    fireEvent.press(screen.getByTestId('studio-option-food-menu'));
    expect(useStudioModeStore.getState().mode).toBe('VENUE');
    expect(mockNavigate).toHaveBeenCalledWith('VenueFoodMenu');
  });

  it('says so when nothing matches', () => {
    signedIn(['HOST']);
    renderWithProviders(<HostOptionsScreen />);
    fireEvent.changeText(screen.getByTestId('studio-search'), 'zzzz');
    expect(screen.getByTestId('studio-search-empty')).toHaveTextContent('Nothing matches “zzzz”');
    fireEvent.press(screen.getByTestId('studio-search-clear'));
    expect(screen.queryByTestId('studio-search-empty')).toBeNull();
  });
});

describe('Studio Options — the studio app card', () => {
  const answerStudioApps = () =>
    jest.mocked(graphqlRequest).mockImplementation(((document: unknown) =>
      document === MobileStudioAppsDocument
        ? Promise.resolve({
            studioApps: [
              {
                studio: 'host',
                name: 'Host Studio',
                mode: 'HOST',
                play_store_url: 'https://play.google.com/store/apps/details?id=com.duncit.host',
                app_store_url: null,
              },
              {
                studio: 'venue',
                name: 'Venue Studio',
                mode: 'VENUE',
                play_store_url: null,
                app_store_url: null,
              },
            ],
          })
        : new Promise(() => undefined)) as never);
  // Back to reads that never answer, as the rest of this file expects.
  afterEach(() =>
    jest.mocked(graphqlRequest).mockImplementation(() => new Promise(() => undefined)),
  );

  it("ends the screen with the open studio's app and its live store", async () => {
    answerStudioApps();
    signedIn(['HOST']);
    renderWithProviders(<HostOptionsScreen />);
    expect(await screen.findByText('Get the Host Studio app')).toBeOnTheScreen();
    expect(screen.getByTestId('studio-app-card-play')).toBeOnTheScreen();
    expect(screen.queryByTestId('studio-app-card-app_store')).toBeNull();
  });

  it('shows no card for a studio whose app is on no store yet', async () => {
    answerStudioApps();
    signedIn(['VENUE_OWNER']);
    renderWithProviders(<VenueOptionsScreen />);
    await waitFor(() => expect(graphqlRequest).toHaveBeenCalledWith(MobileStudioAppsDocument));
    expect(screen.queryByTestId('studio-app-card')).toBeNull();
  });
});

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { MockedProvider } from '@apollo/client/testing/react';
import AppHeader from '../AppHeader';
import { PUBLIC_FEATURE_FLAGS } from '@duncit/app-settings';
import { CartProvider, type CartLine } from '../../cart/CartContext';
import {
  HEADER_STATIC,
  SET_MY_SELECTED_LOCATION,
  OPEN_LOCATION_PICKER_EVENT,
} from '../queries';
import { USER_INFO } from '../../../user-info/queries';

// ---- context mocks ---------------------------------------------------------
const mockLogout = vi.fn();
vi.mock('@duncit/user-context', () => ({
  useUserData: () => ({ logout: mockLogout }),
}));

const mockSetMode = vi.fn();
let studioModeValue = 'USER';
vi.mock('../../../StudioModeContext', () => ({
  useStudioMode: () => ({ mode: studioModeValue, setMode: mockSetMode }),
}));

const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router');
  return { ...actual, useNavigate: () => mockNavigate };
});

// ---- child component mocks (each surfaces its props as testable controls) ---
vi.mock('../HeaderGreeting', () => ({
  default: (props: any) => (
    <div data-testid="greeting">
      <span data-testid="greeting-name">{props.firstName ?? 'no-name'}</span>
      <span data-testid="greeting-tagline">{props.tagline ?? 'no-tagline'}</span>
      <button type="button" onClick={props.onOpenLocation} disabled={!props.onOpenLocation}>
        open-location
      </button>
    </div>
  ),
}));

vi.mock('../HeaderNotificationsBell', () => ({
  default: (props: any) => (
    <button type="button" data-testid="bell" onClick={() => props.onToast({ title: 'T', body: 'B' })}>
      bell
    </button>
  ),
}));

vi.mock('../HeaderSearchButton', () => ({
  default: (props: any) => <div data-testid="search">{props.locationId}|{props.zoneName}</div>,
}));

vi.mock('../HeaderToast', () => ({
  default: (props: any) => (
    <div data-testid="toast">
      {props.toast ? props.toast.title : 'no-toast'}
      <button type="button" onClick={props.onClose}>close-toast</button>
    </div>
  ),
}));

vi.mock('../LocationDialog', () => ({
  default: (props: any) =>
    props.open ? (
      <div data-testid="loc-dialog">
        <span data-testid="draft-loc">{props.draftLocationId}</span>
        <span data-testid="draft-zone">{props.draftZone}</span>
        <button type="button" onClick={props.onApply}>apply</button>
        <button type="button" onClick={() => props.onAutoApply('loc-2', 'ZoneB')}>auto-apply</button>
        <button type="button" onClick={props.onClose}>close-dialog</button>
      </div>
    ) : null,
}));

vi.mock('../profile-drawer/StudioSwitchDialog', () => ({
  default: (props: any) =>
    props.open ? (
      <div data-testid="studio-switch">
        <button type="button" onClick={() => props.onSelect('HOST')}>select-host</button>
        <button type="button" onClick={props.onClose}>close-switch</button>
      </div>
    ) : null,
}));

vi.mock('../SuperCategoryTabs', () => ({
  default: (props: any) => (
    <div data-testid="tabs" onClick={() => props.onChange('sports')}>
      tabs:{props.value}
    </div>
  ),
}));

vi.mock('../SurveyHeaderActions', () => ({
  default: (props: any) => (
    <button type="button" data-testid="survey-actions" onClick={props.onLogout}>
      survey-logout
    </button>
  ),
}));

// ---- fixtures --------------------------------------------------------------
const headerData = {
  branding: { app_name: 'Duncit', logo_url: '', mweb_logo_url: '', primary_color: '#f0f', home_all_vibe_icon_url: '', home_all_vibe_icon_layout: null, home_header_tagline: 'Find your people' },
  me: {
    user_id: 'u1',
    full_name: 'Ada Lovelace',
    first_name: 'Ada',
    last_name: 'Lovelace',
    email: 'ada@example.com',
    is_email_verified: false,
    profile_photo: '',
    bio: '',
    dob: '',
    city: 'Delhi',
    state: '',
    country: '',
    phone_number: '',
    whatsapp_number: '',
    selected_location_id: 'loc-1',
    roles: ['HOST'],
    following_user_ids: [],
  },
  superCategories: [
    { id: 'c1', name: 'All', slug: 'all', icon: '' },
    { id: 'c2', name: 'Sports', slug: 'sports', icon: '' },
  ],
  locations: [
    { id: 'loc-1', location_id: 'L1', location_name: 'Delhi', location_image: '', city: 'Delhi', state: '', state_code: '', country: '', country_code: '', location_pincode: '', active_club_count: 3, location_zones: [] },
    { id: 'loc-2', location_id: 'L2', location_name: 'Mumbai', location_image: '', city: 'Mumbai', state: '', state_code: '', country: '', country_code: '', location_pincode: '', active_club_count: 5, location_zones: [] },
  ],
  activePodLocationIds: ['loc-1'],
};

/** The header reads two queries; one fixture answers both halves. */
const headerMocks = ({ me, ...rest }: any = headerData) => [
  { request: { query: HEADER_STATIC }, result: { data: rest } },
  { request: { query: USER_INFO }, result: { data: { me } } },
];

const policiesMock = {
  request: { query: USER_INFO },
  result: { data: { publicPolicies: [{ id: 'p1', slug: 'privacy', title: 'Privacy' }] } },
};

/** The header and its cart button both read the product system flag, so the
 * answer has to be available to every consumer of the one query. */
const flagsMock = (enabled: boolean) => ({
  request: { query: PUBLIC_FEATURE_FLAGS },
  result: { data: { publicFeatureFlags: [{ key: 'is_product_visible', enabled }] } },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

const setLocationMock = (locationId: string, zoneName: string | null) => ({
  request: { query: SET_MY_SELECTED_LOCATION, variables: { locationId, zoneName } },
  result: { data: { setMySelectedLocation: { user_id: 'u1', selected_location_id: locationId } } },
});

const baseProps = {
  selectedSuperCategory: 'all',
  onSuperCategoryChange: vi.fn(),
  selectedLocationId: 'loc-1',
  onLocationChange: vi.fn(),
  selectedZoneName: 'North',
  onZoneChange: vi.fn(),
};

/** Seeds a basket, to prove the header shows no cart however full it is. */
function seedCart(quantity: number) {
  const line: CartLine = {
    pod_id: 'pod-1',
    pod_title: 'Pod One',
    club_slug: 'club-one',
    product_id: 'prod-1',
    variant_id: '',
    variant_label: '',
    product_name: 'Widget',
    image_url: '',
    unit_cost: 100,
    quantity,
    max_quantity: 10,
  };
  localStorage.setItem('mweb_cart_lines', JSON.stringify([line]));
}

function renderHeader(
  props: Partial<typeof baseProps> & { minimal?: boolean } = {},
  mocks: any[] = [...headerMocks(), policiesMock, flagsMock(true)],
  path = '/',
) {
  const merged = { ...baseProps, onSuperCategoryChange: vi.fn(), onLocationChange: vi.fn(), onZoneChange: vi.fn(), ...props };
  const utils = render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <MemoryRouter initialEntries={[path]}>
        <CartProvider>
          <AppHeader {...merged} />
        </CartProvider>
      </MemoryRouter>
    </MockedProvider>
  );
  return { ...utils, props: merged };
}

describe('AppHeader', () => {
  beforeEach(() => {
    mockLogout.mockReset();
    mockSetMode.mockReset();
    mockNavigate.mockReset();
    studioModeValue = 'USER';
    localStorage.clear();
    // `me` (USER_INFO) is only asked for with a session token on the device.
    localStorage.setItem('token', 'header-test-token');
  });

  it('renders greeting, location pill, tabs and email-verify alert in USER mode on Home', async () => {
    renderHeader();
    await screen.findByTestId('greeting');
    // The greeting names the signed-in user over the admin tagline.
    expect(await screen.findByTestId('greeting-name')).toHaveTextContent('Ada');
    expect(screen.getByTestId('greeting-tagline')).toHaveTextContent('Find your people');
    // The city and zone live in the location pill on row one.
    expect(await screen.findByTestId('header-location')).toHaveTextContent('Delhi · North');
    // The header's search button shows on every USER-studio page, Home included,
    // and searches the selected city and zone.
    expect(screen.getByTestId('search')).toHaveTextContent('loc-1|North');
    expect(screen.getByTestId('tabs')).toHaveTextContent('tabs:all');
    // is_email_verified === false -> alert shown
    expect(await screen.findByText('Verify your email')).toBeInTheDocument();
  });

  it.each([
    '/create-pod',
    '/create-pod/',
    '/create-pod/aaaaaaaaaaaaaaaaaaaaaaaa',
    '/clubs/c1/pods/new',
    '/clubs/c1/auto-pods/new',
  ])('offers no city switch where a pod is created (%s)', async (path) => {
    studioModeValue = 'HOST';
    renderHeader({}, undefined, path);
    // The header has loaded: its studio badge and account button are up.
    await screen.findByText('Host Studio');
    expect(screen.getByTestId('account-button')).toBeInTheDocument();
    expect(screen.queryByTestId('header-location')).toBeNull();
  });

  it.each([
    '/host/manage',
    '/create-pod-ideas',
    '/clubs/c1/pods',
    '/clubs/c1/pods/newest-pod',
    '/clubs/c1/pods/p9/edit',
    '/clubs/auto-pods',
  ])('keeps the city switch on other pages (%s)', async (path) => {
    renderHeader({}, undefined, path);
    // The pill is a skeleton until the city has loaded, so wait for its text.
    await screen.findByText('Delhi · North');
    expect(screen.getByTestId('header-location')).toHaveTextContent('Delhi · North');
  });

  it('navigates to profile verify page when the alert is clicked', async () => {
    renderHeader();
    const alert = await screen.findByText('Verify your email');
    fireEvent.click(alert);
    expect(mockNavigate).toHaveBeenCalledWith('/profile?verifyEmail=1');
  });

  it('opens the location dialog via greeting and applies a draft selection', async () => {
    const { props } = renderHeader({ selectedLocationId: 'loc-1' }, [
      ...headerMocks(),
      policiesMock,
    ]);
    await screen.findByTestId('greeting');
    fireEvent.click(screen.getByText('open-location'));
    const dialog = await screen.findByTestId('loc-dialog');
    expect(dialog).toBeInTheDocument();
    expect(screen.getByTestId('draft-loc')).toHaveTextContent('loc-1');
    expect(screen.getByTestId('draft-zone')).toHaveTextContent('North');
    fireEvent.click(screen.getByText('apply'));
    expect(props.onLocationChange).toHaveBeenCalledWith('loc-1');
    expect(props.onZoneChange).toHaveBeenCalledWith('North');
    // dialog closes
    await waitFor(() => expect(screen.queryByTestId('loc-dialog')).toBeNull());
  });

  it('applies via onAutoApply and persists a changed location', async () => {
    const { props } = renderHeader({ selectedLocationId: 'loc-1' }, [
      ...headerMocks(),
      policiesMock,
      setLocationMock('loc-2', 'ZoneB'),
    ]);
    await screen.findByTestId('greeting');
    fireEvent.click(screen.getByText('open-location'));
    await screen.findByTestId('loc-dialog');
    fireEvent.click(screen.getByText('auto-apply'));
    expect(props.onLocationChange).toHaveBeenCalledWith('loc-2');
    expect(props.onZoneChange).toHaveBeenCalledWith('ZoneB');
    await waitFor(() => expect(screen.queryByTestId('loc-dialog')).toBeNull());
  });

  it('opens the location dialog in response to the global event', async () => {
    renderHeader();
    await screen.findByTestId('greeting');
    fireEvent(window, new Event(OPEN_LOCATION_PICKER_EVENT));
    expect(await screen.findByTestId('loc-dialog')).toBeInTheDocument();
  });

  it('opens the account menu page', async () => {
    renderHeader();
    await screen.findByTestId('greeting');
    fireEvent.click(screen.getByLabelText('Open account menu'));
    // The menu is its own route now, so opening it is a plain push.
    expect(mockNavigate).toHaveBeenCalledWith('/menu');
  });

  it('forwards notification toasts to the toast component', async () => {
    renderHeader();
    await screen.findByTestId('greeting');
    expect(screen.getByTestId('toast')).toHaveTextContent('no-toast');
    fireEvent.click(screen.getByTestId('bell'));
    expect(screen.getByTestId('toast')).toHaveTextContent('T');
    fireEvent.click(screen.getByText('close-toast'));
    expect(screen.getByTestId('toast')).toHaveTextContent('no-toast');
  });

  it('renders the studio chip and opens the switch dialog in a non-USER mode', async () => {
    studioModeValue = 'HOST';
    renderHeader();
    const chip = await screen.findByText('Host Studio');
    // greeting not rendered in studio mode; search hidden
    expect(screen.queryByTestId('greeting')).toBeNull();
    expect(screen.queryByTestId('search')).toBeNull();
    fireEvent.click(chip);
    const dialog = await screen.findByTestId('studio-switch');
    expect(dialog).toBeInTheDocument();
    fireEvent.click(screen.getByText('select-host'));
    expect(mockSetMode).toHaveBeenCalledWith('HOST');
    // A role switch lands on the role's Studio page, not its dashboard.
    expect(mockNavigate).toHaveBeenCalledWith('/host/options');
  });

  it('closes the switch dialog without changing the role when it is dismissed', async () => {
    studioModeValue = 'HOST';
    renderHeader();
    fireEvent.click(await screen.findByText('Host Studio'));
    fireEvent.click(await screen.findByText('close-switch'));
    expect(screen.queryByTestId('studio-switch')).toBeNull();
    expect(mockSetMode).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('falls back to USER when the persisted studio mode is not in the user roles', async () => {
    studioModeValue = 'VENUE'; // me.roles = ['HOST'] -> resolveMode -> USER
    renderHeader();
    // USER mode -> greeting present, no chip
    await screen.findByTestId('greeting');
    expect(screen.queryByText('Venue Studio')).toBeNull();
  });

  it('renders minimal mode with survey actions and no tabs/alert', async () => {
    renderHeader({ minimal: true });
    const survey = await screen.findByTestId('survey-actions');
    expect(survey).toBeInTheDocument();
    expect(screen.queryByTestId('tabs')).toBeNull();
    expect(screen.queryByText('Verify your email')).toBeNull();
    fireEvent.click(survey);
    expect(mockLogout).toHaveBeenCalled();
  });

  it('auto-defaults location to the persisted choice when none selected', async () => {
    const { props } = renderHeader({ selectedLocationId: '' });
    await screen.findByTestId('greeting');
    await waitFor(() => expect(props.onLocationChange).toHaveBeenCalledWith('loc-1'));
  });

  it('auto-defaults super category when none selected', async () => {
    const { props } = renderHeader({ selectedSuperCategory: '' });
    await screen.findByTestId('greeting');
    await waitFor(() => expect(props.onSuperCategoryChange).toHaveBeenCalledWith('all'));
  });

  it('no longer carries a cart entry point even with items — the bottom bar owns the cart', async () => {
    seedCart(3);
    renderHeader();
    await screen.findByTestId('greeting');
    expect(screen.queryByRole('button', { name: /open cart/i })).toBeNull();
    expect(screen.queryByText('3')).toBeNull();
  });

  it('drops the cart entry point entirely once products are switched off', async () => {
    seedCart(3);
    renderHeader({}, [...headerMocks(), policiesMock, flagsMock(false)]);
    await screen.findByTestId('greeting');
    expect(screen.queryByRole('button', { name: /open cart/i })).toBeNull();
  });

  it('shows no cart entry point while the cart is empty', async () => {
    renderHeader();
    await screen.findByTestId('greeting');
    expect(screen.queryByRole('button', { name: /open cart/i })).toBeNull();
  });

  it('shows no cart entry point in a studio mode either', async () => {
    seedCart(2);
    studioModeValue = 'HOST';
    renderHeader();
    await screen.findByText('Host Studio');
    expect(screen.queryByRole('button', { name: /open cart/i })).toBeNull();
  });

  it('hides the cart entry point in minimal (survey) mode', async () => {
    seedCart(2);
    renderHeader({ minimal: true });
    await screen.findByTestId('survey-actions');
    expect(screen.queryByRole('button', { name: /open cart/i })).toBeNull();
  });

  it('does not render the verify alert when the email is already verified', async () => {
    const verified = { ...headerData, me: { ...headerData.me, is_email_verified: true } };
    renderHeader({}, [...headerMocks(verified), policiesMock]);
    await screen.findByTestId('greeting');
    expect(screen.queryByText('Verify your email')).toBeNull();
  });
});

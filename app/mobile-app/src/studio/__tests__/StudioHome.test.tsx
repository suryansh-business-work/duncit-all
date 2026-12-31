import { act, fireEvent, screen, within } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';
import { StudioFrame } from '../components/StudioFrame';
import { StudioHome } from '../StudioHome';

const mockGoBack = jest.fn();
let mockParams: { search?: string; tab?: 'studio' } | undefined;
let mockRoles: string[] | undefined;
let mockFlags: { key: string; enabled: boolean }[] | undefined;

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useRoute: () => ({ params: mockParams }),
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('@/hooks/useGoBack', () => ({ useGoBack: () => mockGoBack }));
jest.mock('@/hooks/useMe', () => ({
  useMe: () => ({ data: mockRoles ? { me: { roles: mockRoles } } : undefined }),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({
  useFeatureFlag: () => true,
  usePublicFeatureFlags: () => mockFlags,
}));
let mockBlocked = false;
jest.mock('@/hooks/useStudioEmailGate', () => ({
  useStudioEmailGate: () => ({ blocks: () => mockBlocked }),
}));
jest.mock('@/components/notifications', () => {
  const { View } = jest.requireActual('react-native');
  return { NotificationsBell: () => <View testID="bell" /> };
});
jest.mock('../components/VenuePicker', () => {
  const { Text } = jest.requireActual('react-native');
  return { VenuePicker: () => <Text>venue-picker</Text> };
});
jest.mock('../screens/DashboardTab', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    DashboardTab: ({ studio }: { studio: { id: string } }) => <Text>{`home:${studio.id}`}</Text>,
  };
});
jest.mock('../screens/StudioOptionsTab', () => {
  const { TextInput } = jest.requireActual('react-native');
  return {
    StudioOptionsTab: ({ mode }: { mode: string }) => (
      <TextInput testID="options" accessibilityHint={mode} />
    ),
  };
});
jest.mock('../screens/AccountTab', () => {
  const { Text } = jest.requireActual('react-native');
  return { AccountTab: () => <Text>account</Text> };
});
jest.mock('../screens/VenueSmartTabs', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    OrdersTab: () => <Text>orders</Text>,
    PosTab: () => <Text>pos</Text>,
    TablesTab: () => <Text>tables</Text>,
  };
});

const show = (mode: 'HOST' | 'VENUE' | 'CLUB' | 'ECOMM' = 'HOST') =>
  renderWithProviders(<StudioHome mode={mode} testID="studio" />);
const press = (id: string) => fireEvent.press(screen.getByTestId(id));

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = undefined;
  mockBlocked = false;
  mockRoles = ['HOST', 'VENUE_OWNER', 'CLUB_ADMIN', 'ECOMM_MANAGER'];
  mockFlags = undefined;
});

it.each([
  ['HOST', 'host', 'Host Studio'],
  ['CLUB', 'club', 'Club Admin Studio'],
  ['ECOMM', 'brand', 'Brand Studio'],
] as const)('%s: opens on its own app’s dashboard, under its app’s name', (mode, id, name) => {
  show(mode);
  expect(screen.getByText(`home:${id}`)).toBeTruthy();
  expect(within(screen.getByTestId('studio-title')).getByText(name)).toBeTruthy();
  expect(screen.queryByTestId('options')).toBeNull();
});

it('leads Venue Studio with the venue picker', () => {
  show('VENUE');
  expect(screen.getByText('venue-picker')).toBeTruthy();
  expect(screen.queryByTestId('studio-title')).toBeNull();
});

it('moves between the studio app’s tabs, keeping an opened one as it was', () => {
  show();
  press('studio-tab-StudioTab');
  fireEvent.changeText(screen.getByTestId('options'), 'food');
  const options = screen.getByTestId('options');
  press('studio-tab-AccountTab');
  expect(screen.getByText('account')).toBeTruthy();
  expect(screen.getByTestId('studio-tab-AccountTab').props['aria-selected']).toBe(true);
  press('studio-tab-StudioTab');
  expect(screen.getByTestId('options')).toBe(options);
});

it.each([[{ search: '1' }], [{ tab: 'studio' as const }]])(
  'opens on the options for %p',
  (params) => {
    mockParams = params;
    show();
    expect(screen.getByTestId('options').props.accessibilityHint).toBe('HOST');
    expect(screen.queryByText('home:host')).toBeNull();
  },
);

it('keeps the bell in the top row, unless nobody is signed in', () => {
  show();
  expect(screen.getByTestId('bell')).toBeTruthy();
  screen.unmount();
  renderWithProviders(
    <StudioFrame testID="frame" title={null} bell={false}>
      {null}
    </StudioFrame>,
  );
  expect(screen.queryByTestId('bell')).toBeNull();
});

it('goes back to the Duncit app from its top row', () => {
  show();
  press('studio-back');
  expect(mockGoBack).toHaveBeenCalledTimes(1);
});

it('gives an account without the role the options alone, with no tab bar', () => {
  mockRoles = undefined;
  show();
  expect(screen.getByTestId('options')).toBeTruthy();
  expect(screen.queryByTestId('studio-tab-bar')).toBeNull();
  expect(screen.queryByText('home:host')).toBeNull();
});

it('keeps an unverified email out of the dashboard, on the options that say why', () => {
  mockBlocked = true;
  show();
  expect(screen.getByTestId('options')).toBeTruthy();
  expect(screen.queryByTestId('studio-tab-bar')).toBeNull();
  expect(screen.queryByText('home:host')).toBeNull();
});

it('turns Venue Studio into the Venue Smart tabs, and leaves one switched off while open', () => {
  mockFlags = [
    { key: 'venue_smart_pos', enabled: true },
    { key: 'venue_smart_kitchen_orders', enabled: true },
    { key: 'venue_smart_tables', enabled: true },
  ];
  show('VENUE');
  press('studio-tab-OrdersTab');
  expect(screen.getByText('orders')).toBeTruthy();
  press('studio-tab-TablesTab');
  expect(screen.getByText('tables')).toBeTruthy();
  press('studio-tab-PosTab');
  expect(screen.getByText('pos')).toBeTruthy();
  // Studio and Account open from More, without a button of their own.
  expect(screen.queryByTestId('studio-tab-StudioTab')).toBeNull();
  press('studio-tab-MoreTab');
  press('venue-smart-more-studio');
  expect(screen.getByTestId('options')).toBeTruthy();
  press('studio-tab-PosTab');
  mockFlags = [{ key: 'venue_smart_tables', enabled: true }];
  act(() => screen.rerender(<StudioHome mode="VENUE" testID="studio" />));
  expect(screen.queryByText('pos')).toBeNull();
  expect(screen.getByTestId('studio-tab-HomeTab').props['aria-selected']).toBe(true);
});

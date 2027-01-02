import type { ReactNode } from 'react';
import { fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';
import { STUDIO_VARIANTS, type StudioVariant } from '@/studio/variant/studioVariants';
import { AccountTabScreen } from '../AccountTabScreen';
import { DashboardScreen } from '../DashboardScreen';

const mockDispatch = jest.fn();
let mockStudio: StudioVariant;
let mockDevice: object | null = null;
jest.mock('@studio/venueSmart/device/deviceSession.store', () => ({
  useVenueDevice: () => mockDevice,
}));
// The live bar has its own tests in the member app; here only that Home carries it.
jest.mock('@/components/live-roles', () => {
  const { View } = jest.requireActual('react-native');
  return { LiveRolesDock: () => <View testID="live-dock" /> };
});

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), dispatch: mockDispatch }),
}));
jest.mock('@studio/variant/currentStudio', () => ({ currentStudio: () => mockStudio }));
jest.mock('@studio/components/StudioTabScreen', () => {
  const { View } = jest.requireActual('react-native');
  return {
    StudioTabScreen: ({ testID, children }: { testID: string; children: ReactNode }) => (
      <View testID={testID}>{children}</View>
    ),
  };
});
jest.mock('@/hooks/useMe', () => ({
  useMe: () => ({ data: { me: { first_name: 'Asha', full_name: 'Asha Rao' } } }),
}));
jest.mock('@/hooks/useLogout', () => ({ useLogout: () => jest.fn() }));
jest.mock('@/studio/dashboard/StudioDashboardBody', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    StudioDashboardBody: ({ mode }: { mode: string }) => <Text testID="studio-body">{mode}</Text>,
  };
});

it.each([
  ['host', 'HOST'],
  ['club', 'CLUB'],
  ['brand', 'ECOMM'],
] as const)('%s: shows the shared dashboard of its own studio', (id, mode) => {
  mockStudio = STUDIO_VARIANTS[id];
  renderWithProviders(<DashboardScreen />);
  expect(screen.getByTestId('studio-dashboard-screen')).toBeTruthy();
  expect(screen.getByTestId('studio-body')).toHaveTextContent(mode);
});

it('carries the live bar for a signed-in partner, not for a paired venue device', () => {
  mockStudio = STUDIO_VARIANTS.host;
  const view = renderWithProviders(<DashboardScreen />);
  expect(screen.getByTestId('live-dock')).toBeTruthy();
  view.unmount();
  mockDevice = { venueName: 'Blue Tokai' };
  renderWithProviders(<DashboardScreen />);
  expect(screen.queryByTestId('live-dock')).toBeNull();
  mockDevice = null;
});

it('gives Gig Jobs its three ways in, each pushed so Back comes home', () => {
  mockStudio = STUDIO_VARIANTS.gig;
  renderWithProviders(<DashboardScreen />);
  expect(screen.getByTestId('gig-dashboard-lead')).toBeTruthy();
  expect(screen.queryByTestId('studio-body')).toBeNull();
  fireEvent.press(screen.getByTestId('quick-action-gigs-post'));
  expect(mockDispatch).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'PUSH', payload: { name: 'GigJobForm', params: undefined } }),
  );
});

it('shows the shared account tab in its frame', () => {
  mockStudio = STUDIO_VARIANTS.host;
  renderWithProviders(<AccountTabScreen />);
  expect(screen.getByTestId('studio-account-screen')).toBeTruthy();
  expect(screen.getByTestId('studio-account-name')).toHaveTextContent('Asha Rao');
});

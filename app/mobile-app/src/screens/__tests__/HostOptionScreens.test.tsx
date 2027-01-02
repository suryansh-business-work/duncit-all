import { screen } from '@testing-library/react-native';

import { HostCategoriesScreen, HostShareScreen } from '@/screens/HostOptionScreens';
import { renderWithProviders } from '@/utils/test-utils';

let mockMe: { data?: { me: { roles: string[] } }; isLoading: boolean };
jest.mock('@/hooks/useMe', () => ({ useMe: () => mockMe }));
jest.mock('@/hooks/useHostPayouts', () => ({ useHostPayouts: () => ({ total: 3 }) }));
jest.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/components/StackScreen', () => ({
  StackScreen: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/components/host-manage/HostShareSection', () => ({
  HostShareSection: mockStub('host-share'),
}));
jest.mock('@/components/host-manage/HostCategoriesCard', () => ({
  HostCategoriesCard: mockStub('host-categories'),
}));
jest.mock('@/components/host-manage/HostApplyBanner', () => ({
  HostApplyBanner: mockStub('host-apply'),
}));

function mockStub(testID: string) {
  return (props: object) =>
    jest
      .requireActual('react')
      .createElement(jest.requireActual('react-native').View, { ...props, testID });
}

const signedIn = (roles: string[]) => ({ data: { me: { roles } }, isLoading: false });

describe('Host option screens', () => {
  it('shows an approved host their payouts', () => {
    mockMe = signedIn(['HOST']);
    renderWithProviders(<HostShareScreen />);
    expect(screen.getByTestId('host-share').props.total).toBe(3);
  });

  it('shows an approved host their categories and how to apply for more', () => {
    mockMe = signedIn(['HOST']);
    renderWithProviders(<HostCategoriesScreen />);
    expect(screen.getByTestId('host-categories')).toBeOnTheScreen();
    expect(screen.getByTestId('host-apply')).toBeOnTheScreen();
  });

  it('keeps the host content from an account that is not a host', () => {
    mockMe = signedIn(['USER']);
    renderWithProviders(<HostCategoriesScreen />);
    expect(screen.queryByTestId('host-categories')).toBeNull();
    expect(screen.queryByLabelText('mweb.a11y.loading')).toBeNull();
  });

  it('spins while the account is still loading', () => {
    mockMe = { isLoading: true };
    renderWithProviders(<HostShareScreen />);
    expect(screen.getByLabelText('mweb.a11y.loading')).toBeOnTheScreen();
    expect(screen.queryByTestId('host-share')).toBeNull();
  });
});

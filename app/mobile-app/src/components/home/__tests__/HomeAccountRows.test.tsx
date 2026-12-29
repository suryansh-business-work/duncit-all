import { fireEvent, screen } from '@testing-library/react-native';

import { HomeAccountRows } from '@/components/home/HomeAccountRows';
import { renderWithProviders } from '@/utils/test-utils';

let mockMe: Record<string, unknown> | null = null;
const mockNavigate = jest.fn();
jest.mock('@/hooks/useMe', () => ({ useMe: () => ({ data: mockMe ? { me: mockMe } : null }) }));
jest.mock('@/components/status/StatusRail', () => ({ StatusRail: () => null }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
// The ask reads the server itself and has its own tests; here it is who it is given and where it leads.
jest.mock('@/components/home/MarketingAskBanner', () => ({
  MarketingAskBanner: ({ userId, onChoose }: { userId: string; onChoose: () => void }) => {
    const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
    return (
      <Text testID="marketing-ask" onPress={onChoose}>
        {userId}
      </Text>
    );
  },
}));

beforeEach(() => jest.clearAllMocks());

describe('HomeAccountRows', () => {
  it('asks a signed-in member about offers and news, and opens that choice', () => {
    mockMe = { user_id: 'u1', first_name: 'Asha', email: 'a@x.com', is_email_verified: true };
    renderWithProviders(<HomeAccountRows />);
    expect(screen.getByTestId('marketing-ask')).toHaveTextContent('u1');
    fireEvent.press(screen.getByTestId('marketing-ask'));
    expect(mockNavigate).toHaveBeenCalledWith('MarketingPreference');
    expect(screen.queryByTestId('verify-email-banner')).toBeNull();
  });

  it('opens Profile from the unverified email line', () => {
    mockMe = { user_id: 'u1', email: 'a@x.com', is_email_verified: false };
    renderWithProviders(<HomeAccountRows />);
    fireEvent.press(screen.getByTestId('verify-email-banner'));
    expect(mockNavigate).toHaveBeenCalledWith('Profile', { verifyEmail: true });
  });

  it('asks nothing before the member is known', () => {
    mockMe = null;
    renderWithProviders(<HomeAccountRows />);
    expect(screen.queryByTestId('marketing-ask')).toBeNull();
  });
});

import { fireEvent, screen } from '@testing-library/react-native';

import { useClubAdminClubs } from '@/hooks/useClubAdminClubs';
import { ClubManageScreen } from '@/screens/ClubManageScreen';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn(), navigate: mockNavigate }),
}));
jest.mock('@/hooks/useTranslation', () => {
  const t = (key: string) => key;
  return { useTranslation: () => ({ t }) };
});
jest.mock('@/hooks/useDebouncedValue', () => ({ useDebouncedValue: (value: string) => value }));
jest.mock('@/hooks/useClubAdminClubs', () => ({ useClubAdminClubs: jest.fn() }));
jest.mock('@/components/studio', () => ({ useClubStudioPods: () => ({}) }));
jest.mock('@/components/change-requests/ClubStudioChangeRequests', () => ({
  ClubStudioChangeRequests: () => null,
}));

const club = {
  id: 'c1',
  club_name: 'Smash Club',
  super_category: null,
  category: null,
  locality: null,
  is_verified: true,
  cover_image_url: null,
  followers_count: 0,
  total_pods: 0,
  upcoming_pods: 0,
  matched_venues_count: 0,
};

beforeEach(() => {
  jest.clearAllMocks();
  (useClubAdminClubs as jest.Mock).mockReturnValue({
    clubs: [club],
    isLoading: false,
    hasError: false,
    refetch: jest.fn(),
  });
});

describe('ClubManageScreen', () => {
  it('opens a club’s pods, its editor and its hosts', () => {
    renderWithProviders(<ClubManageScreen />);
    fireEvent.press(screen.getByTestId('club-studio-club-c1-open-pods'));
    expect(mockNavigate).toHaveBeenLastCalledWith('ClubPods', { clubId: 'c1' });
    fireEvent.press(screen.getByTestId('club-studio-club-c1-edit'));
    expect(mockNavigate).toHaveBeenLastCalledWith('ClubEdit', { clubId: 'c1' });
    fireEvent.press(screen.getByTestId('club-studio-club-c1-hosts'));
    expect(mockNavigate).toHaveBeenLastCalledWith('ClubHosts', { clubId: 'c1' });
  });

  it('searches the clubs on the server', () => {
    renderWithProviders(<ClubManageScreen />);
    fireEvent.changeText(screen.getByTestId('field-club-studio-clubs-search'), ' smash ');
    expect(useClubAdminClubs).toHaveBeenLastCalledWith('smash');
  });
});

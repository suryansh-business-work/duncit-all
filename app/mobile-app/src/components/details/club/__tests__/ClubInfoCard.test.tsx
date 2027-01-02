import { fireEvent, screen } from '@testing-library/react-native';

import { ClubInfoCard } from '../ClubInfoCard';
import { renderWithProviders } from '@/utils/test-utils';

const members = [{ user_id: 'u1', full_name: 'Asha Rao', profile_photo: 'https://img/a.jpg' }];

const card = (over: Partial<Parameters<typeof ClubInfoCard>[0]> = {}) => {
  const onOpenProfile = jest.fn();
  renderWithProviders(
    <ClubInfoCard
      locality="Gomti Nagar"
      venueCount={2}
      memberIds={['u1', 'u2', 'u3']}
      members={members}
      friendIds={[]}
      onOpenProfile={onOpenProfile}
      {...over}
    />,
  );
  return onOpenProfile;
};

describe('ClubInfoCard', () => {
  it('says where the club meets and how many are in it', () => {
    card();
    expect(screen.getByTestId('club-summary-header-locality')).toHaveTextContent('Gomti Nagar');
    expect(screen.getByText('Meets at 2 venues')).toBeOnTheScreen();
    expect(screen.getByText('3 members')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-friends-view-all')).toBeNull();
  });

  it('draws nothing for a club with no place and no members', () => {
    card({ locality: null, venueCount: 0, memberIds: [] });
    expect(screen.queryByTestId('club-info-card')).toBeNull();
  });

  it('names the area even before any venue is linked', () => {
    card({ venueCount: 0, memberIds: [] });
    expect(screen.getByTestId('club-summary-header-locality')).toHaveTextContent(/Gomti Nagar/);
    expect(screen.queryByText(/Meets at/)).toBeNull();
  });

  it('keeps only the row for the venues', () => {
    card({ locality: null, venueCount: 1, memberIds: [] });
    expect(screen.getByText('Meets at 1 venue')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-members')).toBeNull();
  });

  it('keeps only the row for the people', () => {
    card({ locality: null, venueCount: 0, memberIds: ['u1'] });
    expect(screen.queryByTestId('club-info-place')).toBeNull();
    expect(screen.getByText('1 member')).toBeOnTheScreen();
  });

  it('names the friends in their own list, which closes and opens a profile', () => {
    const onOpenProfile = card({ friendIds: ['u1', 'u2'] });
    fireEvent.press(screen.getByText('2 friends'));
    expect(screen.getByTestId('club-friends-dialog')).toHaveTextContent(/Asha Rao/);
    // A friend whose profile did not load still has their row.
    expect(screen.getByTestId('club-friend-u2')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('friends-modal-close'));
    expect(screen.queryByTestId('club-friends-dialog')).toBeNull();

    fireEvent.press(screen.getByTestId('club-friends-view-all'));
    fireEvent.press(screen.getByTestId('club-friend-u1'));
    expect(onOpenProfile).toHaveBeenCalledWith('u1');
    expect(screen.queryByTestId('club-friends-dialog')).toBeNull();
  });
});

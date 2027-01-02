import { screen } from '@testing-library/react-native';

import { ClubSummary } from '../ClubSummary';
import { renderWithProviders } from '@/utils/test-utils';

const club = {
  club_name: 'Badminton Buddies',
  club_description: 'We smash shuttles',
  is_verified: true,
  rating: 4.75,
  ratings_count: 32,
} as never;

describe('ClubSummary', () => {
  it('shows the rating, name, verified mark, category and description', () => {
    renderWithProviders(<ClubSummary club={club} categoryCrumbs={['Sports', 'Badminton']} />);
    expect(screen.getByTestId('club-summary-rating')).toHaveTextContent(/4\.8 · 32 ratings/);
    expect(screen.getByTestId('club-summary-title')).toHaveTextContent('Badminton Buddies');
    expect(screen.getByTestId('club-summary-verified')).toBeOnTheScreen();
    expect(screen.getByTestId('category-breadcrumb')).toHaveTextContent('Sports › Badminton');
    expect(screen.getByText('We smash shuttles')).toBeOnTheScreen();
  });

  it('says one rating in the singular, with no score yet', () => {
    renderWithProviders(
      <ClubSummary
        club={{ club_name: 'New', rating: null, ratings_count: 1 } as never}
        categoryCrumbs={[]}
      />,
    );
    expect(screen.getByTestId('club-summary-rating')).toHaveTextContent(/0\.0 · 1 rating$/);
  });

  it('leaves out everything a new club does not have', () => {
    renderWithProviders(
      <ClubSummary club={{ club_name: 'Bare Club' } as never} categoryCrumbs={[]} />,
    );
    expect(screen.getByText('Bare Club')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-summary-rating')).toBeNull();
    expect(screen.queryByTestId('club-summary-verified')).toBeNull();
  });
});

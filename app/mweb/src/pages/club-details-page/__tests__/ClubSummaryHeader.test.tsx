import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import ClubSummaryHeader from '../ClubSummaryHeader';

const club = {
  club_name: 'Badminton Buddies',
  club_description: 'We smash shuttles',
  is_verified: true,
  rating: 4.75,
  ratings_count: 32,
};
const crumbs = ['Sports', 'Racquet', 'Badminton'] as const;

describe('ClubSummaryHeader', () => {
  it('shows the rating, name, verified mark, category and description', () => {
    render(<ClubSummaryHeader club={club} categoryCrumbs={crumbs} />);
    expect(screen.getByTestId('club-summary-rating')).toHaveTextContent('4.8 · 32 ratings');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Badminton Buddies');
    expect(screen.getByTestId('club-summary-verified')).toBeInTheDocument();
    expect(screen.getByText('Badminton')).toBeInTheDocument();
    expect(screen.getByText('We smash shuttles')).toBeInTheDocument();
  });

  it('says one rating in the singular', () => {
    render(<ClubSummaryHeader club={{ ...club, rating: null, ratings_count: 1 }} categoryCrumbs={[]} />);
    expect(screen.getByTestId('club-summary-rating')).toHaveTextContent('0.0 · 1 rating');
  });

  it('leaves out everything a new club does not have', () => {
    render(<ClubSummaryHeader club={{ club_name: 'Bare Club' }} categoryCrumbs={[]} />);
    expect(screen.getByText('Bare Club')).toBeInTheDocument();
    expect(screen.queryByTestId('club-summary-rating')).not.toBeInTheDocument();
    expect(screen.queryByTestId('club-summary-verified')).not.toBeInTheDocument();
    expect(screen.queryByText('Badminton')).not.toBeInTheDocument();
  });
});

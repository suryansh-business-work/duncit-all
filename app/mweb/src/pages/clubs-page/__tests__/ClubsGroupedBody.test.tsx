import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { spacing } from '@duncit/auth-tokens';
import ClubsGroupedBody from '../ClubsGroupedBody';

// The grid reads its own ads and has its own suite; only the sections matter here.
vi.mock('../ClubsGrid', () => ({ default: () => <div />, CLUBS_GRID_SX: {} }));

const clubs = [
  { id: 'c1', club_name: 'Runners', location_id: 'l1', locality: 'Gomti Nagar' },
  { id: 'c2', club_name: 'Readers', location_id: 'l1', locality: 'Hazratganj' },
];

const body = (activeCityId: string) =>
  render(
    <ClubsGroupedBody
      clubs={activeCityId ? clubs : []}
      locations={[]}
      facts={{ podCounts: new Map(), nextPods: new Map(), categories: new Map() }}
      activeCityId={activeCityId}
      onOpenCity={vi.fn()}
      onOpenClub={vi.fn()}
      onOpenPod={vi.fn()}
    />,
  );

describe('ClubsGroupedBody spacing', () => {
  it('sets the localities a section gap apart', () => {
    body('l1');
    expect(screen.getAllByTestId('clubs-locality-heading')).toHaveLength(2);
    const sections = screen.getByTestId('clubs-localities').children;
    expect(sections[1]).toHaveStyle({ marginTop: `${spacing.sectionGap}px` });
  });

  it('draws no locality column when there is nothing to list', () => {
    body('');
    expect(screen.queryByTestId('clubs-localities')).toBeNull();
    expect(screen.getByTestId('clubs-list-empty')).toBeInTheDocument();
  });
});

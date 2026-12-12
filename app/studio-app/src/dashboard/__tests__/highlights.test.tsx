import { render, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';
import { STUDIO_APP_IDS } from '@studio/variant/studioVariants';
import { HIGHLIGHTS } from '../highlights';
import { BrandHighlights } from '../highlights/BrandHighlights';
import { ClubHighlights } from '../highlights/ClubHighlights';
import { HostHighlights } from '../highlights/HostHighlights';
import { VenueHighlights } from '../highlights/VenueHighlights';

let mockHost: {
  stats: { total: number; upcoming: number; paid: number };
  earnings: { total: number } | null;
};
let mockProductsVisible = true;
let mockProducts: { available_count: number }[] = [];
const mockEcommDashboard = jest.fn();
const mockClubDashboard = jest.fn();

jest.mock('@/hooks/useHostDashboard', () => ({ useHostDashboard: () => mockHost }));
jest.mock('@/hooks/useClubAdminDashboard', () => ({
  useClubAdminDashboard: (range: string) => {
    mockClubDashboard(range);
    return {
      data: {
        clubs: [{ id: 'c1' }, { id: 'c2' }, { id: 'c3' }],
        kpis: { total_pods: 14, total_bookings: 120, total_attendees: 96 },
      },
    };
  },
}));
jest.mock('@/hooks/useProductVisibility', () => ({
  useProductVisibility: () => ({ visible: mockProductsVisible }),
}));
jest.mock('@/hooks/useStudioDashboards', () => ({
  useEcommDashboard: (visible: boolean) => {
    mockEcommDashboard(visible);
    return { products: mockProducts };
  },
}));
jest.mock('@/components/studio/StatTile', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    StatTile: ({ label, value }: { label: string; value: number }) => (
      <Text testID={`stat-${label}`}>{String(value)}</Text>
    ),
  };
});
jest.mock('@/components/earnings/EarningsSummaryTiles', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    EarningsSummaryTiles: ({ summary }: { summary: { total: number } }) => (
      <Text testID="earnings-summary">{String(summary.total)}</Text>
    ),
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  mockHost = { stats: { total: 9, upcoming: 3, paid: 5 }, earnings: { total: 4200 } };
  mockProductsVisible = true;
  mockProducts = [{ available_count: 4 }, { available_count: 0 }, { available_count: 1 }];
});

describe('HIGHLIGHTS', () => {
  it('gives every studio its own block', () => {
    expect(Object.keys(HIGHLIGHTS).sort()).toEqual([...STUDIO_APP_IDS].sort());
    expect(HIGHLIGHTS).toMatchObject({
      venue: VenueHighlights,
      host: HostHighlights,
      club: ClubHighlights,
      brand: BrandHighlights,
    });
  });

  it('shows no figures in Gig Jobs', () => {
    expect(render(<HIGHLIGHTS.gig />).toJSON()).toBeNull();
  });
});

describe('HostHighlights', () => {
  it('shows all, upcoming and paid pods under "At a glance", then the earnings', () => {
    renderWithProviders(<HostHighlights />);
    expect(screen.getByTestId('studio-highlights')).toBeTruthy();
    expect(screen.getByText('At a glance')).toBeTruthy();
    expect(screen.getByTestId('stat-Pods')).toHaveTextContent('9');
    expect(screen.getByTestId('stat-Upcoming')).toHaveTextContent('3');
    expect(screen.getByTestId('stat-Paid pods')).toHaveTextContent('5');
    expect(screen.getByTestId('earnings-summary')).toHaveTextContent('4200');
  });

  it('leaves the earnings out until they have loaded', () => {
    mockHost = { ...mockHost, earnings: null };
    renderWithProviders(<HostHighlights />);
    expect(screen.getByTestId('stat-Pods')).toHaveTextContent('9');
    expect(screen.queryByTestId('earnings-summary')).toBeNull();
  });
});

describe('ClubHighlights', () => {
  it('shows the last 30 days across the admin’s clubs', () => {
    renderWithProviders(<ClubHighlights />);
    expect(mockClubDashboard).toHaveBeenCalledWith('30d');
    expect(screen.getByTestId('stat-Clubs')).toHaveTextContent('3');
    expect(screen.getByTestId('stat-Pods')).toHaveTextContent('14');
    expect(screen.getByTestId('stat-Bookings')).toHaveTextContent('120');
    expect(screen.getByTestId('stat-Attendees')).toHaveTextContent('96');
  });
});

describe('BrandHighlights', () => {
  it('counts the products listed and the ones in stock', () => {
    renderWithProviders(<BrandHighlights />);
    expect(mockEcommDashboard).toHaveBeenCalledWith(true);
    expect(screen.getByTestId('stat-Products')).toHaveTextContent('3');
    expect(screen.getByTestId('stat-In stock')).toHaveTextContent('2');
  });

  it('shows zero in stock when every product has sold out', () => {
    mockProducts = [{ available_count: 0 }];
    renderWithProviders(<BrandHighlights />);
    expect(screen.getByTestId('stat-Products')).toHaveTextContent('1');
    expect(screen.getByTestId('stat-In stock')).toHaveTextContent('0');
  });

  it('asks for nothing and shows nothing while products are off in Admin', () => {
    mockProductsVisible = false;
    renderWithProviders(<BrandHighlights />);
    expect(mockEcommDashboard).toHaveBeenCalledWith(false);
    expect(screen.queryByTestId('studio-highlights')).toBeNull();
  });
});

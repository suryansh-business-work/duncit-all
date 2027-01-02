import { screen } from '@testing-library/react-native';
import { Text } from 'tamagui';

import { spacing } from '@duncit/auth-tokens';

import { FeedList } from '@/components/FeedList';
import { ClubsFeedRow } from '@/components/home/ClubsFeedRow';
import { ClubsSearchFilter } from '@/components/home/ClubsSearchFilter';
import { NotificationsHero } from '@/components/notifications/NotificationsHero';
import { PodListView } from '@/components/pod-list/PodListView';
import type { HomePod } from '@/hooks/useHomeFeed';
import { TicketSummaryCard } from '@/screens/TicketDetailsScreen/TicketSummaryCard';
import type { TicketDetail } from '@/hooks/useUnifiedTickets';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('@/hooks/useDetailNav', () => ({ useDetailNav: () => ({ openPod: jest.fn() }) }));
// Only the width the list hands its card matters here; the card has its own suite.
jest.mock('@/components/home/PodCard', () => {
  const { Text: MockText } = jest.requireActual('react-native');
  return {
    POD_CARD_HEIGHT: 300,
    PodCard: ({ width }: { width: number }) => <MockText testID="card-width">{width}</MockText>,
  };
});
const mockWidth = 390;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 3, fontScale: 1 }),
}));

const pageInset = { marginLeft: spacing.screen, marginRight: spacing.screen };

const localityRow = (first: boolean) =>
  renderWithProviders(
    <ClubsFeedRow
      entry={{ kind: 'locality', key: 'locality-gomti', title: 'Gomti Nagar' }}
      first={first}
      facts={{ podCounts: new Map(), nextPods: new Map(), categories: new Map() }}
      onOpenCity={jest.fn()}
      onOpenClub={jest.fn()}
      onOpenPod={jest.fn()}
    />,
  );

describe('one page gutter', () => {
  it('sizes a full-list pod card to the gutter on both sides', () => {
    const pod = { id: 'p1', pod_title: 'Sunday Badminton' } as HomePod;
    renderWithProviders(<PodListView pods={[pod]} emptyText="Nothing" testID="list" />);
    expect(screen.getByTestId('card-width')).toHaveTextContent(
      String(mockWidth - spacing.screen * 2),
    );
  });

  it('insets the notifications switch and the ticket summary like their lists', () => {
    renderWithProviders(<NotificationsHero enabled onToggle={jest.fn()} />);
    expect(screen.getByTestId('notifications-hero')).toHaveStyle(pageInset);
    const ticket = {
      id: 'ticket-000001',
      subject: 'Refund',
      status: 'OPEN',
      category: 'PAYMENT',
    } as TicketDetail;
    renderWithProviders(<TicketSummaryCard ticket={ticket} />);
    expect(screen.getByTestId('ticket-summary-card')).toHaveStyle(pageInset);
  });
});

describe('one section rhythm', () => {
  it('spaces list cards a card gap apart inside the page gutter', () => {
    renderWithProviders(
      <FeedList
        testID="feed"
        isLoading={false}
        isEmpty={false}
        emptyText="Nothing"
        data={['one']}
        keyExtractor={(item) => item}
        renderItem={(item) => <Text>{item}</Text>}
      />,
    );
    expect(screen.getByTestId('feed').props.contentContainerStyle).toMatchObject({
      padding: spacing.lg,
      paddingHorizontal: spacing.screen,
      gap: spacing.cardGap,
    });
  });

  it('opens a section gap above every locality but the first', () => {
    const { unmount } = localityRow(true);
    expect(screen.getByTestId('clubs-locality-section')).toHaveStyle({ paddingTop: 0 });
    unmount();
    localityRow(false);
    expect(screen.getByTestId('clubs-locality-section')).toHaveStyle({
      paddingTop: spacing.sectionGap - spacing.cardGap,
    });
  });

  it('leaves the results one section gap under the Clubs filters', () => {
    renderWithProviders(
      <ClubsSearchFilter
        query=""
        onQueryChange={jest.fn()}
        categoryId=""
        categoryOptions={[]}
        onCategoryChange={jest.fn()}
      />,
    );
    // The list below adds `spacing.lg` of its own.
    expect(screen.getByTestId('clubs-search-filter')).toHaveStyle({
      paddingBottom: spacing.sectionGap - spacing.lg,
    });
  });
});

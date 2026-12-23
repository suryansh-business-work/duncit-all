import { act, screen, waitFor } from '@testing-library/react-native';

import { VenueStudioPodsDocument } from '@/graphql/studio-pods';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';
import { VenuePodFiguresCard } from '../VenuePodFiguresCard';
import { useVenueStudioPods } from '../useStudioPods';

let mockRefresh: (() => void) | null = null;
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/components/PullToRefresh', () => ({
  useRefreshRegistration: (load: () => void) => {
    mockRefresh = load;
  },
}));

const mockRequest = graphqlRequest as jest.Mock;
const answer = (over: Record<string, unknown> = {}) => ({
  venuePods: [],
  venuePodsSummary: {
    scope_count: 1,
    total: 4,
    upcoming: 0,
    ongoing: 1,
    completed: 3,
    cancelled: 0,
    events_conducted: 2,
    total_spots: 0,
    filled_spots: 0,
    total_attendees: 0,
    fill_rate: 0,
    next_pod_date_time: null,
    total_revenue: 0,
    currency_symbol: '₹',
    ...over,
  },
});

function Card() {
  return <VenuePodFiguresCard state={useVenueStudioPods('v1')} testID="card" />;
}
/** Answers the figures query only; whatever else a provider asks for stays pending. */
const answerWith = (over?: Record<string, unknown>) =>
  mockRequest.mockImplementation((doc: unknown) =>
    doc === VenueStudioPodsDocument ? Promise.resolve(answer(over)) : new Promise(() => undefined),
  );
const tile = (key: string) => screen.getByTestId(`card-figures-${key}`);

describe('VenuePodFiguresCard', () => {
  it('shows events conducted apart from past, and asks again on pull-to-refresh', async () => {
    answerWith();
    renderWithProviders(<Card />);
    await waitFor(() => expect(tile('conducted')).toHaveTextContent('Events conducted2'));
    expect(tile('past')).toHaveTextContent('Past3');
    expect(tile('live')).toHaveTextContent('Live now1');
    expect(tile('upcoming')).toHaveTextContent('Upcoming0');

    answerWith({ ongoing: 0, completed: 4, events_conducted: 3 });
    act(() => mockRefresh?.());
    await waitFor(() => expect(tile('conducted')).toHaveTextContent('Events conducted3'));
    expect(tile('live')).toHaveTextContent('Live now0');
  });
});

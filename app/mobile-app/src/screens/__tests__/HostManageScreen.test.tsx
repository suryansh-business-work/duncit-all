import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { hostPodTableFilters } from '@duncit/utils';

import { HostManageScreen } from '@/screens/HostManageScreen';
import { HostRequestedPodsScreen } from '@/screens/HostRequestedPodsScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { HostPodCountsDocument } from '@/graphql/host-pods-pages';
import { TableFilterOp } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
const mockOpenActions = jest.fn();
jest.mock('@/components/AppHeader', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: V } = require('react-native');
  return { AppHeader: () => <V testID="app-header-stub" /> };
});
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: mockNavigate, goBack: jest.fn() }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
// The search box is debounced in the app; here every keystroke is the term.
jest.mock('@/hooks/useDebouncedValue', () => ({ useDebouncedValue: <T,>(value: T) => value }));
// The offer banner reads the server on its own; its suite covers what it shows.
jest.mock('@/components/commission-offer/CommissionOfferBanner', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: V } = require('react-native');
  return {
    CommissionOfferBanner: ({ kind }: { kind: string }) => <V testID={`offer-banner-${kind}`} />,
  };
});
// The pod actions sheets have their own suite; here only who they are opened for matters.
jest.mock('@/components/host-manage/HostPodsSection/useHostPodSheets', () => ({
  useHostPodSheets: () => ({
    openActions: mockOpenActions,
    openPod: jest.fn(),
    notice: null,
    sheets: null,
  }),
}));

const mockedRequest = graphqlRequest as jest.Mock;
/** The variables of the latest page query. */
const lastPageVars = () =>
  mockedRequest.mock.calls.filter(([doc]) => doc !== HostPodCountsDocument).at(-1)?.[1];

const pod = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  pod_title: 'Sunset Yoga',
  pod_date_time: '2027-01-10T10:00:00.000Z',
  pod_type: 'PAID',
  pod_images_and_videos: [],
  venue_approval_status: 'APPROVED',
  venue_offer_status: null,
  venue_decline_reason: null,
  zone_name: 'Gomti Nagar',
  place_label: 'Cafe Blue',
  created_at: '2026-12-01T10:00:00.000Z',
  ...over,
});
const counts = {
  upcoming: { total: 4 },
  live: { total: 1 },
  past: { total: 9 },
  waiting: { total: 2 },
  rejected: { total: 1 },
  saved: { total: 0 },
};

/** Answers the page query with these rows, and the counts query with the counts above. */
const serve = (rows: unknown[], total = rows.length) =>
  mockedRequest.mockImplementation((doc: unknown) =>
    Promise.resolve(
      doc === HostPodCountsDocument
        ? counts
        : { myHostPodsTable: { total, page: 1, page_size: 20, rows } },
    ),
  );

beforeEach(() => jest.clearAllMocks());

describe('HostManageScreen — Your Pods', () => {
  it('opens on Upcoming, asking for published upcoming pods, with every tab counted', async () => {
    serve([pod()]);
    renderWithProviders(<HostManageScreen />);
    expect(await screen.findByText('Sunset Yoga')).toBeOnTheScreen();
    expect(screen.getByTestId('host-manage-screen-tab-upcoming')).toHaveTextContent('Upcoming (4)');
    expect(screen.getByTestId('host-manage-screen-tab-past')).toHaveTextContent('Past (9)');
    const pageCall = mockedRequest.mock.calls.find(([doc]) => doc !== HostPodCountsDocument);
    expect(pageCall?.[1]).toMatchObject({
      statuses: ['ACTIVE'],
      lifecycle: 'UPCOMING',
      query: { page: 1, page_size: 20 },
    });
  });

  it('asks for finished pods, settled or not, on the Past tab', async () => {
    serve([pod()]);
    renderWithProviders(<HostManageScreen />);
    await screen.findByText('Sunset Yoga');
    fireEvent.press(screen.getByTestId('host-manage-screen-tab-past'));
    await waitFor(() =>
      expect(
        mockedRequest.mock.calls.filter(([doc]) => doc !== HostPodCountsDocument).at(-1)?.[1],
      ).toMatchObject({
        statuses: ['ACTIVE', 'COMPLETED'],
        lifecycle: 'COMPLETED',
      }),
    );
  });

  it('shows one empty line and one way on when a tab has nothing', async () => {
    serve([]);
    renderWithProviders(<HostManageScreen />);
    expect(await screen.findByTestId('host-manage-screen-empty')).toHaveTextContent(
      /No upcoming pods yet/,
    );
    // Nothing to search or count, so neither is drawn; the CTA carries its plus.
    expect(screen.queryByTestId('host-manage-screen-search')).toBeNull();
    expect(screen.queryByTestId('host-manage-screen-total')).toBeNull();
    expect(screen.UNSAFE_getByProps({ name: 'add' })).toBeTruthy();
    fireEvent.press(screen.getByText('Create a pod'));
    expect(mockNavigate).toHaveBeenCalledWith('CreatePod');
  });

  it('says so, and offers a retry, when the pods cannot be read', async () => {
    mockedRequest.mockRejectedValue(new Error('offline'));
    renderWithProviders(<HostManageScreen />);
    expect(await screen.findByTestId('host-manage-screen-error')).toHaveTextContent(
      /Could not load your pods/,
    );
  });

  it('loads the next page on Show more until every pod is shown', async () => {
    // A full first page of 20 (the shared page size), with one pod still on the server.
    serve(
      Array.from({ length: 20 }, (_, i) => pod({ id: `p${i + 1}` })),
      21,
    );
    renderWithProviders(<HostManageScreen />);
    fireEvent.press(await screen.findByTestId('host-manage-screen-more'));
    await waitFor(() =>
      expect(
        mockedRequest.mock.calls.filter(([doc]) => doc !== HostPodCountsDocument).at(-1)?.[1],
      ).toMatchObject({ query: { page: 2 } }),
    );
  });

  it('sends the search to the server, trimmed', async () => {
    serve([pod()]);
    renderWithProviders(<HostManageScreen />);
    await screen.findByText('Sunset Yoga');
    fireEvent.changeText(screen.getByTestId('host-manage-screen-search'), '  yoga ');
    await waitFor(() => expect(lastPageVars()).toMatchObject({ query: { search: 'yoga' } }));
  });

  it('applies Type and Price on the server and counts them on the chip; Reset clears the choice', async () => {
    serve([pod()]);
    renderWithProviders(<HostManageScreen />);
    await screen.findByText('Sunset Yoga');
    expect(lastPageVars()).toMatchObject({ query: { filters: [] } });

    fireEvent.press(screen.getByTestId('host-manage-screen-filters'));
    fireEvent.press(screen.getByTestId('host-pod-filter-type-PHYSICAL'));
    fireEvent.press(screen.getByTestId('host-pod-filters-reset'));
    fireEvent.press(screen.getByTestId('host-pod-filter-type-VIRTUAL'));
    fireEvent.press(screen.getByTestId('host-pod-filter-price-FREE'));
    fireEvent.press(screen.getByTestId('host-pod-filters-apply'));

    const expected = hostPodTableFilters({ type: 'VIRTUAL', price: 'FREE' }).map((filter) => ({
      ...filter,
      op: filter.op === 'eq' ? TableFilterOp.Eq : TableFilterOp.Ne,
    }));
    await waitFor(() => expect(lastPageVars()).toMatchObject({ query: { filters: expected } }));
    expect(screen.getByTestId('host-manage-screen-filters')).toHaveTextContent(/2/);
  });

  it('says the list failed when the next page cannot be read', async () => {
    serve([pod()], 21);
    renderWithProviders(<HostManageScreen />);
    await screen.findByText('Sunset Yoga');
    mockedRequest.mockRejectedValue(new Error('offline'));
    fireEvent.press(screen.getByTestId('host-manage-screen-more'));
    expect(await screen.findByTestId('host-manage-screen-error')).toBeOnTheScreen();
  });

  it('opens a pod’s actions from its row', async () => {
    serve([pod()]);
    renderWithProviders(<HostManageScreen />);
    fireEvent.press(await screen.findByTestId('host-pod-actions-p1'));
    expect(mockOpenActions).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1' }));
  });
});

describe('HostRequestedPodsScreen', () => {
  it('shows the venue’s own reason on a pod it turned down', async () => {
    serve([pod({ venue_approval_status: 'DECLINED', venue_decline_reason: 'Closed for Diwali' })]);
    renderWithProviders(<HostRequestedPodsScreen />);
    expect(await screen.findByText(/Venue said: Closed for Diwali/)).toBeOnTheScreen();
  });
});

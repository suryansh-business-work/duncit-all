import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { EventRequestStatus, TableSortDir } from '@/generated/graphql/graphql';
import {
  HostEventRequestCountsDocument,
  HostEventRequestsDocument,
  UpdateEventRequestStatusDocument,
} from '@/graphql/host-event-requests';
import type { HostEventRequestRow } from '@/hooks/useHostEventRequests';
import { HostEventRequestsScreen } from '@/screens/HostEventRequestsScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/components/AppHeader', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: V } = require('react-native');
  return { AppHeader: () => <V testID="app-header-stub" /> };
});
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn() }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;

const request = (over: Partial<HostEventRequestRow>): HostEventRequestRow => ({
  id: 'r1',
  requester_name: 'Asha',
  note: 'A pottery evening for six',
  status: EventRequestStatus.Open,
  closed_at: null,
  created_at: '2031-02-01T10:00:00.000Z',
  response_note: '',
  ...over,
});
const counts = {
  open: 1,
  accepted: 0,
  countered: 0,
  rejected: 0,
  fulfilled: 1,
  dismissed: 0,
  total: 2,
};

type Handler = (variables: Record<string, unknown>) => unknown;
let handlers: Map<unknown, Handler>;
let rows: HostEventRequestRow[];
let total: number;
const calls = (document: unknown) => mockRequest.mock.calls.filter(([doc]) => doc === document);
const lastQuery = () => calls(HostEventRequestsDocument).at(-1)?.[1].query;

beforeEach(() => {
  jest.clearAllMocks();
  rows = [
    request({}),
    request({
      id: 'r2',
      requester_name: 'Ravi',
      note: '',
      status: EventRequestStatus.Fulfilled,
      closed_at: '2031-02-05T10:00:00.000Z',
      response_note: 'Booked for 12 March',
    }),
  ];
  total = 2;
  handlers = new Map<unknown, Handler>([
    [HostEventRequestsDocument, () => ({ myReceivedEventRequestsTable: { total, rows } })],
    [HostEventRequestCountsDocument, () => ({ myReceivedEventRequestCounts: counts })],
    [
      UpdateEventRequestStatusDocument,
      (variables) => ({ updateEventRequestStatus: { id: variables.id, status: variables.status } }),
    ],
  ]);
  mockRequest.mockImplementation(async (document: unknown, variables: Record<string, unknown>) =>
    handlers.get(document)?.(variables),
  );
});

const mount = async () => {
  renderWithProviders(<HostEventRequestsScreen />);
  await screen.findByTestId('host-event-request-r1');
};

describe('HostEventRequestsScreen — the inbox', () => {
  it("lists the host's requests newest first with every status's count", async () => {
    await mount();
    expect(screen.getByTestId('host-event-requests-screen-title')).toHaveTextContent(
      'Event Requests',
    );
    expect(lastQuery()).toEqual({
      page: 1,
      page_size: 20,
      sort_by: 'created_at',
      sort_dir: TableSortDir.Desc,
      search: undefined,
    });
    expect(calls(HostEventRequestCountsDocument)[0][2]).toEqual({ auth: true });
    expect(screen.getByTestId('host-event-requests-tile-open')).toHaveTextContent(/1/);
    expect(screen.getByTestId('host-event-requests-tile-total')).toHaveTextContent(/2/);
    expect(screen.getByTestId('host-event-request-r1-status')).toHaveTextContent('Open');
    expect(screen.getByText('A pottery evening for six')).toBeOnTheScreen();
    expect(screen.getByTestId('host-event-request-r2-status')).toHaveTextContent('Fulfilled');
    expect(screen.getByText('Booked for 12 March')).toBeOnTheScreen();
    expect(screen.getByText('Closed')).toBeOnTheScreen();
    expect(screen.queryByTestId('host-event-request-r2-fulfil')).toBeNull();
    expect(screen.queryByTestId('host-event-requests-load-more')).toBeNull();
    expect(screen.queryByTestId('host-event-requests-empty')).toBeNull();
  });

  it('names every status in the Partner words', async () => {
    rows = [
      EventRequestStatus.Accepted,
      EventRequestStatus.Countered,
      EventRequestStatus.Rejected,
      EventRequestStatus.Dismissed,
    ].map((status, index) => request({ id: `s${index}`, status }));
    renderWithProviders(<HostEventRequestsScreen />);
    await screen.findByTestId('host-event-request-s0');
    expect(screen.getByTestId('host-event-request-s0-status')).toHaveTextContent('Accepted');
    expect(screen.getByTestId('host-event-request-s1-status')).toHaveTextContent('Offer sent');
    expect(screen.getByTestId('host-event-request-s2-status')).toHaveTextContent('Rejected');
    expect(screen.getByTestId('host-event-request-s3-status')).toHaveTextContent('Dismissed');
  });

  it('says so when nobody has asked yet', async () => {
    rows = [];
    total = 0;
    renderWithProviders(<HostEventRequestsScreen />);
    expect(await screen.findByTestId('host-event-requests-empty')).toHaveTextContent(
      'No event requests yet.',
    );
  });

  it('asks for the next page and searches by name or note', async () => {
    total = 30;
    await mount();
    fireEvent.press(screen.getByTestId('host-event-requests-load-more'));
    await waitFor(() => expect(lastQuery()?.page_size).toBe(40));
    fireEvent.changeText(screen.getByTestId('host-event-requests-search'), '  pottery ');
    await waitFor(() => expect(lastQuery()?.search).toBe('pottery'));
  });

  it('words a failed read and reads again on Try again', async () => {
    handlers.set(HostEventRequestsDocument, () => {
      throw new Error('Inbox is down');
    });
    renderWithProviders(<HostEventRequestsScreen />);
    expect(await screen.findByTestId('host-event-requests-error')).toHaveTextContent(
      'Inbox is down',
    );
    expect(screen.queryByTestId('host-event-requests-empty')).toBeNull();
    handlers.set(HostEventRequestsDocument, () => ({
      myReceivedEventRequestsTable: { total, rows },
    }));
    await act(async () => {
      fireEvent.press(screen.getByTestId('host-event-requests-error-retry'));
    });
    expect(await screen.findByTestId('host-event-request-r1')).toBeOnTheScreen();
    expect(screen.queryByTestId('host-event-requests-error')).toBeNull();
  });

  it('says the totals failed without hiding the list', async () => {
    handlers.set(HostEventRequestCountsDocument, () => {
      throw new Error('Counts down');
    });
    await mount();
    expect(screen.getByTestId('host-event-requests-counts-failed')).toHaveTextContent(
      "We couldn't load the totals. Please try again.",
    );
    expect(screen.queryByTestId('host-event-requests-tile-open')).toBeNull();
  });
});

describe('HostEventRequestsScreen — closing a request', () => {
  it('marks an open request fulfilled, confirms, and re-reads the list and counts', async () => {
    await mount();
    const readsBefore = calls(HostEventRequestsDocument).length;
    await act(async () => {
      fireEvent.press(screen.getByTestId('host-event-request-r1-fulfil'));
    });
    expect(calls(UpdateEventRequestStatusDocument)[0].slice(1)).toEqual([
      { id: 'r1', status: EventRequestStatus.Fulfilled },
      { auth: true },
    ]);
    expect(screen.getByTestId('host-event-requests-feedback')).toHaveTextContent(
      'Request updated.',
    );
    expect(calls(HostEventRequestsDocument).length).toBe(readsBefore + 1);
    fireEvent.press(screen.getByTestId('host-event-requests-feedback'));
    expect(screen.queryByTestId('host-event-requests-feedback')).toBeNull();
  });

  it('dismisses a request, holding its buttons while the write is out', async () => {
    let finish: (value: unknown) => void = () => undefined;
    handlers.set(
      UpdateEventRequestStatusDocument,
      () => new Promise((resolve) => (finish = resolve)),
    );
    await mount();
    await act(async () => {
      fireEvent.press(screen.getByTestId('host-event-request-r1-dismiss'));
    });
    expect(calls(UpdateEventRequestStatusDocument)[0][1]).toEqual({
      id: 'r1',
      status: EventRequestStatus.Dismissed,
    });
    expect(screen.getByTestId('host-event-request-r1-fulfil')).toBeDisabled();
    expect(screen.getByTestId('host-event-request-r1-dismiss')).toBeDisabled();
    await act(async () => finish({ updateEventRequestStatus: { id: 'r1' } }));
    expect(screen.getByTestId('host-event-request-r1-dismiss')).toBeEnabled();
  });

  it('words a refused close', async () => {
    handlers.set(UpdateEventRequestStatusDocument, () => {
      throw new Error('Already closed');
    });
    await mount();
    await act(async () => {
      fireEvent.press(screen.getByTestId('host-event-request-r1-fulfil'));
    });
    expect(screen.getByTestId('host-event-requests-feedback')).toHaveTextContent(
      'Could not update the request. Please try again.',
    );
  });
});

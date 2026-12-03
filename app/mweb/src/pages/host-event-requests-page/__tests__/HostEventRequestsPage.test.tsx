import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logs } from '@duncit/logs';
import HostEventRequestsPage from '..';
import { HOST_EVENT_REQUESTS, HOST_EVENT_REQUEST_COUNTS, type HostEventRequestRow } from '../queries';

interface QueryState {
  data?: unknown;
  loading: boolean;
  error?: Error;
  refetch: ReturnType<typeof vi.fn>;
}

const listRefetch = vi.fn();
const countsRefetch = vi.fn();
const update = vi.fn();
let listState: QueryState;
let countsState: QueryState;
const listVariables: unknown[] = [];

vi.mock('@apollo/client/react', () => ({
  useQuery: (doc: unknown, options: { variables?: unknown }) => {
    if (doc === HOST_EVENT_REQUESTS) {
      listVariables.push(options.variables);
      return listState;
    }
    if (doc === HOST_EVENT_REQUEST_COUNTS) return countsState;
    throw new Error('unexpected query');
  },
  useMutation: () => [update],
}));

const OPEN: HostEventRequestRow = {
  id: 'r1',
  requester_name: 'Asha',
  note: 'A pottery evening please',
  status: 'OPEN',
  closed_at: null,
  created_at: '2026-11-20T10:00:00.000Z',
  response_note: null,
};
const CLOSED: HostEventRequestRow = {
  id: 'r2',
  requester_name: 'Ravi',
  note: null,
  status: 'COUNTERED',
  closed_at: '2026-11-22T10:00:00.000Z',
  created_at: '2026-11-21T10:00:00.000Z',
  response_note: 'How about Sunday?',
};
const COUNTS = { open: 1, accepted: 0, countered: 1, rejected: 0, fulfilled: 4, dismissed: 2, total: 1200 };

function table(rows: HostEventRequestRow[], total = rows.length) {
  return { myReceivedEventRequestsTable: { total, rows } };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <HostEventRequestsPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  listRefetch.mockResolvedValue({});
  countsRefetch.mockResolvedValue({});
  listState = { data: table([OPEN, CLOSED]), loading: false, refetch: listRefetch };
  countsState = { data: { myReceivedEventRequestCounts: COUNTS }, loading: false, refetch: countsRefetch };
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  listVariables.length = 0;
});

describe('HostEventRequestsPage', () => {
  it('shows every status count, formatted, and each request as a card', () => {
    renderPage();
    expect(screen.getByTestId('host-event-requests-tile-total')).toHaveTextContent('1,200');
    expect(screen.getByTestId('host-event-requests-tile-fulfilled')).toHaveTextContent('4');
    expect(screen.getByTestId('host-event-requests-tile-dismissed')).toHaveTextContent('2');
    const open = screen.getByTestId('host-event-request-r1');
    expect(within(open).getByText('Asha')).toBeInTheDocument();
    expect(within(open).getByText('A pottery evening please')).toBeInTheDocument();
    expect(screen.getByTestId('host-event-request-r1-status')).toHaveTextContent(/open/i);
    // A closed request shows its answer and close date, and no close buttons.
    const countered = screen.getByTestId('host-event-request-r2');
    expect(within(countered).getByText('How about Sunday?')).toBeInTheDocument();
    expect(screen.queryByTestId('host-event-request-r2-fulfil')).not.toBeInTheDocument();
    expect(screen.queryByTestId('host-event-request-r2-dismiss')).not.toBeInTheDocument();
    expect(screen.queryByTestId('host-event-requests-load-more')).not.toBeInTheDocument();
  });

  it('asks for the newest 20 first, with no search term', () => {
    renderPage();
    expect(listVariables[0]).toEqual({
      query: { page: 1, page_size: 20, sort_by: 'created_at', sort_dir: 'desc', search: undefined },
    });
  });

  it('sends the trimmed search term once typing settles', () => {
    vi.useFakeTimers();
    renderPage();
    fireEvent.change(screen.getByTestId('host-event-requests-search'), { target: { value: '  asha ' } });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(listVariables.at(-1)).toEqual({
      query: { page: 1, page_size: 20, sort_by: 'created_at', sort_dir: 'desc', search: 'asha' },
    });
  });

  it('loads the next page by asking for more rows when there are more', () => {
    listState = { ...listState, data: table([OPEN, CLOSED], 45) };
    renderPage();
    fireEvent.click(screen.getByTestId('host-event-requests-load-more'));
    expect(listVariables.at(-1)).toMatchObject({ query: { page_size: 40 } });
  });

  it.each([
    ['fulfil', 'FULFILLED'],
    ['dismiss', 'DISMISSED'],
  ])('closes an open request as %s, says so, and re-reads list and counts', async (button, status) => {
    update.mockResolvedValue({ data: { updateEventRequestStatus: { id: 'r1', status } } });
    renderPage();
    fireEvent.click(screen.getByTestId(`host-event-request-r1-${button}`));
    expect(update).toHaveBeenCalledWith({ variables: { id: 'r1', status } });
    const feedback = await screen.findByTestId('host-event-requests-feedback');
    expect(feedback).toHaveTextContent(/updated/i);
    expect(listRefetch).toHaveBeenCalledTimes(1);
    expect(countsRefetch).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByTestId('host-event-request-r1-fulfil')).not.toBeDisabled());
    // The feedback can be dismissed.
    fireEvent.click(within(feedback).getByRole('button'));
    expect(screen.queryByTestId('host-event-requests-feedback')).not.toBeInTheDocument();
  });

  it('keeps the buttons waiting while a close is in flight', async () => {
    let finish: (value: unknown) => void = () => undefined;
    update.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    renderPage();
    fireEvent.click(screen.getByTestId('host-event-request-r1-fulfil'));
    expect(screen.getByTestId('host-event-request-r1-fulfil')).toBeDisabled();
    expect(screen.getByTestId('host-event-request-r1-dismiss')).toBeDisabled();
    await act(async () => finish({}));
    expect(screen.getByTestId('host-event-request-r1-fulfil')).not.toBeDisabled();
  });

  it('reports a failed close, logs it, and does not re-read', async () => {
    const error = new Error('NOT_ALLOWED');
    update.mockRejectedValue(error);
    const logged = vi.spyOn(logs.mWeb, 'error').mockImplementation(() => undefined);
    renderPage();
    fireEvent.click(screen.getByTestId('host-event-request-r1-dismiss'));
    const feedback = await screen.findByTestId('host-event-requests-feedback');
    expect(feedback).toHaveTextContent('Could not update the request. Please try again.');
    expect(logged).toHaveBeenCalledWith('HostEventRequests', 'update', { error, request_id: 'r1', status: 'DISMISSED' });
    expect(listRefetch).not.toHaveBeenCalled();
  });

  it('shows the loader on the first read only', () => {
    listState = { loading: true, refetch: listRefetch };
    renderPage();
    expect(screen.getByTestId('loader')).toBeInTheDocument();
    expect(screen.queryByTestId('host-event-requests-empty')).not.toBeInTheDocument();
  });

  it('says when nobody has asked yet', () => {
    listState = { data: table([]), loading: false, refetch: listRefetch };
    renderPage();
    expect(screen.getByTestId('host-event-requests-empty')).toBeInTheDocument();
  });

  it('shows a failed read with Retry, which re-reads both', () => {
    listState = { loading: false, error: new Error('Server down'), refetch: listRefetch };
    renderPage();
    expect(screen.getByTestId('host-event-requests-error')).toHaveTextContent('Server down');
    expect(screen.queryByTestId('host-event-requests-empty')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('host-event-requests-error-retry'));
    expect(listRefetch).toHaveBeenCalledTimes(1);
    expect(countsRefetch).toHaveBeenCalledTimes(1);
  });

  it('says the totals failed instead of showing zeros', () => {
    countsState = { loading: false, error: new Error('boom'), refetch: countsRefetch };
    renderPage();
    expect(screen.getByTestId('host-event-requests-counts-failed')).toHaveTextContent("We couldn't load the totals. Please try again.");
    expect(screen.queryByTestId('host-event-requests-tile-total')).not.toBeInTheDocument();
  });

  it('shows zero tiles while the counts are still on their way', () => {
    countsState = { loading: true, refetch: countsRefetch };
    renderPage();
    expect(screen.getByTestId('host-event-requests-tile-open')).toHaveTextContent('0');
  });
});

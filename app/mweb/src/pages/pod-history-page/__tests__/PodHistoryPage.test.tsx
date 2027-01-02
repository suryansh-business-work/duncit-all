import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PodHistoryPage from '../PodHistoryPage';
import { DEFAULT_POD_HISTORY_FILTERS, type PodHistoryFilters } from '../podHistoryFilter';

/*
  Under test: the page's states (error, empty, list, no-match), the sections of
  the default order (next pod, upcoming, the past by month), the tabs over the
  list, that a pod joined twice is listed once, that typing searches and the
  toolbar's choices reorder / reset the list, and where each row leads. The
  queries are the server's, so useQuery answers per document; the toolbar has
  its own suite and is a stub that pushes a sort change or a reset.
*/
interface Answer {
  data?: unknown;
  loading?: boolean;
  error?: unknown;
}
const answers = vi.hoisted(() => {
  const memberships: Answer = {};
  const categories: Answer = {};
  const ticket: Answer = {};
  return { memberships, categories, ticket };
});
vi.mock('@apollo/client/react', async (importOriginal) => {
  const q = await import('../queries');
  return {
    ...(await importOriginal<typeof import('@apollo/client/react')>()),
    useQuery: (query: unknown) => {
      if (query === q.MY_POD_MEMBERSHIPS) return answers.memberships;
      if (query === q.POD_HISTORY_BOOKING_TICKET) return answers.ticket;
      return answers.categories;
    },
  };
});

vi.mock('../PodHistoryToolbar', () => ({
  default: (props: {
    filters: PodHistoryFilters;
    categories: unknown[];
    onChange: (next: PodHistoryFilters) => void;
    onReset: () => void;
  }) => (
    <div data-testid="toolbar-stub" data-categories={props.categories.length}>
      <button type="button" onClick={() => props.onChange({ ...props.filters, sort: 'DATE_ASC' })}>
        oldest-first
      </button>
      <button type="button" onClick={props.onReset}>
        reset
      </button>
    </div>
  ),
}));

const NOW = new Date('2026-05-10T12:00:00.000Z');

const pod = (id: string, title: string, date: string, over: Record<string, unknown> = {}) => ({
  id,
  pod_id: `POD-${id}`,
  club_slug: 'club',
  pod_title: title,
  pod_date_time: date,
  pod_amount: 100,
  pod_type: 'PAID',
  pod_images_and_videos: [],
  club: null,
  ...over,
});

const membership = (id: string, of: ReturnType<typeof pod> | null, over: Record<string, unknown> = {}) => ({
  id,
  pod_id: null,
  status: 'JOINED',
  seats: 1,
  joined_at: '2026-01-05T10:00:00.000Z',
  pod: of,
  ...over,
});

const run = pod('p1', 'Morning Run', '2026-05-11T12:00:00.000Z', { locality: 'Gomti Nagar' });
const clay = pod('p3', 'Clay Night', '2026-04-09T12:00:00.000Z', {
  locality: 'Hazratganj',
  pod_images_and_videos: [{ url: 'https://img/clay.jpg', type: 'IMAGE' }],
});

const HISTORY = [
  membership('m1', run),
  // The same pod joined again (rejoin after a backout): listed once, first entry wins.
  membership('m1b', run),
  membership('m2', pod('p2', 'Book Club', '2026-05-20T12:00:00.000Z'), { seats: 3 }),
  membership('m3', clay),
  membership('m4', pod('p4', 'Old Walk', '2026-03-02T12:00:00.000Z', { zone_name: 'North' }), {
    status: 'BACKED_OUT',
    refund_status: 'PROCESSED',
    participation: {
      joined_at: '2026-01-01T10:00:00.000Z',
      backouts: [{ status: 'SPOT_FILLED', refund_status: 'PROCESSED', events: [] }],
    },
  }),
  // No pod object: keyed by pod_id, titled with the generic "Pod".
  membership('m5', null, { pod_id: 'orphan-pod' }),
];

const renderPage = () =>
  render(
    <MemoryRouter>
      <PodHistoryPage />
    </MemoryRouter>,
  );

const rowIds = () =>
  within(screen.getByTestId('pod-history-list'))
    .getAllByTestId(/^pod-history-card-/)
    .map((row) => row.getAttribute('data-testid')?.replace('pod-history-card-', ''));

const search = () => screen.getByRole('textbox', { name: 'Search joined pods' });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  answers.categories = { data: { categories: [{ id: 'sup-1', name: 'Sports', level: 'SUPER', parent_id: null }] } };
  answers.memberships = { loading: false, data: { myPodMemberships: HISTORY } };
  answers.ticket = {
    data: { myEventTicketForPod: { id: 'tk', seats: 1, venue_name: 'Green Hall', venue_address: '12 Park Road' } },
  };
});

afterEach(() => {
  vi.useRealTimers();
});

describe('PodHistoryPage states', () => {
  it('keeps the back bar over every state, with the filter and sort only once there is history', () => {
    answers.memberships = { loading: false, data: { myPodMemberships: [] } };
    const empty = renderPage();
    expect(screen.getByTestId('pod-history-header-title')).toHaveTextContent('Pod History');
    expect(screen.getByRole('button', { name: 'Go back' })).toBeInTheDocument();
    expect(screen.queryByTestId('toolbar-stub')).not.toBeInTheDocument();
    empty.unmount();

    answers.memberships = { loading: false, data: { myPodMemberships: HISTORY } };
    renderPage();
    expect(screen.getByTestId('toolbar-stub')).toBeInTheDocument();
  });

  it('shows the API error when the history cannot load', () => {
    answers.memberships = { loading: false, error: { message: 'History unavailable' } };
    renderPage();
    expect(screen.getByTestId('pod-history-error')).toHaveTextContent('History unavailable');
  });

  it('shows the empty state when the member has joined nothing', () => {
    answers.memberships = { loading: false, data: { myPodMemberships: [] } };
    renderPage();
    expect(screen.getByTestId('pod-history-empty')).toHaveTextContent('Pods you have joined will appear here.');
  });

  it('keeps the list on screen during a background refetch', () => {
    answers.memberships = { ...answers.memberships, loading: true };
    renderPage();
    expect(screen.queryByTestId('pod-history-loading')).not.toBeInTheDocument();
    expect(screen.getByTestId('pod-history-list')).toBeInTheDocument();
  });

  it('still lists the pods when the category tree has not loaded', () => {
    answers.categories = {};
    renderPage();
    expect(screen.getByTestId('toolbar-stub')).toHaveAttribute('data-categories', '0');
    expect(rowIds()).toHaveLength(5);
  });
});

describe('PodHistoryPage sections', () => {
  it('leads with the next pod, then the later ones, then the past month by month', () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: /pod history/i })).toBeInTheDocument();
    expect(screen.getByTestId('toolbar-stub')).toHaveAttribute('data-categories', '1');
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Next up',
      'Upcoming',
      'April 2026',
      'March 2026',
    ]);
    expect(rowIds()).toEqual(['m1', 'm2', 'm5', 'm3', 'm4']);
    expect(screen.queryByTestId('pod-history-card-m1b')).not.toBeInTheDocument();
  });

  it('draws the next pod with its day, venue, ticket and directions', () => {
    renderPage();
    const next = screen.getByTestId('pod-history-next');
    expect(next).toHaveTextContent('Tomorrow');
    expect(next).toHaveTextContent('Morning Run');
    expect(next).toHaveTextContent('Green Hall');
    expect(screen.getByTestId('pod-history-view-ticket')).toHaveAttribute('href', '/pod-history/m1');
    expect(screen.getByTestId('pod-history-directions')).toHaveAttribute(
      'href',
      'https://www.google.com/maps/dir/?api=1&destination=Green%20Hall%2C%2012%20Park%20Road',
    );
  });

  it.each([
    ['2026-05-10T14:00:00.000Z', 'Today'],
    ['2026-05-15T12:00:00.000Z', 'In 5 days'],
  ])('counts down a pod at %s as "%s"', (date, words) => {
    answers.memberships = {
      data: { myPodMemberships: [membership('m9', pod('p9', 'Quiz', date, { locality: 'Aliganj' }))] },
    };
    // No ticket yet: the place is the pod's locality and there is nowhere to route to.
    answers.ticket = {};
    renderPage();
    const next = screen.getByTestId('pod-history-next');
    expect(next).toHaveTextContent(words);
    expect(next).toHaveTextContent('Aliganj');
    expect(screen.queryByTestId('pod-history-directions')).not.toBeInTheDocument();
  });

  it('writes each row’s day, place or seats, and state', () => {
    renderPage();
    expect(screen.getByTestId('pod-history-card-m2')).toHaveTextContent(/Book Club20 May · .+ · 3 seatsJoined/);
    expect(screen.getByTestId('pod-history-card-m2')).toHaveAttribute('href', '/pod-history/m2');
    const past = screen.getByTestId('pod-history-card-m3');
    expect(past).toHaveTextContent('Clay Night09 Apr · HazratganjJoined');
    expect(past.querySelector('img[src*="clay.jpg"]')).not.toBeNull();
    expect(screen.getByTestId('pod-history-card-m4')).toHaveTextContent(/02 Mar · North.+ · Refund initiated/);
    expect(screen.getByTestId('pod-history-card-m5')).toHaveTextContent(/^PodJoined$/);
  });

  it('links to the member’s own venue feedback, outside the pod list', () => {
    renderPage();
    const link = screen.getByRole('link', { name: 'Your venue feedback' });
    expect(link).toHaveAttribute('href', '/venue-feedback');
    expect(within(screen.getByTestId('pod-history-list')).queryByRole('link', { name: 'Your venue feedback' })).toBeNull();
  });
});

describe('PodHistoryPage tabs, search and sort', () => {
  it('counts each tab and shows only its bookings', () => {
    renderPage();
    expect(screen.getByRole('group', { name: 'Which bookings to show' })).toBeInTheDocument();
    expect(screen.getByTestId('pod-history-tab-all')).toHaveTextContent('All 5');
    expect(screen.getByTestId('pod-history-tab-upcoming')).toHaveTextContent('Upcoming 3');
    expect(screen.getByTestId('pod-history-tab-visited')).toHaveTextContent('Visited 1');
    expect(screen.getByTestId('pod-history-tab-backed_out')).toHaveTextContent('Backed out 1');

    fireEvent.click(screen.getByTestId('pod-history-tab-visited'));
    expect(screen.getByTestId('pod-history-tab-visited')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('pod-history-tab-all')).toHaveAttribute('aria-pressed', 'false');
    expect(rowIds()).toEqual(['m3']);
    expect(screen.queryByTestId('pod-history-next')).not.toBeInTheDocument();
  });

  it('filters by the typed search and says so when nothing matches', () => {
    renderPage();
    expect(search()).toHaveAttribute('placeholder', 'Search joined pods…');

    fireEvent.change(search(), { target: { value: 'book' } });
    expect(rowIds()).toEqual(['m2']);
    expect(screen.getByTestId('pod-history-tab-all')).toHaveTextContent('All 1');

    fireEvent.change(search(), { target: { value: 'nothing like this' } });
    expect(screen.queryByTestId('pod-history-list')).not.toBeInTheDocument();
    expect(screen.getByTestId('pod-history-no-match')).toHaveTextContent('No Pods Found');
  });

  it('shows another sort as one list with no sections, and resets', () => {
    renderPage();
    fireEvent.change(search(), { target: { value: 'book' } });

    fireEvent.click(screen.getByText('oldest-first'));
    expect(rowIds()).toEqual(['m2']);
    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
    expect(screen.queryByTestId('pod-history-next')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('reset'));
    expect(search()).toHaveValue(DEFAULT_POD_HISTORY_FILTERS.search);
    expect(screen.getByTestId('pod-history-next')).toBeInTheDocument();
  });
});

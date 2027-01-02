import type { ComponentProps, ReactNode } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { GraphQLError } from 'graphql';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HOST_POD_PAGE_SIZE, hostPodTableFilters } from '@duncit/utils';
import { MWEB_HOST_POD_COUNTS, MWEB_HOST_PODS_PAGE, type HostPodsPageRow } from '../queries';
import type { HostPodRowActions } from '../../host-manage-page/hostPodRowActions';
import HostYourPodsPage from '../HostYourPodsPage';
import HostRequestedPodsPage from '../HostRequestedPodsPage';
import HostDraftPodsPage from '../HostDraftPodsPage';

// The search box is debounced in the app; here every keystroke is the term.
vi.mock('@duncit/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/ui')>()),
  useDebouncedValue: <T,>(value: T) => value,
}));
const menuHandlers = vi.fn((pod: { id: string }) => ({ podId: pod.id }));
vi.mock('@duncit/host-pod-actions', () => ({
  useHostPodActions: () => ({ menuHandlers, dialogs: <div data-testid="pod-dialogs" /> }),
}));
const openChange = vi.fn();
vi.mock('@duncit/pod-change-requests', () => ({
  useRequestPodChange: () => ({ open: openChange, dialog: <div data-testid="change-dialog" /> }),
}));
vi.mock('../../host-manage-page/HostPodActionsBridge', () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('../../host-manage-page/PodClubAdminDialog', () => ({
  default: ({ pod }: { pod: { pod_title: string } | null }) => (pod ? <div data-testid="club-admin-dialog">{pod.pod_title}</div> : null),
}));
vi.mock('../../../components/commission-offer/CommissionOfferBanner', () => ({ default: () => <div data-testid="commission-banner" /> }));
vi.mock('../../HostDraftsCard', () => ({ default: () => <div data-testid="autosaved-drafts" /> }));
vi.mock('../../../utils/dateFormat', () => ({ useDraftRetentionDays: () => 7 }));

/** A row stand-in that shows which row kind rendered and exposes every action. */
function rowStub(kind: string) {
  return function Row({ pod, ...actions }: { pod: HostPodsPageRow } & HostPodRowActions) {
    return (
      <div data-testid={`${kind}-${pod.id}`}>
        <span>{pod.pod_title}</span>
        <button type="button" onClick={actions.onSeeAttendance}>attendance</button>
        <button type="button" onClick={actions.onChallenges}>challenges</button>
        <button type="button" onClick={actions.onSlotRequest}>slot</button>
        <button type="button" onClick={actions.onRequestChange}>{actions.requestChangeLabel}</button>
        <button type="button" onClick={actions.onClubAdmin}>club admin</button>
        {actions.onChatWithVenue ? (
          <button type="button" onClick={actions.onChatWithVenue}>
            {actions.chatWithVenueLabel}
          </button>
        ) : null}
        <span data-testid={`menu-${pod.id}`}>{JSON.stringify(actions.actions)}</span>
      </div>
    );
  };
}
vi.mock('../../host-manage-page/HostPodRow', () => ({ default: rowStub('pod-row') }));
vi.mock('../../host-manage-page/venue-requests', () => ({ VenueRequestRow: rowStub('request-row') }));

const pod = (id: string, extra: Partial<HostPodsPageRow> = {}) => ({
  __typename: 'Pod',
  id,
  pod_title: `Pod ${id}`,
  pod_id: `P-${id}`,
  club_id: 'c1',
  club_slug: 'club',
  pod_date_time: '2026-12-10T10:00:00.000Z',
  pod_end_date_time: '2026-12-10T12:00:00.000Z',
  pod_description: 'About',
  pod_images_and_videos: [],
  pod_amount: 100,
  pod_type: 'PAID',
  pod_mode: 'PHYSICAL',
  no_of_spots: 10,
  smart_incentive_enabled: false,
  smart_incentive_pct: 0,
  seats_taken: 3,
  location_id: 'l1',
  venue_id: null,
  zone_name: 'Zone',
  place_label: 'Cafe',
  venue_approval_status: null,
  venue_offer_status: null,
  venue_decline_reason: null,
  // Asked for by the page query; a row without it never reaches the cache that Show more appends to.
  host_venue: null,
  is_active: true,
  completed_at: null,
  created_at: '2026-12-01T10:00:00.000Z',
  ...extra,
});

type Query = Record<string, unknown>;
const pageMock = (
  statuses: string[],
  lifecycle: string | null,
  rows: ReturnType<typeof pod>[],
  total: number,
  query: Query = {},
) => ({
  request: {
    query: MWEB_HOST_PODS_PAGE,
    variables: { statuses, lifecycle, query: { page: 1, page_size: HOST_POD_PAGE_SIZE, ...query } },
  },
  result: { data: { myHostPodsTable: { __typename: 'PodTablePage', total, page: query.page ?? 1, page_size: HOST_POD_PAGE_SIZE, rows } } },
});
const total = (n: number) => ({ __typename: 'PodTablePage', total: n });
const countsMock = {
  request: { query: MWEB_HOST_POD_COUNTS },
  result: { data: { upcoming: total(2), live: total(0), past: total(5), waiting: total(1), rejected: total(4), saved: total(0) } },
  maxUsageCount: Number.POSITIVE_INFINITY,
};
const upcoming = (rows: ReturnType<typeof pod>[], n = rows.length, query?: Query) => pageMock(['ACTIVE'], 'UPCOMING', rows, n, query);

function Where() {
  const location = useLocation();
  return <span data-testid="where">{location.pathname + location.search}</span>;
}

function renderAt(element: ReactNode, mocks: ComponentProps<typeof MockedProvider>['mocks'], path = '/host/pods') {
  return render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/host/*" element={element} />
          <Route path="*" element={<Where />} />
        </Routes>
        <Where />
      </MemoryRouter>
    </MockedProvider>,
  );
}

beforeEach(() => {
  openChange.mockClear();
  menuHandlers.mockClear();
});

describe('Your Pods', () => {
  it('lists upcoming pods with every tab’s server count, the total and Create a Pod', async () => {
    renderAt(<HostYourPodsPage />, [upcoming([pod('a'), pod('b')]), countsMock]);

    expect(await screen.findByTestId('pod-row-a')).toBeInTheDocument();
    expect(screen.getByTestId('pod-row-b')).toBeInTheDocument();
    expect(screen.getByTestId('host-your-pods-total')).toHaveTextContent('2');
    expect(screen.getByTestId('commission-banner')).toBeInTheDocument();
    expect(screen.getByTestId('host-your-pods-create')).toHaveAttribute('href', '/create-pod');
    await waitFor(() => expect(screen.getByTestId('host-your-pods-tab-upcoming')).toHaveTextContent('(2)'));
    expect(screen.getByTestId('host-your-pods-tab-past')).toHaveTextContent('(5)');
    expect(screen.getByTestId('host-your-pods-tab-live')).toHaveTextContent('(0)');
  });

  it('opens the Past tab from the link and asks for active + completed pods', async () => {
    renderAt(<HostYourPodsPage />, [pageMock(['ACTIVE', 'COMPLETED'], 'COMPLETED', [pod('old')], 1), countsMock], '/host/pods?selectedtab=past');
    expect(await screen.findByTestId('pod-row-old')).toBeInTheDocument();
  });

  it('switches tabs and reads that tab’s rows', async () => {
    renderAt(<HostYourPodsPage />, [upcoming([pod('a')]), pageMock(['ACTIVE'], 'ONGOING', [pod('live')], 1), countsMock]);
    await screen.findByTestId('pod-row-a');

    fireEvent.click(screen.getByTestId('host-your-pods-tab-live'));

    expect(await screen.findByTestId('pod-row-live')).toBeInTheDocument();
    expect(screen.getAllByTestId('where').at(-1)).toHaveTextContent('selectedtab=');
  });

  it('shows the tab’s empty line and one way to create a pod', async () => {
    renderAt(<HostYourPodsPage />, [upcoming([]), countsMock]);

    const empty = await screen.findByTestId('host-your-pods-empty');
    // The empty card is the one way to create: the button above the tabs steps aside.
    expect(screen.queryByTestId('host-your-pods-create')).not.toBeInTheDocument();
    // Nothing to search or count, so neither is drawn; the CTA carries its plus.
    expect(screen.queryByTestId('studio-search')).not.toBeInTheDocument();
    expect(screen.queryByTestId('host-your-pods-total')).not.toBeInTheDocument();
    expect(within(empty).getByTestId('AddIcon')).toBeInTheDocument();
    fireEvent.click(within(empty).getByRole('button'));
    expect(screen.getAllByTestId('where').at(-1)).toHaveTextContent('/create-pod');
  });

  it('says the list failed, and Retry reads it again', async () => {
    renderAt(<HostYourPodsPage />, [
      { ...upcoming([]), result: undefined, error: new Error('network down') },
      upcoming([pod('back')]),
      countsMock,
    ]);

    const alert = await screen.findByTestId('host-your-pods-error');
    fireEvent.click(within(alert).getByRole('button'));

    expect(await screen.findByTestId('pod-row-back')).toBeInTheDocument();
  });

  it('labels the tabs without numbers when the counts cannot be read', async () => {
    renderAt(<HostYourPodsPage />, [upcoming([pod('a')]), { request: { query: MWEB_HOST_POD_COUNTS }, result: { errors: [new GraphQLError('nope')] } }]);
    await screen.findByTestId('pod-row-a');
    expect(screen.getByTestId('host-your-pods-tab-upcoming')).not.toHaveTextContent('(');
  });

  it('shows the next page under the first with Show more, until all are shown', async () => {
    const first = Array.from({ length: HOST_POD_PAGE_SIZE }, (_, i) => pod(`p${i}`));
    renderAt(<HostYourPodsPage />, [
      upcoming(first, HOST_POD_PAGE_SIZE + 1),
      upcoming([pod('last')], HOST_POD_PAGE_SIZE + 1, { page: 2 }),
      countsMock,
    ]);
    await screen.findByTestId('pod-row-p0');

    fireEvent.click(screen.getByTestId('host-your-pods-more'));

    // A whole page of rows redraws first: under coverage that outlasts the default second.
    expect(await screen.findByTestId('pod-row-last', {}, { timeout: 10_000 })).toBeInTheDocument();
    expect(screen.getByTestId('pod-row-p0')).toBeInTheDocument();
    expect(screen.queryByTestId('host-your-pods-more')).not.toBeInTheDocument();
    // Two renders of a full page of rows: the wait above must fit inside the test's own limit.
  }, 20_000);

  it('sends the search to the server', async () => {
    renderAt(<HostYourPodsPage />, [upcoming([pod('a')]), upcoming([pod('yoga')], 1, { search: 'yoga' }), countsMock]);
    await screen.findByTestId('pod-row-a');

    expect(screen.getByTestId('studio-search')).toHaveAttribute('placeholder', 'Search pods by title or ID');
    fireEvent.change(screen.getByTestId('studio-search'), { target: { value: '  yoga ' } });

    expect(await screen.findByTestId('pod-row-yoga')).toBeInTheDocument();
  });

  it('applies Type and Price filters on the server and counts them on the chip; Reset clears the choice', async () => {
    const filters = hostPodTableFilters({ type: 'VIRTUAL', price: 'FREE' });
    renderAt(<HostYourPodsPage />, [upcoming([pod('a')]), upcoming([pod('free')], 1, { filters }), countsMock]);
    await screen.findByTestId('pod-row-a');

    fireEvent.click(screen.getByTestId('host-your-pods-filters'));
    fireEvent.click(await screen.findByTestId('host-pod-filter-type-PHYSICAL'));
    fireEvent.click(screen.getByTestId('host-pod-filters-reset'));
    expect(screen.getByTestId('host-pod-filter-type-ALL')).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByTestId('host-pod-filter-type-VIRTUAL'));
    fireEvent.click(screen.getByTestId('host-pod-filter-price-FREE'));
    expect(screen.getByTestId('host-pod-filter-price-FREE')).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByTestId('host-pod-filters-apply'));

    expect(await screen.findByTestId('pod-row-free')).toBeInTheDocument();
    expect(screen.getByTestId('host-your-pods-filters')).toHaveTextContent('2');
  });

  it('gives every row its menu and actions: attendance, challenges, slot, change request, club admin', async () => {
    renderAt(<HostYourPodsPage />, [upcoming([pod('a')]), countsMock]);
    const row = await screen.findByTestId('pod-row-a');

    expect(within(row).getByTestId('menu-a')).toHaveTextContent('"podId":"a"');
    expect(within(row).queryByRole('button', { name: 'Chat with venue' })).not.toBeInTheDocument();
    expect(screen.getByTestId('pod-dialogs')).toBeInTheDocument();
    expect(screen.getByTestId('change-dialog')).toBeInTheDocument();

    fireEvent.click(within(row).getAllByRole('button')[3]);
    expect(openChange).toHaveBeenCalledWith({ podDocId: 'a', role: 'HOST', attendeeCount: 3 });

    fireEvent.click(within(row).getByRole('button', { name: 'club admin' }));
    expect(screen.getByTestId('club-admin-dialog')).toHaveTextContent('Pod a');

    fireEvent.click(within(row).getByRole('button', { name: 'attendance' }));
    expect(screen.getAllByTestId('where').at(-1)).toHaveTextContent('/host/pod/a/attendance');
  });

  it.each([
    ['challenges', '/host/pod/a/challenges'],
    ['slot', '/host/pod-pending/a'],
  ])('%s opens its page', async (name, path) => {
    renderAt(<HostYourPodsPage />, [upcoming([pod('a')]), countsMock]);
    const row = await screen.findByTestId('pod-row-a');
    fireEvent.click(within(row).getByRole('button', { name }));
    expect(screen.getAllByTestId('where').at(-1)).toHaveTextContent(path);
  });

  it('counts a pod with no seats read as nobody booked when a change is asked for', async () => {
    renderAt(<HostYourPodsPage />, [upcoming([pod('a', { seats_taken: null })]), countsMock]);
    const row = await screen.findByTestId('pod-row-a');
    fireEvent.click(within(row).getAllByRole('button')[3]);
    expect(openChange).toHaveBeenCalledWith({ podDocId: 'a', role: 'HOST', attendeeCount: 0 });
  });
});

describe('Requested Pods', () => {
  it('lists pods waiting for a venue as request rows, with Chat with venue on a venue pod', async () => {
    renderAt(<HostRequestedPodsPage />, [pageMock(['AWAITING_VENUE'], null, [pod('w', { venue_id: 'v1' })], 1), countsMock], '/host/requested-pods');

    const row = await screen.findByTestId('request-row-w');
    expect(screen.getByTestId('host-requested-pods-tab-rejected')).toHaveTextContent('(4)');
    fireEvent.click(within(row).getByRole('button', { name: 'Chat with venue' }));
    expect(screen.getAllByTestId('where').at(-1)).toHaveTextContent('/venue-chat/w');
  });
});

describe('Create a Pod on Requested Pods', () => {
  it('sits under the list, after the rows', async () => {
    renderAt(<HostRequestedPodsPage />, [pageMock(['AWAITING_VENUE'], null, [pod('w')], 1), countsMock], '/host/requested-pods');

    const row = await screen.findByTestId('request-row-w');
    const create = screen.getByTestId('host-requested-pods-create');
    expect(create).toHaveAttribute('href', '/create-pod');
    expect(row.compareDocumentPosition(create) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('is not offered twice when the list is empty', async () => {
    renderAt(<HostRequestedPodsPage />, [pageMock(['AWAITING_VENUE'], null, [], 0), countsMock], '/host/requested-pods');

    await screen.findByTestId('host-requested-pods-empty');
    expect(screen.queryByTestId('host-requested-pods-create')).not.toBeInTheDocument();
  });
});

describe('Draft Pods', () => {
  it('shows the draft rule, the autosaved drafts and the saved drafts, with no tab strip for one tab', async () => {
    renderAt(<HostDraftPodsPage />, [pageMock(['DRAFT'], null, [pod('d', { is_active: false })], 1), countsMock], '/host/draft-pods');

    expect(await screen.findByTestId('pod-row-d')).toBeInTheDocument();
    expect(screen.getByTestId('draft-rule-hint')).toBeInTheDocument();
    expect(screen.getByTestId('autosaved-drafts')).toBeInTheDocument();
    expect(screen.queryByTestId('host-draft-pods-tab-saved')).not.toBeInTheDocument();
  });
});

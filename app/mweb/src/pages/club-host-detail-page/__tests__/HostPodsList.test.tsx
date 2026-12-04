import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { CLUB_ADMIN_HOST_PODS_TABLE } from '@duncit/club-hosts';
import HostPodsList from '../HostPodsList';

const h = vi.hoisted(() => ({ paged: vi.fn() }));
vi.mock('../../../components/club-admin/usePagedRows', () => ({ usePagedRows: h.paged }));
// Each row's admin-configured date formatter reads the app settings over Apollo; not under test here.
vi.mock('../../../utils/dateFormat', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../utils/dateFormat')>()),
  useDateFormat: () => ({ formatDateTime: (d: string | null) => `at:${d}` }),
}));

const pod = (id: string) => ({
  id,
  pod_title: `Pod ${id}`,
  pod_date_time: '2026-12-10T10:00:00.000Z',
  pod_attendees: ['a'],
  no_of_spots: 10,
  is_active: true,
});
const paged = (over: object = {}) => ({
  rows: [pod('p1')],
  loading: false,
  error: null,
  hasMore: false,
  loadMore: vi.fn(),
  reload: vi.fn(),
  ...over,
});

const renderList = () =>
  render(
    <MemoryRouter>
      <HostPodsList clubId="c1" hostId="h1" tab="upcoming" lifecycle="UPCOMING" emptyText="No upcoming pods in this club." />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  h.paged.mockReturnValue(paged());
});

/** One tab of a host's pods on the phone: the club's pods table pinned to the host and the tab's bucket. */
describe('HostPodsList', () => {
  it('asks for this host’s pods in the tab’s lifecycle bucket, a page at a time', () => {
    renderList();
    const options = h.paged.mock.calls[0][0];
    expect(options.document).toBe(CLUB_ADMIN_HOST_PODS_TABLE);
    expect(options.field).toBe('clubAdminPodsTable');
    expect(options.variables(3)).toEqual({
      club_id: 'c1',
      lifecycle: 'UPCOMING',
      query: { page: 3, page_size: 20, filters: [{ field: 'host_user_id', op: 'eq', value: 'h1' }] },
    });
  });

  it('lists each pod as a link to its club-admin page', () => {
    renderList();
    expect(screen.getByTestId('host-pod-row-p1')).toHaveAttribute('href', '/clubs/c1/pods/p1');
  });

  it('shows the tab’s empty text when the host has no pods there', () => {
    h.paged.mockReturnValue(paged({ rows: [] }));
    renderList();
    expect(screen.getByTestId('paged-list-body-empty')).toHaveTextContent('No upcoming pods in this club.');
  });
});

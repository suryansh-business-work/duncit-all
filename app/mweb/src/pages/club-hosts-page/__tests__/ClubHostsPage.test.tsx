import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import ClubHostsPage from '../index';
import { fallbackT } from '../../../i18n/fallback';

const h = vi.hoisted(() => ({ useQuery: vi.fn(), paged: vi.fn(), debounced: vi.fn((v: string) => v) }));

vi.mock('@apollo/client/react', async (orig) => ({ ...(await orig<object>()), useQuery: h.useQuery }));
vi.mock('../../../components/club-admin/usePagedRows', () => ({ usePagedRows: h.paged }));
vi.mock('@duncit/ui', async (orig) => ({ ...(await orig<object>()), useDebouncedValue: h.debounced }));

const host = (id: string, over: Record<string, unknown> = {}) => ({
  user_id: id,
  name: `Host ${id}`,
  photo_url: null,
  phone: null,
  whatsapp: null,
  email: null,
  last_pod_at: null,
  completed_this_month: 1,
  upcoming_count: 0,
  monthly_target: 8,
  score: 13,
  is_inactive: false,
  engagement_status_key: 'ACTIVE',
  engagement_status_label: 'Active',
  ...over,
});
const summary = (over: Record<string, unknown> = {}) => ({
  clubAdminClubHostsSummary: {
    club_id: 'c1',
    club_name: 'Run Club',
    host_count: 2,
    inactive_count: 1,
    inactivity_days: 14,
    monthly_pod_target: 8,
    ...over,
  },
});
const paged = (over: object = {}) => ({
  rows: [host('h1'), host('h2', { is_inactive: true })],
  loading: false,
  error: null,
  hasMore: false,
  loadMore: vi.fn(),
  reload: vi.fn(),
  ...over,
});

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/clubs/c1/hosts']}>
      <Routes>
        <Route path="/clubs/:clubId/hosts" element={<ClubHostsPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  h.useQuery.mockReturnValue({ data: summary(), error: undefined });
  h.paged.mockReturnValue(paged());
});

/** Club Studio › a club › Hosts: the Partners console's hosts page as a phone list. */
describe('ClubHostsPage', () => {
  it('heads the page with the club, warns about the quiet host and lists every host', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Run Club' })).toBeInTheDocument();
    expect(screen.getByTestId('club-hosts-inactive-alert')).toHaveTextContent('1 host has not run a pod in the last 14 days');
    expect(screen.getByTestId('club-host-row-h1')).toBeInTheDocument();
    expect(screen.getByTestId('club-host-row-h2')).toBeInTheDocument();
    expect(screen.getByTestId('club-hosts-back')).toHaveAttribute('href', '/clubs/manage');
    expect(h.useQuery.mock.calls[0][1]).toMatchObject({ variables: { club_id: 'c1' } });
  });

  it('asks for this club’s hosts a page at a time, with the debounced search', () => {
    renderPage();
    const first = h.paged.mock.calls[0][0];
    expect(first.field).toBe('clubAdminClubHostsTable');
    expect(first.variables(2)).toEqual({ club_id: 'c1', query: { page: 2, page_size: 20, search: undefined } });
    fireEvent.change(screen.getByRole('textbox', { name: fallbackT('clubAdmin.hosts.search') }), { target: { value: '  meera ' } });
    const next = h.paged.mock.calls.at(-1)?.[0].variables as (page: number) => unknown;
    expect(next(1)).toEqual({ club_id: 'c1', query: { page: 1, page_size: 20, search: 'meera' } });
  });

  it('opens a host’s page from the row', () => {
    renderPage();
    fireEvent.click(screen.getByTestId('club-host-row-h1-open'));
    expect(screen.getByTestId('where')).toHaveTextContent('/clubs/c1/hosts/h1');
  });

  it('says so when the club has no hosts, without a warning', () => {
    h.useQuery.mockReturnValue({ data: summary({ host_count: 0, inactive_count: 0 }), error: undefined });
    h.paged.mockReturnValue(paged({ rows: [] }));
    renderPage();
    expect(screen.getByTestId('paged-list-body-empty')).toHaveTextContent(fallbackT('clubAdmin.hosts.noHosts'));
    expect(screen.queryByTestId('club-hosts-inactive-alert')).toBeNull();
  });

  it('shows the server’s refusal for a club the caller does not administer', () => {
    h.useQuery.mockReturnValue({ data: undefined, error: { message: 'You do not administer this club' } });
    h.paged.mockReturnValue(paged({ rows: [], error: 'You do not administer this club' }));
    renderPage();
    expect(screen.getByTestId('club-hosts-error')).toHaveTextContent('You do not administer this club');
    expect(screen.queryByTestId('club-hosts-inactive-alert')).toBeNull();
  });
});

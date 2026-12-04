import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import type { TableFetch } from '@duncit/table';
import PartnerHostPods from './PartnerHostPods';
import { renderWithProviders } from '../../__tests__/render';
import { scriptedLink, type SentOperation } from '../../__tests__/groupC-link';

// PodsTable has its own suite; here it only shows what the adapter hands it.
vi.mock('../../components/PodsTable', () => ({
  default: (props: { tableId: string; emptyText: string; venueName: (id?: string | null) => string; fetchRows: TableFetch<unknown> }) => (
    <div data-testid="pods-table">
      <span data-testid="pods-table-id">{props.tableId}</span>
      <span data-testid="pods-table-empty">{props.emptyText}</span>
      <span data-testid="pods-table-venue">{props.venueName('v1')}</span>
      <span data-testid="pods-table-unknown-venue">{props.venueName(null)}</span>
      <button
        type="button"
        data-testid="pods-table-fetch"
        onClick={() => {
          props.fetchRows({ search: '', page: 1, pageSize: 20, sortBy: null, sortDir: 'asc', filters: [] }).catch(() => undefined);
        }}
      />
    </div>
  ),
}));

afterEach(cleanup);

/** One tab of a host's pods on the Partners console: the club's pods table, pinned to the host and the tab's bucket. */
describe('PartnerHostPods', () => {
  it('names the venue from the public list and asks for this host’s pods in the tab’s bucket', async () => {
    const sent: SentOperation[] = [];
    renderWithProviders(
      <PartnerHostPods clubId="club-1" hostId="host-1" tab="past" lifecycle="COMPLETED" emptyText="No past pods in this club yet." />,
      {
        link: scriptedLink(
          {
            ClubHostVenueNames: { publicVenues: [{ id: 'v1', venue_name: 'Court 3' }] },
            ClubAdminHostPodsTable: { clubAdminPodsTable: { total: 0, rows: [] } },
          },
          sent,
        ),
      },
    );

    expect(screen.getByTestId('pods-table-id').textContent).toBe('partners-club-host-pods-past');
    expect(screen.getByTestId('pods-table-empty').textContent).toBe('No past pods in this club yet.');
    expect(screen.getByTestId('pods-table-unknown-venue').textContent).toBe('—');
    await waitFor(() => expect(screen.getByTestId('pods-table-venue').textContent).toBe('Court 3'));

    screen.getByTestId('pods-table-fetch').click();
    await waitFor(() => expect(sent.some((op) => op.name === 'ClubAdminHostPodsTable')).toBe(true));
    const pods = sent.find((op) => op.name === 'ClubAdminHostPodsTable');
    expect(pods?.variables).toMatchObject({ club_id: 'club-1', lifecycle: 'COMPLETED' });
    expect((pods?.variables.query as { filters: unknown[] }).filters).toContainEqual({
      field: 'host_user_id',
      op: 'eq',
      value: 'host-1',
      values: null,
    });
  });
});

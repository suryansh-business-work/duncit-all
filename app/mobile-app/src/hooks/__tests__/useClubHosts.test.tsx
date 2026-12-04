import { act, renderHook, waitFor } from '@testing-library/react-native';

import {
  ClubAdminClubHostsSummaryDocument,
  ClubAdminClubHostsTableDocument,
} from '@/graphql/club-hosts';
import { useClubHosts } from '@/hooks/useClubHosts';
import { graphqlRequest } from '@/services/graphql.client';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const mockRequest = graphqlRequest as jest.Mock;

const summary = { club_name: 'Smash Club', host_count: 3, inactive_count: 1, inactivity_days: 30 };
const hostOf = (id: string) => ({ user_id: id, name: `Host ${id}` });

function serve({
  summaryResult = async () => ({ clubAdminClubHostsSummary: summary }),
  tableResult = async () => ({ clubAdminClubHostsTable: { total: 1, rows: [hostOf('u1')] } }),
}: {
  summaryResult?: () => Promise<unknown>;
  tableResult?: () => Promise<unknown>;
} = {}) {
  mockRequest.mockImplementation((doc: unknown) => {
    if (doc === ClubAdminClubHostsSummaryDocument) return summaryResult();
    if (doc === ClubAdminClubHostsTableDocument) return tableResult();
    return Promise.reject(new Error('unexpected document'));
  });
}

beforeEach(() => mockRequest.mockReset());

describe('useClubHosts', () => {
  it('reads the club summary and the first page of hosts, scoped to the club', async () => {
    serve();
    const { result } = renderHook(() => useClubHosts('c1'));
    expect(result.current.summaryLoading).toBe(true);
    await waitFor(() => expect(result.current.summaryLoading).toBe(false));
    await waitFor(() => expect(result.current.hosts.isLoading).toBe(false));
    expect(result.current.summary).toEqual(summary);
    expect(result.current.summaryError).toBe(false);
    expect(result.current.hosts.rows).toEqual([hostOf('u1')]);
    expect(mockRequest).toHaveBeenCalledWith(
      ClubAdminClubHostsSummaryDocument,
      { club_id: 'c1' },
      { auth: true },
    );
    expect(mockRequest).toHaveBeenCalledWith(
      ClubAdminClubHostsTableDocument,
      { club_id: 'c1', query: { search: null, page: 1, page_size: 20 } },
      { auth: true },
    );
  });

  it('sends the search to the server', async () => {
    serve();
    const { result } = renderHook(() => useClubHosts('c1', 'asha'));
    await waitFor(() => expect(result.current.hosts.isLoading).toBe(false));
    expect(mockRequest).toHaveBeenCalledWith(
      ClubAdminClubHostsTableDocument,
      { club_id: 'c1', query: { search: 'asha', page: 1, page_size: 20 } },
      { auth: true },
    );
  });

  it('reports a failed summary and clears it on a successful retry', async () => {
    let fail = true;
    serve({
      summaryResult: async () => {
        if (fail) throw new Error('down');
        return { clubAdminClubHostsSummary: summary };
      },
    });
    const { result } = renderHook(() => useClubHosts('c1'));
    await waitFor(() => expect(result.current.summaryError).toBe(true));
    expect(result.current.summary).toBeNull();
    fail = false;
    act(() => result.current.refetchSummary());
    await waitFor(() => expect(result.current.summaryError).toBe(false));
    expect(result.current.summary).toEqual(summary);
  });

  it('reports a failed hosts page as an error, not as no hosts', async () => {
    serve({ tableResult: async () => Promise.reject(new Error('down')) });
    const { result } = renderHook(() => useClubHosts('c1'));
    await waitFor(() => expect(result.current.hosts.hasError).toBe(true));
    expect(result.current.hosts.rows).toEqual([]);
  });
});

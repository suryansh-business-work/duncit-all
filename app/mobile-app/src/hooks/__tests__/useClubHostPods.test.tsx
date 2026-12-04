import { renderHook, waitFor } from '@testing-library/react-native';

import { PodLifecycle, TableFilterOp } from '@/generated/graphql/graphql';
import { ClubAdminHostPodsTableDocument } from '@/graphql/club-hosts';
import { useClubHostPods, type HostPodsTab } from '@/hooks/useClubHostPods';
import { graphqlRequest } from '@/services/graphql.client';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const mockRequest = graphqlRequest as jest.Mock;

const page = { total: 1, rows: [{ id: 'p1', pod_title: 'Sunday Smash' }] };

beforeEach(() => {
  mockRequest.mockReset();
  mockRequest.mockResolvedValue({ clubAdminPodsTable: page });
});

describe('useClubHostPods', () => {
  it('reads the club pods pinned to the host, upcoming first', async () => {
    const { result } = renderHook(() => useClubHostPods('c1', 'u1', 'upcoming'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.rows).toEqual(page.rows);
    expect(mockRequest).toHaveBeenCalledWith(
      ClubAdminHostPodsTableDocument,
      {
        club_id: 'c1',
        lifecycle: PodLifecycle.Upcoming,
        query: {
          page: 1,
          page_size: 20,
          filters: [{ field: 'host_user_id', op: TableFilterOp.Eq, value: 'u1' }],
        },
      },
      { auth: true },
    );
  });

  it('reads the completed bucket for the Past tab, and re-reads when the tab changes', async () => {
    const { result, rerender } = renderHook(
      ({ tab }: { tab: HostPodsTab }) => useClubHostPods('c1', 'u1', tab),
      { initialProps: { tab: 'upcoming' as HostPodsTab } },
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    rerender({ tab: 'past' });
    await waitFor(() =>
      expect(mockRequest).toHaveBeenLastCalledWith(
        ClubAdminHostPodsTableDocument,
        expect.objectContaining({ lifecycle: PodLifecycle.Completed }),
        { auth: true },
      ),
    );
  });

  it('reports a failed page as an error', async () => {
    mockRequest.mockRejectedValue(new Error('down'));
    const { result } = renderHook(() => useClubHostPods('c1', 'u1', 'past'));
    await waitFor(() => expect(result.current.hasError).toBe(true));
    expect(result.current.rows).toEqual([]);
  });
});

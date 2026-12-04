import { act, renderHook, waitFor } from '@testing-library/react-native';

import { ClubAdminHostDetailDocument, SetClubHostEngagementDocument } from '@/graphql/club-hosts';
import { useClubHostDetail } from '@/hooks/useClubHostDetail';
import { graphqlRequest } from '@/services/graphql.client';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const mockRequest = graphqlRequest as jest.Mock;

const host = { name: 'Asha', engagement_status_key: 'NEW', engagement_note: null };

function serve(
  detail: () => Promise<unknown> = async () => ({ clubAdminHostDetail: host }),
  save: () => Promise<unknown> = async () => ({ setClubHostEngagement: {} }),
) {
  mockRequest.mockImplementation((doc: unknown) => {
    if (doc === ClubAdminHostDetailDocument) return detail();
    if (doc === SetClubHostEngagementDocument) return save();
    return Promise.reject(new Error('unexpected document'));
  });
}

beforeEach(() => mockRequest.mockReset());

describe('useClubHostDetail', () => {
  it('reads the host of the club', async () => {
    serve();
    const { result } = renderHook(() => useClubHostDetail('c1', 'u1'));
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.host).toEqual(host);
    expect(result.current.notFound).toBe(false);
    expect(result.current.hasError).toBe(false);
    expect(mockRequest).toHaveBeenCalledWith(
      ClubAdminHostDetailDocument,
      { club_id: 'c1', user_id: 'u1' },
      { auth: true },
    );
  });

  it('says not found when the person does not host this club', async () => {
    serve(async () => ({ clubAdminHostDetail: null }));
    const { result } = renderHook(() => useClubHostDetail('c1', 'u9'));
    await waitFor(() => expect(result.current.notFound).toBe(true));
    expect(result.current.host).toBeNull();
  });

  it('reports a failed read as an error, never as not found, and retries', async () => {
    let fail = true;
    serve(async () => {
      if (fail) throw new Error('FORBIDDEN');
      return { clubAdminHostDetail: host };
    });
    const { result } = renderHook(() => useClubHostDetail('c1', 'u1'));
    await waitFor(() => expect(result.current.hasError).toBe(true));
    expect(result.current.notFound).toBe(false);
    fail = false;
    act(() => result.current.refetch());
    await waitFor(() => expect(result.current.host).toEqual(host));
    expect(result.current.hasError).toBe(false);
  });

  it('saves the engagement with an empty note as null, then re-reads the host', async () => {
    serve();
    const { result } = renderHook(() => useClubHostDetail('c1', 'u1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    mockRequest.mockClear();
    await act(() => result.current.saveEngagement({ status_key: 'CONTACTED', note: '' }));
    expect(mockRequest).toHaveBeenNthCalledWith(
      1,
      SetClubHostEngagementDocument,
      { club_id: 'c1', host_user_id: 'u1', status_key: 'CONTACTED', note: null },
      { auth: true },
    );
    expect(mockRequest).toHaveBeenNthCalledWith(
      2,
      ClubAdminHostDetailDocument,
      { club_id: 'c1', user_id: 'u1' },
      { auth: true },
    );
  });

  it('passes the server’s refusal of a save back to the form, without re-reading', async () => {
    serve(undefined, async () => Promise.reject(new Error('Status is not active')));
    const { result } = renderHook(() => useClubHostDetail('c1', 'u1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    mockRequest.mockClear();
    await expect(
      result.current.saveEngagement({ status_key: 'OLD', note: 'Called' }),
    ).rejects.toThrow('Status is not active');
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });
});

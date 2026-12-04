import { act, renderHook, waitFor } from '@testing-library/react-native';
import { POD_CONTENT_REJECTED } from '@duncit/utils';

import { blankAutoPodForm } from '@/components/club-admin/auto-pod/autoPod.form';
import { ClubAdminClubDocument, ClubAdminCreateAutoPodDocument } from '@/graphql/club-admin';
import { CreatePodOptionsDocument } from '@/graphql/create-pod';
import { useClubAutoPodEditor } from '@/hooks/useClubAutoPodEditor';
import { graphqlRequest } from '@/services/graphql.client';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const mockRequest = graphqlRequest as jest.Mock;

const club = { id: 'c1', club_name: 'Runners', super_category_id: 'sup-1', category_id: 'sub-1' };
const inCategory = { id: 'p1', super_category_id: 'sup-1', sub_category_id: 'sub-1' };
const otherCategory = { id: 'p2', super_category_id: 'sup-9', sub_category_id: 'sub-9' };

const values = {
  ...blankAutoPodForm,
  pod_title: 'Sunday Run',
  pod_description: 'An easy 5k by the lake',
  media_text: 'https://img.example/a.jpg',
};

function serve(clubRow: unknown = club, createResult: () => Promise<unknown> = async () => ({})) {
  mockRequest.mockImplementation((doc: unknown) => {
    if (doc === CreatePodOptionsDocument) {
      return Promise.resolve({ availablePodProducts: [inCategory, otherCategory] });
    }
    if (doc === ClubAdminClubDocument) return Promise.resolve({ club: clubRow });
    if (doc === ClubAdminCreateAutoPodDocument) return createResult();
    return Promise.reject(new Error('unexpected document'));
  });
}

const mount = () => renderHook(() => useClubAutoPodEditor('c1', 'generic'));

beforeEach(() => mockRequest.mockReset());

describe('useClubAutoPodEditor', () => {
  it('loads the club and offers only the products in its category', async () => {
    serve();
    const { result } = mount();
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.club).toEqual(club);
    expect(result.current.products).toEqual([inCategory]);
    expect(result.current.notFound).toBe(false);
    expect(mockRequest).toHaveBeenCalledWith(
      ClubAdminClubDocument,
      { club_doc_id: 'c1' },
      { auth: true },
    );
  });

  it('reports a club it cannot read as not found, with no products', async () => {
    serve(null);
    const { result } = mount();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.notFound).toBe(true);
    expect(result.current.products).toEqual([]);
  });

  it('flags a failed load and loads again on retry', async () => {
    mockRequest.mockRejectedValue(new Error('offline'));
    const { result } = mount();
    await waitFor(() => expect(result.current.hasError).toBe(true));
    expect(result.current.notFound).toBe(false);

    serve();
    act(() => result.current.refetch());
    await waitFor(() => expect(result.current.club).toEqual(club));
    expect(result.current.hasError).toBe(false);
  });

  it('creates the Auto Pod pinned to the club, in its category', async () => {
    serve();
    const { result } = mount();
    await waitFor(() => expect(result.current.club).toEqual(club));

    let saved = false;
    await act(async () => {
      saved = await result.current.submit(values);
    });
    expect(saved).toBe(true);
    expect(result.current.saveError).toBeNull();
    expect(result.current.busy).toBe(false);
    expect(mockRequest).toHaveBeenCalledWith(
      ClubAdminCreateAutoPodDocument,
      {
        input: expect.objectContaining({ pod_title: 'Sunday Run', sub_category_id: 'sub-1' }),
        club_id: 'c1',
      },
      { auth: true },
    );
  });

  it('names the broken rules when the server refuses the content', async () => {
    serve(club, () =>
      Promise.reject({
        message: 'Your pod content violates the community guidelines',
        extensions: {
          code: POD_CONTENT_REJECTED,
          violations: [{ field: 'pod_title', message: 'No phone numbers', evidence: '98765' }],
        },
      }),
    );
    const { result } = mount();
    await waitFor(() => expect(result.current.club).toEqual(club));

    let saved = true;
    await act(async () => {
      saved = await result.current.submit(values);
    });
    expect(saved).toBe(false);
    expect(result.current.saveError).toBe(
      'Your pod content violates the community guidelines\n• No phone numbers ("98765")',
    );
  });

  it('shows the server message for any other failure, else the generic one', async () => {
    serve(club, () => Promise.reject(new Error('Club is suspended')));
    const { result } = mount();
    await waitFor(() => expect(result.current.club).toEqual(club));
    await act(async () => {
      await result.current.submit(values);
    });
    expect(result.current.saveError).toBe('Club is suspended');

    serve(club, () => Promise.reject({}));
    await act(async () => {
      await result.current.submit(values);
    });
    expect(result.current.saveError).toBe('generic');
  });

  it('never writes for a club that has no category', async () => {
    serve({ ...club, category_id: null });
    const { result } = mount();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    let saved = true;
    await act(async () => {
      saved = await result.current.submit(values);
    });
    expect(saved).toBe(false);
    expect(mockRequest).not.toHaveBeenCalledWith(
      ClubAdminCreateAutoPodDocument,
      expect.anything(),
      expect.anything(),
    );
  });
});

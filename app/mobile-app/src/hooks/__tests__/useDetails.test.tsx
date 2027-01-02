import { act, renderHook, waitFor } from '@testing-library/react-native';

import {
  PodAttendeeSeatsDocument,
  PodDetailsDocument,
  PodPeopleDocument,
  PodSpotFillsDocument,
} from '@/graphql/details';
import { graphqlRequest } from '@/services/graphql.client';
import {
  useClubDetails,
  usePodActions,
  usePodComments,
  usePodDetails,
  useResolvedClubId,
  useResolvedPodId,
} from '@/hooks/useDetails';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const mockRequest = graphqlRequest as jest.Mock;
beforeEach(() => mockRequest.mockReset());

type PodAnswers = {
  details: unknown;
  people?: unknown;
  fills?: unknown;
  seats?: unknown;
};

/** The pod screen sends its spot-fill and seat lookups alongside the pod itself
 * (not queued behind it), so answers are routed by document, not call order.
 * An `Error` answer rejects that one request. */
function routePod(answers: PodAnswers) {
  const answer = (value: unknown) =>
    value instanceof Error ? Promise.reject(value) : Promise.resolve(value);
  mockRequest.mockImplementation((doc: unknown) => {
    if (doc === PodDetailsDocument) return answer(answers.details);
    if (doc === PodPeopleDocument) return answer(answers.people ?? { publicUsersByIds: [] });
    if (doc === PodSpotFillsDocument) return answer(answers.fills ?? { podSpotFills: [] });
    if (doc === PodAttendeeSeatsDocument) return answer(answers.seats ?? { podAttendeeSeats: [] });
    return Promise.reject(new Error('unexpected request'));
  });
}

describe('useResolvedPodId / useResolvedClubId', () => {
  it('returns the doc id from in-app params (or empty) without a request', () => {
    const inApp = renderHook(() => useResolvedPodId({ podId: 'p1' })).result.current;
    expect(inApp.podId).toBe('p1');
    expect(inApp.resolving).toBe(false);
    const inAppClub = renderHook(() => useResolvedClubId({ clubId: 'c1' })).result.current;
    expect(inAppClub).toEqual({ clubId: 'c1', resolving: false });
    expect(renderHook(() => useResolvedPodId({})).result.current.podId).toBe('');
    expect(renderHook(() => useResolvedPodId({ clubSlug: 'x' })).result.current.podId).toBe('');
    expect(renderHook(() => useResolvedClubId({})).result.current).toEqual({
      clubId: '',
      resolving: false,
    });
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('resolves a pod + club from a shared slug link', async () => {
    mockRequest.mockResolvedValueOnce({ podBySlugs: { id: 'p9' } });
    const pod = renderHook(() => useResolvedPodId({ clubSlug: 'jazz', podSlug: 'sunset' }));
    // Marked resolving until the slug lookup settles, so the caller can show a loader.
    expect(pod.result.current.resolving).toBe(true);
    await waitFor(() => expect(pod.result.current.podId).toBe('p9'));
    expect(pod.result.current.resolving).toBe(false);
    mockRequest.mockResolvedValueOnce({ clubBySlug: { id: 'c9' } });
    const club = renderHook(() => useResolvedClubId({ clubSlug: 'jazz' }));
    expect(club.result.current.resolving).toBe(true);
    await waitFor(() => expect(club.result.current.clubId).toBe('c9'));
    expect(club.result.current.resolving).toBe(false);
    expect(mockRequest).toHaveBeenCalledTimes(2);
  });

  it('remembers a resolved slug, so reopening the link skips the lookup', async () => {
    mockRequest.mockResolvedValueOnce({ podBySlugs: { id: 'p7' } });
    const first = renderHook(() => useResolvedPodId({ clubSlug: 'chess', podSlug: 'blitz' }));
    await waitFor(() => expect(first.result.current.podId).toBe('p7'));

    const again = renderHook(() => useResolvedPodId({ clubSlug: 'chess', podSlug: 'blitz' }));
    expect(again.result.current).toEqual({ podId: 'p7', resolving: false });
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  it('falls back to empty on a missing match or a failed lookup', async () => {
    // Pod: a resolved-but-missing match, then a rejected lookup.
    mockRequest.mockResolvedValueOnce({ podBySlugs: null });
    const podMissing = renderHook(() => useResolvedPodId({ clubSlug: 'x', podSlug: 'y' }));
    // podId is '' from the initial state, so wait on `resolving` settling instead.
    await waitFor(() => expect(podMissing.result.current.resolving).toBe(false));
    expect(podMissing.result.current.podId).toBe('');
    mockRequest.mockRejectedValueOnce(new Error('down'));
    const podFailed = renderHook(() => useResolvedPodId({ clubSlug: 'a', podSlug: 'b' }));
    await waitFor(() => expect(podFailed.result.current.resolving).toBe(false));
    expect(podFailed.result.current.podId).toBe('');

    // Club: a resolved-but-missing match, then a rejected lookup.
    mockRequest.mockResolvedValueOnce({ clubBySlug: null });
    const clubMissing = renderHook(() => useResolvedClubId({ clubSlug: 'w' }));
    await waitFor(() => expect(clubMissing.result.current.resolving).toBe(false));
    expect(clubMissing.result.current.clubId).toBe('');
    mockRequest.mockRejectedValueOnce(new Error('down'));
    const clubFailed = renderHook(() => useResolvedClubId({ clubSlug: 'z' }));
    await waitFor(() => expect(clubFailed.result.current.resolving).toBe(false));
    expect(clubFailed.result.current.clubId).toBe('');
  });

  it('ignores a slug resolve or reject that lands after unmount', async () => {
    const settleAfterUnmount = async (
      hook: () => unknown,
      settle: (control: { resolve: (v: unknown) => void; reject: (e: unknown) => void }) => void,
    ) => {
      let resolve!: (v: unknown) => void;
      let reject!: (e: unknown) => void;
      mockRequest.mockReturnValueOnce(
        new Promise((res, rej) => {
          resolve = res;
          reject = rej;
        }),
      );
      const { unmount } = renderHook(hook);
      unmount();
      await act(async () => {
        settle({ resolve, reject });
        // Drain every pending microtask so the .then→.catch chain runs while
        // `active` is already false (the post-unmount guard branch).
        await new Promise((r) => setImmediate(r));
      });
    };

    // Each case uses its own slug: a resolved answer is remembered for the
    // session, so a repeated slug would skip its lookup.
    await settleAfterUnmount(
      () => useResolvedPodId({ clubSlug: 'late-club', podSlug: 'late-pod' }),
      (c) => c.resolve({ podBySlugs: { id: 'late' } }),
    );
    await settleAfterUnmount(
      () => useResolvedPodId({ clubSlug: 'gone-club', podSlug: 'gone-pod' }),
      (c) => c.reject(new Error('late')),
    );
    await settleAfterUnmount(
      () => useResolvedClubId({ clubSlug: 'late-club' }),
      (c) => c.resolve({ clubBySlug: { id: 'late-c' } }),
    );
    await settleAfterUnmount(
      () => useResolvedClubId({ clubSlug: 'gone-club' }),
      (c) => c.reject(new Error('late')),
    );
    expect(mockRequest).toHaveBeenCalledTimes(4);

    // The late answer is still remembered for the next visit — no new lookup.
    const reopened = renderHook(() =>
      useResolvedPodId({ clubSlug: 'late-club', podSlug: 'late-pod' }),
    );
    expect(reopened.result.current).toEqual({ podId: 'late', resolving: false });
    expect(mockRequest).toHaveBeenCalledTimes(4);
  });
});

describe('usePodDetails / useClubDetails', () => {
  it('loads the pod, the viewer + the resolved venue/location', async () => {
    routePod({
      details: {
        me: { user_id: 'me', profile_photo: 'http://img/me.jpg', saved_pod_ids: ['p1'] },
        pod: { id: 'p1', venue_id: 'v1', location_id: 'l1' },
        publicVenues: [{ id: 'v1', venue_name: 'Hall' }],
        locations: [{ id: 'l1', location_name: 'City' }],
      },
      seats: { podAttendeeSeats: [{ user_id: 'u1', seats: 3 }] },
    });
    const { result } = renderHook(() => usePodDetails('p1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.pod?.id).toBe('p1');
    expect(result.current.savedInitially).toBe(true);
    expect(result.current.viewerId).toBe('me');
    expect(result.current.viewerPhoto).toBe('http://img/me.jpg');
    expect(result.current.venue?.id).toBe('v1');
    expect(result.current.location?.id).toBe('l1');
    // One face per person; the seats they hold become a label beside the name.
    expect(result.current.seatsByUser).toEqual({ u1: 3 });
  });

  it('loads hosts + attendees public profiles for the avatar group', async () => {
    routePod({
      details: {
        me: null,
        pod: { id: 'p1', pod_hosts_id: ['h1'], pod_attendees: ['h1', 'u1'] },
        publicVenues: [],
        locations: [],
      },
      people: { publicUsersByIds: [{ user_id: 'h1', full_name: 'Host', profile_photo: null }] },
    });
    const { result } = renderHook(() => usePodDetails('p1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.people).toHaveLength(1);
    // Pod, spot fills, seats, then the people the pod names (deduped ids).
    expect(mockRequest).toHaveBeenCalledTimes(4);
    expect(mockRequest).toHaveBeenCalledWith(
      PodPeopleDocument,
      { ids: ['h1', 'u1'] },
      { auth: true },
    );
    expect(mockRequest).toHaveBeenCalledWith(PodSpotFillsDocument, { podId: 'p1' }, { auth: true });
  });

  it('keeps an empty people list when the profile lookup fails', async () => {
    routePod({
      details: {
        me: null,
        pod: { id: 'p1', pod_hosts_id: [], pod_attendees: ['u1'] },
        publicVenues: [],
        locations: [],
      },
      people: new Error('down'),
    });
    const { result } = renderHook(() => usePodDetails('p1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.people).toEqual([]);
    expect(result.current.error).toBeUndefined();
  });

  it('loads the filled Backout seats and survives a failed lookup', async () => {
    const fill = {
      backout_no: 'DUN-BKO-000001',
      backed_out_user_id: 'u1',
      backed_out_user_name: 'Asha',
      backed_out_profile_photo: null,
      replacement_user_id: 'u2',
      replacement_user_name: 'Bela',
      filled_at: '2026-07-01T00:00:00.000Z',
    };
    const details = { me: null, pod: { id: 'p1' }, publicVenues: [], locations: [] };
    routePod({ details, fills: { podSpotFills: [fill] } });
    const { result } = renderHook(() => usePodDetails('p1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.spotFills).toEqual([fill]);

    routePod({ details, fills: new Error('down'), seats: new Error('down') });
    const failed = renderHook(() => usePodDetails('p1'));
    await waitFor(() => expect(failed.result.current.isLoading).toBe(false));
    expect(failed.result.current.spotFills).toEqual([]);
    expect(failed.result.current.seatsByUser).toEqual({});
    expect(failed.result.current.error).toBeUndefined();
  });

  it('stays idle with no resolved id (a slug link is still resolving)', () => {
    const { result } = renderHook(() => usePodDetails(''));
    expect(result.current.isLoading).toBe(false);
    expect(result.current.pod).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('handles a missing pod', async () => {
    mockRequest.mockResolvedValueOnce({ me: null, pod: null, publicVenues: [], locations: [] });
    const { result } = renderHook(() => usePodDetails('x'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.pod).toBeNull();
    expect(result.current.savedInitially).toBe(false);
    expect(result.current.venue).toBeNull();
    expect(result.current.location).toBeNull();
  });

  it('loads the club and its pods (no attendees → no member lookup)', async () => {
    mockRequest.mockResolvedValueOnce({
      club: { id: 'c1' },
      pods: [{ id: 'p1', pod_attendees: [] }],
    });
    const { result } = renderHook(() => useClubDetails('c1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.club?.id).toBe('c1');
    expect(result.current.pods).toHaveLength(1);
    expect(result.current.members).toEqual([]);
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  it('loads club members from its pods and tolerates a lookup failure', async () => {
    mockRequest
      .mockResolvedValueOnce({
        club: { id: 'c1' },
        pods: [{ id: 'p1', pod_attendees: ['u1', 'u2'] }],
      })
      .mockResolvedValueOnce({
        publicUsersByIds: [{ user_id: 'u1', full_name: 'Asha', profile_photo: null }],
      });
    const ok = renderHook(() => useClubDetails('c1'));
    await waitFor(() => expect(ok.result.current.isLoading).toBe(false));
    await waitFor(() => expect(ok.result.current.members).toHaveLength(1));

    mockRequest
      .mockResolvedValueOnce({
        club: { id: 'c1' },
        pods: [{ id: 'p1', pod_attendees: ['u1'] }],
      })
      .mockRejectedValueOnce(new Error('down'));
    const bad = renderHook(() => useClubDetails('c1'));
    await waitFor(() => expect(bad.result.current.isLoading).toBe(false));
    expect(bad.result.current.members).toEqual([]);
    expect(bad.result.current.error).toBeUndefined();
  });

  it('builds the club Super › Category › Sub breadcrumb from the category tree', async () => {
    mockRequest.mockResolvedValueOnce({
      club: { id: 'c1', category_id: 'sub1', super_category_id: 'sup1' },
      pods: [],
      categories: [
        { id: 'sup1', name: 'Sports', level: 'SUPER', parent_id: null },
        { id: 'cat1', name: 'Racquet', level: 'CATEGORY', parent_id: 'sup1' },
        { id: 'sub1', name: 'Badminton', level: 'SUB', parent_id: 'cat1' },
      ],
    });
    const { result } = renderHook(() => useClubDetails('c1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    // Club tagged at the SUB leaf → the middle CATEGORY is derived from parent_id.
    expect(result.current.categoryCrumbs).toEqual(['Sports', 'Racquet', 'Badminton']);
  });

  it.each([
    ['pod', usePodDetails, 'pod'],
    ['club', useClubDetails, 'club'],
  ] as const)(
    'never says a %s is missing in the render where its id arrives',
    async (_name, useHook, key) => {
      mockRequest.mockImplementation((doc: unknown) =>
        doc === PodPeopleDocument
          ? Promise.resolve({ publicUsersByIds: [] })
          : Promise.resolve({
              pod: { id: 'x1', pod_attendees: [], pod_hosts_id: [] },
              club: { id: 'x1' },
              pods: [],
              publicVenues: [],
              locations: [],
              categories: [],
            }),
      );
      const seen: { id: string; loading: boolean; found: boolean }[] = [];
      const { rerender } = renderHook(
        ({ id }: { id: string }) => {
          const state = useHook(id) as unknown as Record<string, unknown>;
          seen.push({ id, loading: state.isLoading === true, found: Boolean(state[key]) });
          return state;
        },
        { initialProps: { id: '' } },
      );
      rerender({ id: 'x1' });
      await waitFor(() => expect(seen.at(-1)).toEqual({ id: 'x1', loading: false, found: true }));
      expect(seen.filter((row) => row.id === 'x1' && !row.loading && !row.found)).toEqual([]);
    },
  );

  it('usePodDetails surfaces a load error', async () => {
    mockRequest.mockRejectedValueOnce(new Error('boom'));
    const { result } = renderHook(() => usePodDetails('p1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBeDefined();
  });

  it('useClubDetails drops results that land after unmount', async () => {
    // Unmount before the club resolves.
    let resolveClub!: (value: unknown) => void;
    mockRequest.mockReturnValueOnce(
      new Promise((r) => {
        resolveClub = r;
      }),
    );
    const first = renderHook(() => useClubDetails('c1'));
    first.unmount();
    await act(async () => {
      resolveClub({ club: { id: 'c1' }, pods: [] });
    });

    // Unmount between the club and the member lookup.
    let resolvePeople!: (value: unknown) => void;
    mockRequest
      .mockResolvedValueOnce({ club: { id: 'c1' }, pods: [{ id: 'p1', pod_attendees: ['u1'] }] })
      .mockReturnValueOnce(
        new Promise((r) => {
          resolvePeople = r;
        }),
      );
    const second = renderHook(() => useClubDetails('c1'));
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(3));
    second.unmount();
    await act(async () => {
      resolvePeople({ publicUsersByIds: [] });
    });
  });

  it('useClubDetails surfaces a load error', async () => {
    mockRequest.mockRejectedValueOnce(new Error('boom'));
    const { result } = renderHook(() => useClubDetails('c1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBeDefined();
  });
});

describe('usePodActions', () => {
  const pod = { id: 'p1', liked_by_me: false, like_count: 2 } as never;

  it('toggles like and save against the server', async () => {
    mockRequest.mockResolvedValueOnce({ togglePodLike: { liked_by_me: true, like_count: 3 } });
    const { result } = renderHook(() => usePodActions(pod, false));
    await act(async () => {
      await result.current.toggleLike();
    });
    expect(result.current.liked).toBe(true);
    expect(result.current.likeCount).toBe(3);

    mockRequest.mockResolvedValueOnce({ toggleSavedPod: { saved: true } });
    await act(async () => {
      await result.current.toggleSave();
    });
    expect(result.current.saved).toBe(true);
    expect(result.current.savePending).toBe(false);
  });

  it('reverts like on error', async () => {
    mockRequest.mockRejectedValueOnce(new Error('x'));
    const { result } = renderHook(() => usePodActions(pod, false));
    await act(async () => {
      await result.current.toggleLike();
    });
    expect(result.current.liked).toBe(false);
  });

  it('decrements the count when unliking an already-liked pod', async () => {
    const likedPod = { id: 'p1', liked_by_me: true, like_count: 5 } as never;
    mockRequest.mockResolvedValueOnce({ togglePodLike: { liked_by_me: false, like_count: 4 } });
    const { result } = renderHook(() => usePodActions(likedPod, false));
    await waitFor(() => expect(result.current.liked).toBe(true));
    await act(async () => {
      await result.current.toggleLike();
    });
    expect(result.current.liked).toBe(false);
    expect(result.current.likeCount).toBe(4);
  });

  it('reverts save on error', async () => {
    mockRequest.mockRejectedValueOnce(new Error('x'));
    const { result } = renderHook(() => usePodActions(pod, true));
    await act(async () => {
      await result.current.toggleSave();
    });
    expect(result.current.saved).toBe(true); // reverted back to initial
  });

  it('no-ops when there is no pod', async () => {
    const { result } = renderHook(() => usePodActions(null, false));
    await act(async () => {
      await result.current.toggleLike();
      await result.current.toggleSave();
    });
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

describe('usePodComments', () => {
  it('does not load while closed', () => {
    const { result } = renderHook(() => usePodComments('p1', false));
    expect(mockRequest).not.toHaveBeenCalled();
    expect(result.current.comments).toEqual([]);
  });

  it('loads the thread when opened', async () => {
    mockRequest.mockResolvedValueOnce({ podComments: [{ id: 'c1', author_id: 'me', text: 'hi' }] });
    const { result } = renderHook(() => usePodComments('p1', true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.comments).toHaveLength(1);
  });

  it('surfaces a load error', async () => {
    mockRequest.mockRejectedValueOnce(new Error('boom'));
    const { result } = renderHook(() => usePodComments('p1', true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBe('boom');
  });

  it('prepends an added comment', async () => {
    mockRequest.mockResolvedValueOnce({ podComments: [] });
    const { result } = renderHook(() => usePodComments('p1', true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    mockRequest.mockResolvedValueOnce({ addPodComment: { id: 'c2', author_id: 'me', text: 'yo' } });
    await act(async () => {
      await result.current.add('yo');
    });
    expect(result.current.comments[0]?.id).toBe('c2');
  });

  it('removes a comment', async () => {
    mockRequest.mockResolvedValueOnce({ podComments: [{ id: 'c1', author_id: 'me', text: 'hi' }] });
    const { result } = renderHook(() => usePodComments('p1', true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    mockRequest.mockResolvedValueOnce(true);
    await act(async () => {
      await result.current.remove('c1');
    });
    expect(result.current.comments).toHaveLength(0);
  });

  it('restores the comment and rethrows when delete fails (review fix)', async () => {
    mockRequest.mockResolvedValueOnce({ podComments: [{ id: 'c1', author_id: 'me', text: 'hi' }] });
    const { result } = renderHook(() => usePodComments('p1', true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    mockRequest.mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      await expect(result.current.remove('c1')).rejects.toThrow('offline');
    });
    // The optimistic delete is rolled back so the thread is intact.
    expect(result.current.comments).toHaveLength(1);
    expect(result.current.comments[0]?.id).toBe('c1');
  });

  it('un-likes an already-liked comment and leaves the others untouched (item 4)', async () => {
    mockRequest.mockResolvedValueOnce({
      podComments: [
        { id: 'c1', author_id: 'me', text: 'hi', like_count: 1, liked_by_me: true },
        { id: 'c2', author_id: 'x', text: 'yo', like_count: 4, liked_by_me: false },
      ],
    });
    const { result } = renderHook(() => usePodComments('p1', true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    mockRequest.mockResolvedValueOnce({
      togglePodCommentLike: { id: 'c1', like_count: 0, liked_by_me: false },
    });
    await act(async () => {
      await result.current.toggleLike('c1');
    });
    expect(result.current.comments[0]?.liked_by_me).toBe(false);
    expect(result.current.comments[0]?.like_count).toBe(0);
    expect(result.current.comments[1]?.like_count).toBe(4); // c2 untouched
  });

  it('reverts a comment like when the server rejects (item 4)', async () => {
    mockRequest.mockResolvedValueOnce({
      podComments: [{ id: 'c1', author_id: 'me', text: 'hi', like_count: 5, liked_by_me: false }],
    });
    const { result } = renderHook(() => usePodComments('p1', true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    mockRequest.mockRejectedValueOnce(new Error('x'));
    await act(async () => {
      await result.current.toggleLike('c1');
    });
    expect(result.current.comments[0]?.liked_by_me).toBe(false);
    expect(result.current.comments[0]?.like_count).toBe(5);
  });
});

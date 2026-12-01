import { Share } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';

import { tutorialItem } from '@/utils/__mocks__/tutorial-fixture';
import {
  MobileMarkTutorialWatchedDocument,
  MobileRecordTutorialPlayDocument,
  MobileRecordTutorialShareDocument,
  MobileToggleTutorialLikeDocument,
} from '@/graphql/tutorials';
import { useTutorialActions } from '@/hooks/useTutorialActions';
import { graphqlRequest } from '@/services/graphql.client';
import { shareUrl } from '@/services/share-link';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/services/share-link', () => ({ shareUrl: jest.fn() }));

const request = graphqlRequest as jest.Mock;
const mockShareUrl = shareUrl as jest.Mock;
const share = jest.spyOn(Share, 'share');
const patch = jest.fn();
const item = tutorialItem();
const callsOf = (document: unknown) => request.mock.calls.filter(([doc]) => doc === document);

beforeEach(() => {
  jest.clearAllMocks();
  mockShareUrl.mockResolvedValue('https://duncit.com/Ab12');
  share.mockResolvedValue({ action: Share.sharedAction });
});

const setup = () => renderHook(() => useTutorialActions(patch)).result;

describe('like', () => {
  it('shows at once, then keeps the count the server answers', async () => {
    request.mockResolvedValue({ toggleTutorialLike: { liked: true, like_count: 9 } });
    const result = setup();
    await act(() => result.current.toggleLike(item));
    expect(callsOf(MobileToggleTutorialLikeDocument)[0][1]).toEqual({ tutorial_id: 't1' });
    expect(patch.mock.calls).toEqual([
      ['t1', { liked_by_me: true, like_count: 5 }],
      ['t1', { liked_by_me: true, like_count: 9 }],
    ]);
  });

  it('goes back with a message when it fails, and the message can be closed', async () => {
    request.mockRejectedValue(new Error('down'));
    const result = setup();
    await act(() => result.current.toggleLike(tutorialItem({ liked_by_me: true, like_count: 0 })));
    expect(patch).toHaveBeenLastCalledWith('t1', { liked_by_me: true, like_count: 0 });
    expect(result.current.notice).toMatchObject({ failed: true });
    act(() => result.current.clearNotice());
    expect(result.current.notice).toBeNull();
  });
});

describe('started and watched', () => {
  it('are sent once each per visit', async () => {
    request.mockResolvedValue({});
    const result = setup();
    await act(async () => {
      result.current.markStarted(item);
      result.current.markStarted(item);
      result.current.markWatched(item);
      result.current.markWatched(item);
    });
    expect(callsOf(MobileRecordTutorialPlayDocument)).toHaveLength(1);
    expect(callsOf(MobileMarkTutorialWatchedDocument)).toHaveLength(1);
    expect(patch).toHaveBeenCalledWith('t1', { watched_by_me: true });
  });

  it('are tried again after a failure', async () => {
    request.mockRejectedValue(new Error('down'));
    const result = setup();
    await act(async () => {
      result.current.markStarted(item);
      result.current.markWatched(item);
    });
    expect(patch).toHaveBeenLastCalledWith('t1', { watched_by_me: false });
    await act(async () => {
      result.current.markStarted(item);
      result.current.markWatched(item);
    });
    expect(callsOf(MobileRecordTutorialPlayDocument)).toHaveLength(2);
    expect(callsOf(MobileMarkTutorialWatchedDocument)).toHaveLength(2);
  });
});

describe('share', () => {
  it('hands out the tracked link and counts it', async () => {
    request.mockResolvedValue({ recordTutorialShare: { count: 2 } });
    const result = setup();
    await act(() => result.current.share(item));
    expect(mockShareUrl).toHaveBeenCalledWith(
      'TUTORIAL',
      't1',
      expect.stringContaining('/learnings?v=t1'),
    );
    expect(share).toHaveBeenCalledWith({
      message: 'Watch "Join a pod" on Duncit\nhttps://duncit.com/Ab12',
    });
    expect(patch).toHaveBeenCalledWith('t1', { share_count: 2 });
  });

  it('counts nothing when the sheet is closed', async () => {
    share.mockResolvedValue({ action: Share.dismissedAction } as never);
    const result = setup();
    await act(() => result.current.share(item));
    expect(callsOf(MobileRecordTutorialShareDocument)).toHaveLength(0);
    expect(result.current.notice).toBeNull();
  });

  it('speaks up when sharing fails, and stays quiet when only the count does', async () => {
    const result = setup();
    share.mockRejectedValueOnce(new Error('broken'));
    await act(() => result.current.share(item));
    expect(result.current.notice).toMatchObject({ failed: true });
    act(() => result.current.clearNotice());
    request.mockRejectedValue(new Error('down'));
    await act(() => result.current.share(item));
    expect(result.current.notice).toBeNull();
  });
});

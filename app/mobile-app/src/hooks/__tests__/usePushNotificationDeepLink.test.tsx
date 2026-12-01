import { renderHook } from '@testing-library/react-native';
import { Linking, Platform } from 'react-native';

import {
  navigateForPushLink,
  usePushNotificationDeepLink,
} from '@/hooks/usePushNotificationDeepLink';
import { reportAppCampaign } from '@/services/app-campaign';

jest.mock('@/services/app-campaign', () => ({ reportAppCampaign: jest.fn() }));
const mockReport = reportAppCampaign as jest.Mock;

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

const mockAddListener = jest.fn();
const mockGetLast = jest.fn();
const mockRemove = jest.fn();
jest.mock('expo-notifications', () => ({
  __esModule: true,
  addNotificationResponseReceivedListener: (...args: unknown[]) => mockAddListener(...args),
  getLastNotificationResponseAsync: (...args: unknown[]) => mockGetLast(...args),
}));

const response = (link: unknown) => ({
  notification: { request: { content: { data: { link } } } },
});

beforeEach(() => {
  jest.clearAllMocks();
  mockReport.mockResolvedValue(true);
  mockGetLast.mockResolvedValue(null);
  mockAddListener.mockReturnValue({ remove: mockRemove });
});

describe('navigateForPushLink', () => {
  const nav = { navigate: mockNavigate } as never;

  it('deep-links a post link to PostDetail', () => {
    navigateForPushLink(nav, '/post/p9');
    expect(mockNavigate).toHaveBeenCalledWith('PostDetail', { postId: 'p9' });
  });

  it('opens an external link', () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
    navigateForPushLink(nav, 'https://x.com');
    expect(openURL).toHaveBeenCalledWith('https://x.com');
  });

  it('deep-links a Pod Request link to PodRequestDetail', () => {
    navigateForPushLink(nav, '/pod-requests/r5');
    expect(mockNavigate).toHaveBeenCalledWith('PodRequestDetail', { id: 'r5' });
  });

  it('opens the pod or club chat room a chat push names', () => {
    navigateForPushLink(nav, '/chats/p7');
    expect(mockNavigate).toHaveBeenCalledWith('ChatRoom', { podId: 'p7', title: '' });
    navigateForPushLink(nav, '/chats/club/c3');
    expect(mockNavigate).toHaveBeenCalledWith('ChatRoom', { clubId: 'c3', title: '' });
  });

  it('navigates to a known param-less screen', () => {
    navigateForPushLink(nav, '/earn');
    expect(mockNavigate).toHaveBeenCalledWith('Earn');
  });

  it('does nothing for an unknown or non-string link', () => {
    navigateForPushLink(nav, '/unknown');
    navigateForPushLink(nav, 42);
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});

describe('usePushNotificationDeepLink', () => {
  it('registers a tap listener and deep-links taps + cold-start responses', async () => {
    mockGetLast.mockResolvedValue(response('/post/cold'));
    const { unmount } = renderHook(() => usePushNotificationDeepLink());

    // Cold-start response routed once resolved.
    await Promise.resolve();
    await Promise.resolve();
    expect(mockNavigate).toHaveBeenCalledWith('PostDetail', { postId: 'cold' });

    // A live tap routes via the registered handler.
    const handler = mockAddListener.mock.calls[0][0] as (r: unknown) => void;
    handler(response('/post/live'));
    expect(mockNavigate).toHaveBeenCalledWith('PostDetail', { postId: 'live' });

    unmount();
    expect(mockRemove).toHaveBeenCalled();
  });

  describe('a push a campaign sent', () => {
    const campaignPush = (campaign_id: unknown, identifier?: string) => ({
      notification: { request: { identifier, content: { data: { link: '/earn', campaign_id } } } },
    });
    const tap = (pushed: unknown) =>
      (mockAddListener.mock.calls.at(-1)?.[0] as (r: unknown) => void)(pushed);
    const settle = async () => {
      await Promise.resolve();
      await Promise.resolve();
    };
    const CLICKED = { channel: 'NOTIFICATION', kind: 'CLICKED' };

    it('tells it that its push was followed, and opens the link untouched', () => {
      renderHook(() => usePushNotificationDeepLink());
      tap(campaignPush('c1', 'push-1'));
      expect(mockReport.mock.calls).toEqual([[{ ...CLICKED, campaignId: 'c1' }]]);
      expect(mockNavigate).toHaveBeenCalledWith('Earn');
    });

    it('tells one tap once, however often it is handed over', async () => {
      mockGetLast.mockResolvedValue(campaignPush('c1', 'push-2'));
      const first = renderHook(() => usePushNotificationDeepLink());
      await settle();
      tap(campaignPush('c1', 'push-2'));
      first.unmount();
      renderHook(() => usePushNotificationDeepLink());
      await settle();
      expect(mockReport).toHaveBeenCalledTimes(1);
      tap(campaignPush('c1', 'push-3'));
      expect(mockReport).toHaveBeenCalledTimes(2);
    });

    it('tells every tap of a push that does not say which it is', () => {
      renderHook(() => usePushNotificationDeepLink());
      tap(campaignPush('c1'));
      tap(campaignPush('c1'));
      expect(mockReport).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['an ordinary push', response('/earn')],
      ['something that is no campaign', campaignPush(42, 'push-4')],
      ['a push with no data', { notification: { request: { content: { data: null } } } }],
      ['a push with no request', { notification: {} }],
      ['a response with no push', {}],
    ])('reports nothing for %s', (_what, pushed) => {
      renderHook(() => usePushNotificationDeepLink());
      expect(() => tap(pushed)).not.toThrow();
      expect(mockReport).not.toHaveBeenCalled();
    });
  });

  it('ignores a cold start with no pending response', async () => {
    mockGetLast.mockResolvedValue(null);
    renderHook(() => usePushNotificationDeepLink());
    await Promise.resolve();
    await Promise.resolve();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('swallows a cold-start lookup failure', async () => {
    mockGetLast.mockRejectedValue(new Error('boom'));
    renderHook(() => usePushNotificationDeepLink());
    await Promise.resolve();
    await Promise.resolve();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('is a no-op on the web target', () => {
    const original = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    try {
      renderHook(() => usePushNotificationDeepLink());
      expect(mockAddListener).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(Platform, 'OS', { value: original, configurable: true });
    }
  });

  it('degrades silently when the native module throws on access', () => {
    mockAddListener.mockImplementation(() => {
      throw new Error('no native module');
    });
    expect(() => renderHook(() => usePushNotificationDeepLink())).not.toThrow();
  });
});

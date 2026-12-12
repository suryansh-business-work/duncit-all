import { act, renderHook, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { MobileStudioAppsDocument } from '@/graphql/studio-apps';
import { isStudioAppBuild, useStudioAppPromo } from '@/hooks/useStudioAppPromo';
import { graphqlRequest } from '@/services/graphql.client';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
// The build's Expo config: a studio app build carries `extra.studioApp`.
const mockExpoConfig: { extra?: Record<string, unknown> } = {};
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return mockExpoConfig;
    },
  },
}));

const request = jest.mocked(graphqlRequest);
const PLAY = 'https://play.google.com/store/apps/details?id=com.duncit.gigs';
const APPS = {
  studioApps: [
    { studio: 'gig', name: 'Gig Jobs', mode: null, play_store_url: PLAY, app_store_url: null },
    {
      studio: 'club',
      name: 'Club Admin Studio',
      mode: 'CLUB',
      play_store_url: null,
      app_store_url: null,
    },
  ],
};

beforeEach(() => {
  request.mockReset();
  delete mockExpoConfig.extra;
  jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
});

afterEach(() => jest.restoreAllMocks());

describe('isStudioAppBuild', () => {
  it('is true only when the build names its studio', () => {
    expect(isStudioAppBuild()).toBe(false);
    mockExpoConfig.extra = { truecaller: {} };
    expect(isStudioAppBuild()).toBe(false);
    mockExpoConfig.extra = { studioApp: 'gig' };
    expect(isStudioAppBuild()).toBe(true);
  });
});

describe('useStudioAppPromo', () => {
  it('reads the apps once and gives the card for the target, nothing before the answer', async () => {
    request.mockResolvedValue(APPS);
    const { result, rerender } = renderHook(() => useStudioAppPromo({ studio: 'gig' }));
    expect(result.current).toBeNull();

    await waitFor(() => expect(result.current).not.toBeNull());
    expect(result.current).toEqual({
      studio: 'gig',
      name: 'Gig Jobs',
      aboutKey: 'studioMenu.getApp.gig',
      links: [{ store: 'PLAY', url: PLAY, labelKey: 'studioMenu.getApp.googlePlay' }],
    });
    rerender({});
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith(MobileStudioAppsDocument);
  });

  it('gives nothing for an app on no store yet', async () => {
    request.mockResolvedValue(APPS);
    const { result } = renderHook(() => useStudioAppPromo({ mode: 'CLUB' }));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    await act(async () => undefined);
    expect(result.current).toBeNull();
  });

  it('asks nothing and gives nothing inside a studio app build', async () => {
    mockExpoConfig.extra = { studioApp: 'gig' };
    const { result } = renderHook(() => useStudioAppPromo({ studio: 'gig' }));
    await act(async () => undefined);
    expect(request).not.toHaveBeenCalled();
    expect(result.current).toBeNull();
  });

  it('logs a failure and gives nothing', async () => {
    const error = new Error('offline');
    request.mockRejectedValue(error);
    const { result } = renderHook(() => useStudioAppPromo({ studio: 'gig' }));
    await waitFor(() =>
      expect(logs.mobileApp.error).toHaveBeenCalledWith('studio-apps', 'promo', { error }),
    );
    expect(result.current).toBeNull();
  });

  it('does not touch a screen that was left before the answer', async () => {
    let answer: (data: unknown) => void = () => undefined;
    request.mockReturnValue(new Promise((resolve) => (answer = resolve)) as never);
    const { result, unmount } = renderHook(() => useStudioAppPromo({ studio: 'gig' }));
    unmount();
    await act(async () => answer(APPS));
    expect(result.current).toBeNull();
  });
});

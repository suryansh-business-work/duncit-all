import { act, renderHook, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { MobileBrandSocialLinksDocument } from '@/graphql/brand-social';
import { useBrandSocialLinks } from '@/hooks/useBrandSocialLinks';
import { graphqlRequest } from '@/services/graphql.client';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const request = jest.mocked(graphqlRequest);

beforeEach(() => {
  request.mockReset();
  jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
});

afterEach(() => jest.restoreAllMocks());

describe('useBrandSocialLinks', () => {
  it('asks without a token and keeps known, valid links in display order', async () => {
    request.mockResolvedValue({
      brandSocialLinks: [
        { platform: 'X', url: 'https://x.com/duncit', tooltip: '' },
        { platform: 'MYSPACE', url: 'https://myspace.com/duncit', tooltip: '' },
        { platform: 'INSTAGRAM', url: 'https://www.instagram.com/duncit', tooltip: 'Reels' },
        { platform: 'YOUTUBE', url: 'https://example.com/not-youtube', tooltip: '' },
      ],
    });
    const { result } = renderHook(() => useBrandSocialLinks());
    expect(result.current).toEqual({ links: [], loading: true });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(request).toHaveBeenCalledWith(MobileBrandSocialLinksDocument);
    expect(result.current.links).toEqual([
      { platform: 'INSTAGRAM', url: 'https://www.instagram.com/duncit', tooltip: 'Reels' },
      { platform: 'X', url: 'https://x.com/duncit', tooltip: '' },
    ]);
  });

  it('logs a failure and settles on no links', async () => {
    const error = new Error('offline');
    request.mockRejectedValue(error);
    const { result } = renderHook(() => useBrandSocialLinks());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.links).toEqual([]);
    expect(logs.mobileApp.error).toHaveBeenCalledWith('brand-social', 'links', { error });
  });

  it('does not touch a screen that was left before the answer', async () => {
    let answer: (data: unknown) => void = () => undefined;
    request.mockReturnValue(new Promise((resolve) => (answer = resolve)) as never);
    const { result, unmount } = renderHook(() => useBrandSocialLinks());
    unmount();
    await act(async () =>
      answer({ brandSocialLinks: [{ platform: 'X', url: 'https://x.com/d', tooltip: '' }] }),
    );
    expect(result.current).toEqual({ links: [], loading: true });
  });

  it('logs but does not touch a screen that was left before a failure', async () => {
    let fail: (error: unknown) => void = () => undefined;
    request.mockReturnValue(new Promise((_resolve, reject) => (fail = reject)) as never);
    const { result, unmount } = renderHook(() => useBrandSocialLinks());
    unmount();
    await act(async () => fail(new Error('late')));
    expect(logs.mobileApp.error).toHaveBeenCalledTimes(1);
    expect(result.current).toEqual({ links: [], loading: true });
  });
});

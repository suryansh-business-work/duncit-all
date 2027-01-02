import { act, renderHook, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { SplashOverlay } from '@/components/SplashOverlay';
import { useSplashSource } from '@/components/SplashOverlay/useSplashSource';
import { renderWithProviders } from '@/utils/test-utils';
import { STUDIO_VARIANTS, type StudioVariant } from '@/studio/variant/studioVariants';

import { LAUNCH_MARKS, useStudioSplashStore } from '../useSplashSource';

let mockStudio: StudioVariant = STUDIO_VARIANTS.venue;
const mockRequest = jest.fn();
jest.mock('@studio/variant/currentStudio', () => ({ currentStudio: () => mockStudio }));
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));

const NONE = {
  splash_url: '',
  splash_type: 'IMAGE',
  splash_fold_url: '',
  splash_fold_type: 'IMAGE',
};
const ART = {
  splash_url: 'https://cdn.duncit.com/splash/host.jpg',
  splash_type: 'IMAGE',
  splash_fold_url: 'https://cdn.duncit.com/splash/host-fold.mp4',
  splash_fold_type: 'VIDEO',
};

async function readSource() {
  const { result } = renderHook(useSplashSource);
  await act(async () => {});
  return result.current;
}

let warn: jest.SpyInstance;
beforeEach(() => {
  mockRequest.mockReset();
  mockStudio = STUDIO_VARIANTS.venue;
  useStudioSplashStore.getState().reset();
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

describe('a studio app’s splash source', () => {
  it('asks for this app’s splash and answers with it, over the app’s own mark', async () => {
    mockStudio = STUDIO_VARIANTS.host;
    mockRequest.mockResolvedValue({ studioSplash: ART });
    await expect(readSource()).resolves.toEqual({
      answered: true,
      failed: false,
      phone: { url: ART.splash_url, type: 'IMAGE' },
      fold: { url: ART.splash_fold_url, type: 'VIDEO' },
      launch: LAUNCH_MARKS.host,
      launchSize: 200,
      brandLogo: false,
    });
    expect(mockRequest).toHaveBeenCalledWith(expect.anything(), { app: 'HOST' });
    expect(warn).not.toHaveBeenCalled();
  });

  it('is still waiting, with nothing to draw, until the server answers', () => {
    mockRequest.mockReturnValue(new Promise(() => undefined));
    const { result } = renderHook(useSplashSource);
    expect(result.current).toMatchObject({
      answered: false,
      failed: false,
      phone: { url: undefined, type: undefined },
      launch: LAUNCH_MARKS.venue,
    });
  });

  it('says it failed and logs it when the server does not know the query', async () => {
    const error = new Error('Cannot query field "studioSplash"');
    mockRequest.mockRejectedValue(error);
    await expect(readSource()).resolves.toMatchObject({ answered: false, failed: true });
    expect(warn).toHaveBeenCalledWith('studio-splash', 'studioSplash', { error });
  });
});

describe('the splash inside a studio app', () => {
  it('keeps the app’s own mark, never the admin logo, when no splash is set', async () => {
    mockStudio = STUDIO_VARIANTS.club;
    mockRequest.mockResolvedValue({ studioSplash: NONE });
    const view = renderWithProviders(<SplashOverlay ready={false} />);
    await act(async () => {});
    const mark = screen.getByTestId('splash-launch-logo', { includeHiddenElements: true });
    expect(mark.props.source).toBe(LAUNCH_MARKS.club);
    expect(mark.props.style).toMatchObject({ width: 200, height: 200 });
    expect(screen.queryByTestId('splash-image', { includeHiddenElements: true })).toBeNull();
    view.unmount();
  });

  it('draws this app’s own art', async () => {
    mockRequest.mockResolvedValue({ studioSplash: { ...NONE, splash_url: ART.splash_url } });
    const view = renderWithProviders(<SplashOverlay ready={false} />);
    await act(async () => {});
    expect(screen.getByTestId('splash-image', { includeHiddenElements: true })).toBeTruthy();
    view.unmount();
  });
});

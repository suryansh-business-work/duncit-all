import { act, renderHook, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { AuthTopEntry } from '@/components/AuthTopEntry';
import { useAuthHeroMedia } from '@/components/AuthBackground/useAuthHeroMedia';
import { useIntroSlides } from '@/screens/IntroScreen/useIntroSlides';
import { useAuthStore } from '@/stores/auth.store';
import { renderWithProviders } from '@/utils/test-utils';
import { BUNDLED_BACKGROUND, BUNDLED_SLIDES, STUDIO_BUILD_APP } from '@studio/login/loginSlides';
import { STUDIO_VARIANTS, type StudioVariant } from '@/studio/variant/studioVariants';

import { useLoginBackgroundStore } from '../useAuthHeroMedia';
import { useIntroSlidesStore } from '../useIntroSlides';

let mockStudio: StudioVariant = STUDIO_VARIANTS.venue;
const mockRequest = jest.fn();
jest.mock('@studio/variant/currentStudio', () => ({ currentStudio: () => mockStudio }));
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
// The pairing entry navigates; its own suite covers it.
jest.mock('@studio/venueSmart/device/DeviceEntry', () => {
  const { Text } = jest.requireActual('react-native');
  return { DeviceEntry: () => <Text>device-entry</Text> };
});

const OFF = {
  login_background_image_enabled: false,
  login_background_image_url: '',
  login_background_video_enabled: false,
  login_background_video_url: '',
};
const ADMIN = ['https://cdn.duncit.com/login/a.jpg', 'https://cdn.duncit.com/login/b.jpg'];

type Doc = { definitions: { name?: { value: string } }[] };
/** Answers each query by its name; an Error is a refusal. */
const serve = (slides: string[] | Error, background: object | Error) =>
  mockRequest.mockImplementation(async (document: Doc) => {
    const answer =
      document.definitions[0]?.name?.value === 'StudioAppLoginSlides' ? slides : background;
    if (answer instanceof Error) throw answer;
    return answer === slides
      ? { studioLoginSlides: { image_urls: slides } }
      : { studioLoginBackground: background };
  });

async function read<T>(hook: () => T): Promise<T> {
  const { result } = renderHook(hook);
  await act(async () => {});
  return result.current;
}

let warn: jest.SpyInstance;
beforeEach(() => {
  mockRequest.mockReset();
  mockStudio = STUDIO_VARIANTS.venue;
  useIntroSlidesStore.getState().reset();
  useLoginBackgroundStore.getState().reset();
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

describe('Getting started pictures', () => {
  it('asks for this app’s pictures and shows the shipped ones when Admin set none', async () => {
    serve([], OFF);
    expect(await read(useIntroSlides)).toEqual(BUNDLED_SLIDES.venue);
    expect(mockRequest).toHaveBeenCalledWith(expect.anything(), { app: 'VENUE' });
    expect(warn).not.toHaveBeenCalled();
  });

  it('shows Admin’s pictures, in order', async () => {
    mockStudio = STUDIO_VARIANTS.club;
    serve(ADMIN, OFF);
    expect(await read(useIntroSlides)).toEqual(ADMIN.map((uri) => ({ uri })));
    expect(mockRequest).toHaveBeenCalledWith(expect.anything(), { app: 'CLUB' });
  });

  it('keeps the shipped pictures and logs it when the server cannot answer', async () => {
    const error = new Error('Cannot query field "studioLoginSlides"');
    mockStudio = STUDIO_VARIANTS.gig;
    serve(error, OFF);
    expect(await read(useIntroSlides)).toEqual(BUNDLED_SLIDES.gig);
    expect(warn).toHaveBeenCalledWith('studio-login', 'studioLoginSlides', { error });
  });

  it('names every studio app the way the server does, each with three shipped pictures', () => {
    expect(STUDIO_BUILD_APP).toEqual({
      venue: 'VENUE',
      host: 'HOST',
      club: 'CLUB',
      brand: 'BRAND',
      gig: 'GIG',
    });
    for (const slides of Object.values(BUNDLED_SLIDES)) expect(slides).toHaveLength(3);
  });
});

describe('login background', () => {
  it('is this app’s own image and video from Admin', async () => {
    mockStudio = STUDIO_VARIANTS.host;
    serve([], {
      login_background_image_enabled: true,
      login_background_image_url: 'https://cdn.duncit.com/host.jpg',
      login_background_video_enabled: true,
      login_background_video_url: 'https://cdn.duncit.com/host.mp4',
    });
    expect(await read(useAuthHeroMedia)).toEqual({
      videoUrl: 'https://cdn.duncit.com/host.mp4',
      picture: { uri: 'https://cdn.duncit.com/host.jpg' },
      hasHero: true,
    });
    expect(mockRequest).toHaveBeenCalledWith(expect.anything(), { app: 'HOST' });
  });

  it('is the photo this app ships with while Admin has switched neither on', async () => {
    mockStudio = STUDIO_VARIANTS.brand;
    serve(ADMIN, OFF);
    expect(await read(useAuthHeroMedia)).toEqual({
      videoUrl: '',
      picture: BUNDLED_BACKGROUND.brand,
      hasHero: true,
    });
  });

  it('falls back to the shipped picture, and logs it, on a server without the field', async () => {
    const error = new Error('Cannot query field "studioLoginBackground"');
    serve([], error);
    expect(await read(useAuthHeroMedia)).toEqual({
      videoUrl: '',
      picture: BUNDLED_BACKGROUND.venue,
      hasHero: true,
    });
    expect(warn).toHaveBeenCalledWith('studio-login', 'studioLoginBackground', { error });
  });
});

describe('across the top of the sign-in screens', () => {
  it('offers "Use as a venue device" in Venue Studio only', () => {
    const { unmount } = renderWithProviders(<AuthTopEntry />);
    expect(screen.getByText('device-entry')).toBeTruthy();
    unmount();
    mockStudio = STUDIO_VARIANTS.host;
    renderWithProviders(<AuthTopEntry />);
    expect(screen.queryByText('device-entry')).toBeNull();
  });

  it('offers it to nobody signed in: their application page is no sign-in screen', () => {
    useAuthStore.setState({ token: 'tok' });
    renderWithProviders(<AuthTopEntry />);
    expect(screen.queryByText('device-entry')).toBeNull();
    useAuthStore.setState({ token: null });
  });
});

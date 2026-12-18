import { act, fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { logs } from '@duncit/logs';

import * as AuthBackgroundModule from '@/components/AuthBackground';
import { AuthBackground as MemberAuthBackground } from '@/components/AuthBackground/AuthBackground';
import { renderWithProviders } from '@/utils/test-utils';
import { STUDIO_VARIANTS, type StudioVariant } from '@studio/variant/studioVariants';

import { LoginSlider, SLIDE_MS } from '../LoginSlider';
import { BUNDLED_SLIDES, STUDIO_BUILD_APP } from '../loginSlides';
import { useLoginSlidesStore } from '../useLoginSlides';

let mockStudio: StudioVariant = STUDIO_VARIANTS.venue;
let mockReduceMotion = false;
const mockRequest = jest.fn();

jest.mock('@studio/variant/currentStudio', () => ({ currentStudio: () => mockStudio }));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduceMotion }));
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
// The pairing entry navigates; its own suite covers it.
jest.mock('@studio/venueSmart/device/DeviceEntry', () => {
  const { Text } = jest.requireActual('react-native');
  return { DeviceEntry: () => <Text>device-entry</Text> };
});

const ADMIN = ['https://cdn.duncit.com/login/a.jpg', 'https://cdn.duncit.com/login/b.jpg'];
const answer = (image_urls: string[]) => ({ studioLoginSlides: { image_urls } });

const renderSlider = async () => {
  renderWithProviders(
    <LoginSlider room={200}>
      <Text>Welcome back!</Text>
    </LoginSlider>,
  );
  // Let the slides request settle.
  await act(async () => {});
};

const shownSlide = () =>
  screen.getAllByTestId(/^login-slide-/).findIndex((img) => {
    const style = [img.props.style].flat(Infinity) as { opacity?: number }[];
    return style.some((s) => s?.opacity === 1);
  });
const dotsLabel = () => screen.getByTestId('login-slider-dots').props['aria-label'];

beforeEach(() => {
  jest.useFakeTimers();
  mockRequest.mockReset();
  mockStudio = STUDIO_VARIANTS.venue;
  mockReduceMotion = false;
  useLoginSlidesStore.getState().reset();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('LoginSlider pictures', () => {
  it('asks the server for this app’s pictures and shows the shipped ones when Admin set none', async () => {
    mockRequest.mockResolvedValue(answer([]));
    await renderSlider();
    expect(mockRequest).toHaveBeenCalledWith(expect.anything(), { app: 'VENUE' });
    const slides = screen.getAllByTestId(/^login-slide-/);
    expect(slides.map((img) => img.props.source)).toEqual(BUNDLED_SLIDES.venue);
    expect(screen.getByText('Welcome back!')).toBeTruthy();
  });

  it('shows Admin’s pictures, in order, once they arrive', async () => {
    mockStudio = STUDIO_VARIANTS.club;
    mockRequest.mockResolvedValue(answer(ADMIN));
    await renderSlider();
    expect(mockRequest).toHaveBeenCalledWith(expect.anything(), { app: 'CLUB' });
    expect(screen.getAllByTestId(/^login-slide-/).map((img) => img.props.source)).toEqual(
      ADMIN.map((uri) => ({ uri })),
    );
  });

  it('keeps the shipped pictures and logs it when the server cannot answer', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    const error = new Error('Cannot query field "studioLoginSlides"');
    mockStudio = STUDIO_VARIANTS.gig;
    mockRequest.mockRejectedValue(error);
    await renderSlider();
    expect(screen.getAllByTestId(/^login-slide-/).map((img) => img.props.source)).toEqual(
      BUNDLED_SLIDES.gig,
    );
    expect(warn).toHaveBeenCalledWith('studio-login', 'studioLoginSlides', { error });
    warn.mockRestore();
  });

  it('names every studio app the way the server does', () => {
    expect(STUDIO_BUILD_APP).toEqual({
      venue: 'VENUE',
      host: 'HOST',
      club: 'CLUB',
      brand: 'BRAND',
      gig: 'GIG',
    });
    Object.values(BUNDLED_SLIDES).forEach((slides) => expect(slides).toHaveLength(3));
  });
});

describe('LoginSlider device pairing entry', () => {
  it('offers "Use as a venue device" in Venue Studio', async () => {
    mockRequest.mockResolvedValue(answer([]));
    await renderSlider();
    expect(screen.getByText('device-entry')).toBeTruthy();
  });

  it('leaves it out of the other studio apps', async () => {
    mockStudio = STUDIO_VARIANTS.host;
    mockRequest.mockResolvedValue(answer([]));
    await renderSlider();
    expect(screen.queryByText('device-entry')).toBeNull();
  });
});

describe('LoginSlider motion', () => {
  it('moves to the next picture every few seconds and wraps round', async () => {
    mockRequest.mockResolvedValue(answer([]));
    await renderSlider();
    expect(shownSlide()).toBe(0);
    expect(dotsLabel()).toBe('Picture 1 of 3');
    act(() => jest.advanceTimersByTime(SLIDE_MS));
    expect(shownSlide()).toBe(1);
    expect(dotsLabel()).toBe('Picture 2 of 3');
    act(() => jest.advanceTimersByTime(SLIDE_MS * 2));
    expect(shownSlide()).toBe(0);
  });

  it('stops on Pause and starts again on Play, saying which it will do', async () => {
    mockRequest.mockResolvedValue(answer([]));
    await renderSlider();
    const button = screen.getByTestId('login-slider-pause');
    expect(button.props['aria-label']).toBe('Pause the pictures');
    fireEvent.press(button);
    expect(screen.getByTestId('login-slider-pause').props['aria-label']).toBe('Play the pictures');
    expect(screen.getByTestId('login-slider-pause').props['aria-pressed']).toBe(true);
    act(() => jest.advanceTimersByTime(SLIDE_MS * 3));
    expect(shownSlide()).toBe(0);
    fireEvent.press(screen.getByTestId('login-slider-pause'));
    act(() => jest.advanceTimersByTime(SLIDE_MS));
    expect(shownSlide()).toBe(1);
  });

  it('never moves on a device set to Reduce Motion, and needs no pause there', async () => {
    mockReduceMotion = true;
    mockRequest.mockResolvedValue(answer([]));
    await renderSlider();
    expect(screen.queryByTestId('login-slider-pause')).toBeNull();
    act(() => jest.advanceTimersByTime(SLIDE_MS * 2));
    expect(shownSlide()).toBe(0);
    expect(dotsLabel()).toBe('Picture 1 of 3');
  });

  it('holds a single picture still, with no dots or pause', async () => {
    mockRequest.mockResolvedValue(answer([ADMIN[0] as string]));
    await renderSlider();
    expect(screen.getAllByTestId(/^login-slide-/)).toHaveLength(1);
    expect(screen.queryByTestId('login-slider-dots')).toBeNull();
    expect(screen.queryByTestId('login-slider-pause')).toBeNull();
  });
});

describe('@/components/AuthBackground in a studio app', () => {
  it('is the slider, with the member backdrop and the hero layout always on', () => {
    expect(AuthBackgroundModule.AuthHero).toBe(LoginSlider);
    expect(AuthBackgroundModule.AuthBackground).toBe(MemberAuthBackground);
    expect(AuthBackgroundModule.useAuthHeroMedia()).toEqual({
      videoUrl: '',
      imageUrl: '',
      hasHero: true,
    });
  });
});

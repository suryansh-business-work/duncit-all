import { useState } from 'react';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { useVideoPlayer } from 'expo-video';
import { logs } from '@duncit/logs';
import {
  DEFAULT_TUTORIAL_OPTIONS,
  type CaptionChoice,
  type TutorialLanguageCode,
} from '@duncit/utils';

import { TutorialReel } from '@/components/tutorials/TutorialReel';
import { TutorialLanguage } from '@/generated/graphql/graphql';
import { MobileTutorialCaptionsDocument } from '@/graphql/tutorials';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';
import { fakePlayer, tutorialItem } from '@/utils/__mocks__/tutorial-fixture';

const mockEnterFullscreen = jest.fn();

// A VideoView with the full-screen handle the reel calls; the shared mock is a plain View.
jest.mock('expo-video', () => {
  const React = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    useVideoPlayer: jest.fn(),
    VideoView: React.forwardRef(function VideoView(props: object, ref: unknown) {
      React.useImperativeHandle(ref, () => ({ enterFullscreen: mockEnterFullscreen }));
      return React.createElement(View, props);
    }),
  };
});
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const request = graphqlRequest as jest.Mock;
const mockUsePlayer = useVideoPlayer as jest.Mock;
let player: ReturnType<typeof fakePlayer>;

const cue = (start_ms: number, end_ms: number, text: string) => ({ start_ms, end_ms, text });
const EN = { language: TutorialLanguage.En, cues: [cue(1000, 3000, 'Tap Join')] };
const HI = { language: TutorialLanguage.Hi, cues: [cue(1000, 3000, 'जॉइन दबाएँ')] };

beforeEach(() => {
  jest.clearAllMocks();
  player = fakePlayer();
  mockUsePlayer.mockImplementation((_source: string, setup?: (p: unknown) => void) => {
    setup?.(player);
    return player;
  });
  mockEnterFullscreen.mockResolvedValue(undefined);
});

/** The feed's shared settings, kept in state so a tap shows its effect. */
function Reel({
  id,
  isActive = true,
  initial = null,
  over = {},
  language = '',
}: Readonly<{
  id: string;
  isActive?: boolean;
  initial?: CaptionChoice | null;
  over?: Parameters<typeof tutorialItem>[0];
  language?: string;
}>) {
  const [captions, setCaptions] = useState<CaptionChoice | null>(initial);
  const [rate, setRate] = useState(1);
  const [audio, setAudio] = useState<TutorialLanguageCode | null>(null);
  return (
    <TutorialReel
      item={tutorialItem({ id, ...over })}
      options={DEFAULT_TUTORIAL_OPTIONS}
      topicLabel="Joining pods"
      width={390}
      height={600}
      isActive={isActive}
      soundOn={false}
      language={language}
      prefs={{
        captions,
        setCaptions,
        audio,
        setAudio,
        rate,
        setRate,
        textOpen: false,
        setTextOpen: jest.fn(),
      }}
      onToggleSound={jest.fn()}
      onLike={jest.fn()}
      onComment={jest.fn()}
      onShare={jest.fn()}
      onMore={jest.fn()}
      onStarted={jest.fn()}
      onWatched={jest.fn()}
    />
  );
}

async function open(id: string, tracks: unknown[], initial: CaptionChoice | null = null) {
  request.mockResolvedValue({ videoCaptions: tracks });
  const view = renderWithProviders(<Reel id={id} initial={initial} />);
  await act(async () => undefined);
  return view;
}

const at = (seconds: number) => act(() => player.emit('timeUpdate', { currentTime: seconds }));

describe('subtitles', () => {
  it('shows the line at the playhead in the UI language, and steps through English, Hindi and off', async () => {
    await open('s1', [HI, EN]);
    expect(request).toHaveBeenCalledWith(
      MobileTutorialCaptionsDocument,
      { owner_id: 's1' },
      { auth: true },
    );
    const cc = () => screen.getByTestId('tutorial-captions-s1');
    expect(cc()).toHaveProp('aria-label', 'Subtitles: English');
    expect(cc()).toHaveProp('aria-pressed', true);
    expect(screen.getByTestId('tutorial-subtitle-s1')).toHaveProp(
      'accessibilityLiveRegion',
      'polite',
    );
    await at(1.5);
    expect(screen.getByText('Tap Join')).toBeOnTheScreen();
    fireEvent.press(cc());
    expect(cc()).toHaveProp('aria-label', 'Subtitles: हिन्दी');
    expect(screen.getByText('जॉइन दबाएँ')).toBeOnTheScreen();
    fireEvent.press(cc());
    expect(cc()).toHaveProp('aria-label', 'Subtitles: Off');
    expect(cc()).toHaveProp('aria-pressed', false);
    expect(screen.queryByTestId('tutorial-subtitle-s1')).toBeNull();
    fireEvent.press(cc());
    expect(cc()).toHaveProp('aria-label', 'Subtitles: English');
  });

  it('shows nothing between lines', async () => {
    await open('s2', [EN]);
    await at(5);
    expect(screen.getByTestId('tutorial-subtitle-s2')).toBeOnTheScreen();
    expect(screen.queryByText('Tap Join')).toBeNull();
  });

  it('stays off by default when only another language is ready, and turns on with a tap', async () => {
    await open('s3', [HI]);
    expect(screen.getByTestId('tutorial-captions-s3')).toHaveProp('aria-label', 'Subtitles: Off');
    fireEvent.press(screen.getByTestId('tutorial-captions-s3'));
    expect(screen.getByTestId('tutorial-captions-s3')).toHaveProp(
      'aria-label',
      'Subtitles: हिन्दी',
    );
  });

  it('keeps the member choice of off', async () => {
    await open('s4', [EN], 'off');
    expect(screen.getByTestId('tutorial-captions-s4')).toHaveProp('aria-label', 'Subtitles: Off');
    expect(screen.queryByTestId('tutorial-subtitle-s4')).toBeNull();
  });

  it('offers no subtitles when no track has lines', async () => {
    await open('s5', [{ language: TutorialLanguage.En, cues: [] }]);
    expect(screen.queryByTestId('tutorial-captions-s5')).toBeNull();
    expect(screen.queryByTestId('tutorial-subtitle-s5')).toBeNull();
  });

  it('asks once per tutorial', async () => {
    const view = await open('s6', [EN]);
    view.unmount();
    renderWithProviders(<Reel id="s6" />);
    await act(async () => undefined);
    expect(request).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('tutorial-captions-s6')).toBeOnTheScreen();
  });

  it('logs a failed ask, plays on without subtitles, and asks again next time', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    request.mockRejectedValueOnce(new Error('down'));
    const view = renderWithProviders(<Reel id="s7" />);
    await act(async () => undefined);
    expect(warn).toHaveBeenCalledWith('tutorials', 'captions', { error: expect.any(Error) });
    expect(screen.queryByTestId('tutorial-captions-s7')).toBeNull();
    view.unmount();
    request.mockResolvedValue({ videoCaptions: [EN] });
    renderWithProviders(<Reel id="s7" />);
    await act(async () => undefined);
    expect(request).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('tutorial-captions-s7')).toBeOnTheScreen();
    warn.mockRestore();
  });

  it('asks only while on screen, and drops an answer that lands after it left', async () => {
    let answer: (value: unknown) => void = () => undefined;
    request.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const view = renderWithProviders(<Reel id="s8" isActive={false} />);
    await act(async () => undefined);
    expect(request).not.toHaveBeenCalled();
    view.rerender(<Reel id="s8" />);
    expect(request).toHaveBeenCalledTimes(1);
    view.rerender(<Reel id="s8" isActive={false} />);
    await act(async () => answer({ videoCaptions: [EN] }));
    expect(screen.queryByTestId('tutorial-captions-s8')).toBeNull();
  });
});

describe('the language it is heard in', () => {
  const HINDI = {
    language: TutorialLanguage.Hi,
    video_url: 'https://ik.imagekit.io/duncit/hi.mp4',
  };
  const audio = (id: string) => screen.getByTestId(`tutorial-audio-${id}`);

  async function openSpoken(id: string, tracks: unknown[], language = '') {
    request.mockResolvedValue({ videoCaptions: tracks });
    renderWithProviders(<Reel id={id} over={{ audio_versions: [HINDI] }} language={language} />);
    await act(async () => undefined);
  }

  it('changes while it plays, from the same second, and takes the subtitles along', async () => {
    await openSpoken('a1', [EN, HI]);
    expect(audio('a1')).toHaveProp('aria-label', 'Audio: English');
    player.currentTime = 12;
    await act(async () => fireEvent.press(audio('a1')));
    expect(player.replaceAsync).toHaveBeenCalledWith(expect.stringContaining('/hi.mp4'));
    expect(player.currentTime).toBe(12);
    expect(audio('a1')).toHaveProp('aria-label', 'Audio: Hindi');
    expect(screen.getByTestId('tutorial-captions-a1')).toHaveProp(
      'aria-label',
      'Subtitles: हिन्दी',
    );
    await act(async () => fireEvent.press(audio('a1')));
    expect(player.replaceAsync).toHaveBeenLastCalledWith(expect.stringContaining('/a.mp4'));
    expect(screen.getByTestId('tutorial-captions-a1')).toHaveProp(
      'aria-label',
      'Subtitles: English',
    );
  });

  it('leaves subtitles alone that are off or not made in that language', async () => {
    await openSpoken('a2', [EN]);
    await act(async () => fireEvent.press(audio('a2')));
    expect(screen.getByTestId('tutorial-captions-a2')).toHaveProp(
      'aria-label',
      'Subtitles: English',
    );
    fireEvent.press(screen.getByTestId('tutorial-captions-a2'));
    await act(async () => fireEvent.press(audio('a2')));
    expect(screen.getByTestId('tutorial-captions-a2')).toHaveProp('aria-label', 'Subtitles: Off');
  });

  it('opens in the language the feed is filtered to', async () => {
    await openSpoken('a3', [], 'hi');
    expect(audio('a3')).toHaveProp('aria-label', 'Audio: Hindi');
    expect(mockUsePlayer.mock.calls[0][0]).toContain('/hi.mp4');
  });

  it('is not offered when the video has one language', async () => {
    await open('a4', [EN]);
    expect(screen.queryByTestId('tutorial-audio-a4')).toBeNull();
  });
});

describe('speed, full screen and the loaded bar', () => {
  it('steps the speed for the player and says the speed', async () => {
    await open('p1', []);
    const speed = () => screen.getByTestId('tutorial-speed-p1');
    expect(speed()).toHaveProp('aria-label', 'Playback speed: 1×');
    expect(screen.getByText('1×')).toBeOnTheScreen();
    fireEvent.press(speed());
    expect(speed()).toHaveProp('aria-label', 'Playback speed: 1.25×');
    expect(player.playbackRate).toBe(1.25);
  });

  it('opens full screen with the system controls, and hands them back on the way out', async () => {
    await open('p2', []);
    expect(screen.getByTestId('tutorial-video-p2')).toHaveProp('nativeControls', false);
    await act(async () => fireEvent.press(screen.getByTestId('tutorial-fullscreen-p2')));
    expect(mockEnterFullscreen).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('tutorial-video-p2')).toHaveProp('nativeControls', true);
    act(() => screen.getByTestId('tutorial-video-p2').props.onFullscreenExit());
    expect(screen.getByTestId('tutorial-video-p2')).toHaveProp('nativeControls', false);
  });

  it('logs a refused full screen and keeps its own controls', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    mockEnterFullscreen.mockRejectedValueOnce(new Error('busy'));
    await open('p3', []);
    await act(async () => fireEvent.press(screen.getByTestId('tutorial-fullscreen-p3')));
    expect(warn).toHaveBeenCalledWith('tutorials', 'fullscreen', { error: expect.any(Error) });
    expect(screen.getByTestId('tutorial-video-p3')).toHaveProp('nativeControls', false);
    warn.mockRestore();
  });

  it('draws how far the video has loaded', async () => {
    await open('p4', []);
    player.duration = 100;
    act(() => player.emit('timeUpdate', { currentTime: 10, bufferedPosition: 50 }));
    expect(screen.getByTestId('app-slider-buffered')).toHaveStyle({ width: '50%' });
  });
});

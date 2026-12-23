import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import LearningPlayer from './LearningPlayer';
import { LEARNING_LOGGER } from './learning';
import type { PartnerLearning } from './queries';
import { partnerUser, renderWithProviders } from '../../__tests__/render';
import { scriptedLink, type ScriptedAnswer } from '../../__tests__/groupC-link';

const LEARNING: PartnerLearning = {
  id: 'l1',
  title: 'Set your venue timings',
  description: 'Open hours, breaks and holidays.',
  language: 'en',
  video_url: 'https://cdn.test/l1-en.mp4',
  thumbnail_url: 'https://cdn.test/l1.jpg',
  duration_sec: 120,
  watched_by_me: false,
  audio_versions: [{ language: 'hi', video_url: 'https://cdn.test/l1-hi.mp4' }],
};

const TRACKS = {
  videoCaptions: [
    {
      __typename: 'VideoCaptionTrack',
      language: 'en',
      cues: [{ __typename: 'VideoCaptionCue', start_ms: 1000, end_ms: 4000, text: 'Open the Venue Studio' }],
    },
    {
      __typename: 'VideoCaptionTrack',
      language: 'hi',
      cues: [{ __typename: 'VideoCaptionCue', start_ms: 1000, end_ms: 4000, text: 'वेन्यू स्टूडियो खोलें' }],
    },
  ],
};

interface Callbacks {
  onNext?: () => void;
  onPlay: ReturnType<typeof vi.fn>;
  onTime: ReturnType<typeof vi.fn>;
  onEnded: ReturnType<typeof vi.fn>;
}

const mount = (learning: PartnerLearning = LEARNING, captions: ScriptedAnswer = TRACKS, over: Partial<Callbacks> = {}) => {
  const callbacks: Callbacks = { onPlay: vi.fn(), onTime: vi.fn(), onEnded: vi.fn(), ...over };
  renderWithProviders(<LearningPlayer learning={learning} autoPlay={false} {...callbacks} />, {
    user: partnerUser(),
    link: scriptedLink({ PartnerLearningCaptions: captions }),
  });
  return callbacks;
};

const videoEl = () => {
  const video = screen.getByTestId('learning-player').querySelector('video');
  if (!video) throw new Error('the player has no video');
  return video;
};

const setReadOnly = (video: HTMLVideoElement, name: 'duration' | 'paused', value: number | boolean) =>
  Object.defineProperty(video, name, { configurable: true, value });

let play: MockInstance<HTMLMediaElement['play']>;
let pause: MockInstance<HTMLMediaElement['pause']>;
let load: MockInstance<HTMLMediaElement['load']>;

beforeEach(() => {
  play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
  pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('LearningPlayer — playing', () => {
  it('names the video for screen readers and shows its title, description and poster', () => {
    mount();

    expect(screen.getByRole('toolbar', { name: 'Learning video: Set your venue timings' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Set your venue timings' })).toBeTruthy();
    expect(screen.getByText('Open hours, breaks and holidays.')).toBeTruthy();
    expect(videoEl().getAttribute('poster')).toBe('https://cdn.test/l1.jpg');
  });

  it('leaves the description out when there is none', () => {
    mount({ ...LEARNING, description: '' });

    expect(screen.queryByText('Open hours, breaks and holidays.')).toBeNull();
  });

  it('plays, shows Pause while playing, and pauses again', () => {
    const { onPlay } = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(play).toHaveBeenCalledTimes(1);

    const video = videoEl();
    fireEvent.play(video);
    expect(onPlay).toHaveBeenCalledTimes(1);
    setReadOnly(video, 'paused', false);
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(pause).toHaveBeenCalledTimes(1);

    fireEvent.pause(video);
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
  });

  it('still answers the Play button when the browser refuses to start', async () => {
    play.mockImplementation(() => Promise.reject(new DOMException('Autoplay refused', 'NotAllowedError')));
    mount();

    fireEvent.click(screen.getByRole('button', { name: 'Play' }));

    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
  });

  it('reports the playhead and the end of the video', () => {
    const { onTime, onEnded } = mount();
    const video = videoEl();
    setReadOnly(video, 'duration', 120);
    fireEvent.loadedMetadata(video);
    video.currentTime = 30;
    fireEvent.timeUpdate(video);

    expect(onTime).toHaveBeenCalledWith(30, 120);
    expect(screen.getByText('0:30 of 2:00')).toBeTruthy();

    fireEvent.ended(video);
    expect(onEnded).toHaveBeenCalledTimes(1);
  });

  it('keeps the seek bar idle until the length is known, then seeks within it', () => {
    mount();
    const bar = screen.getByRole('slider', { name: 'Position in the video' });
    expect(bar).toHaveProperty('disabled', true);

    const video = videoEl();
    setReadOnly(video, 'duration', Number.NaN);
    fireEvent.loadedMetadata(video);
    expect(screen.getByText('0:00 of 0:00')).toBeTruthy();

    setReadOnly(video, 'duration', 120);
    fireEvent.loadedMetadata(video);
    fireEvent.change(screen.getByRole('slider', { name: 'Position in the video' }), { target: { value: 45 } });

    expect(video.currentTime).toBe(45);
    expect(screen.getByText('0:45 of 2:00')).toBeTruthy();
  });

  it('says when the video cannot be played, and loads it again on Play', () => {
    mount();
    fireEvent.error(videoEl());

    expect(screen.getByText("This video couldn't be played.")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));

    expect(load).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("This video couldn't be played.")).toBeNull();
  });

  it('turns Next off on the last video and moves on when there is one', () => {
    const onNext = vi.fn();
    mount(LEARNING, TRACKS, { onNext });
    fireEvent.click(screen.getByRole('button', { name: 'Next video' }));
    expect(onNext).toHaveBeenCalledTimes(1);

    cleanup();
    mount();
    expect(screen.getByRole('button', { name: 'Next video' })).toHaveProperty('disabled', true);
  });
});

describe('LearningPlayer — language, subtitles and speed', () => {
  it('switches the audio to Hindi at the same second, carrying on playing', () => {
    mount();
    const video = videoEl();
    video.currentTime = 42;
    setReadOnly(video, 'paused', false);

    fireEvent.click(screen.getByRole('button', { name: 'Audio: English' }));

    expect(video.getAttribute('src')).toBe('https://cdn.test/l1-hi.mp4');
    expect(screen.getByRole('button', { name: 'Audio: Hindi' })).toBeTruthy();
    video.currentTime = 0;
    setReadOnly(video, 'duration', 120);
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(42);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('switches the audio while paused without starting it', () => {
    mount();
    const video = videoEl();
    video.currentTime = 10;

    fireEvent.click(screen.getByRole('button', { name: 'Audio: English' }));
    fireEvent.loadedMetadata(video);

    expect(video.currentTime).toBe(10);
    expect(play).not.toHaveBeenCalled();
  });

  it('offers no audio switch for a video heard in one language', () => {
    mount({ ...LEARNING, audio_versions: [] });

    expect(screen.queryByRole('button', { name: /^Audio:/ })).toBeNull();
  });

  it('shows the subtitle line at the playhead and cycles English, Hindi, off', async () => {
    mount();
    const video = videoEl();
    video.currentTime = 2;
    fireEvent.timeUpdate(video);

    const cc = await screen.findByRole('button', { name: 'Subtitles: English' });
    expect(cc.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('learning-caption').textContent).toBe('Open the Venue Studio');

    fireEvent.click(cc);
    expect(screen.getByTestId('learning-caption').textContent).toBe('वेन्यू स्टूडियो खोलें');

    fireEvent.click(screen.getByRole('button', { name: 'Subtitles: हिन्दी' }));
    expect(screen.queryByTestId('learning-caption')).toBeNull();
    expect(screen.getByRole('button', { name: 'Subtitles: Off' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('offers no subtitles button while the video has none, and logs subtitles that fail to load', async () => {
    const warn = vi.spyOn(LEARNING_LOGGER, 'warn');
    mount(LEARNING, new Error('Captions down'));

    await waitFor(() => expect(warn).toHaveBeenCalledWith('LearningPage', 'captions', { message: expect.stringContaining('Captions down') }));
    expect(screen.queryByRole('button', { name: /^Subtitles/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
  });

  it('sets the speed from the menu', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Playback speed: 1×' }));
    const menu = screen.getByRole('menu');
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['0.5×', '0.75×', '1×', '1.25×', '1.5×', '2×']);

    fireEvent.click(within(menu).getByRole('menuitem', { name: '1.5×' }));

    expect(videoEl().playbackRate).toBe(1.5);
    expect(videoEl().defaultPlaybackRate).toBe(1.5);
    expect(screen.getByRole('button', { name: 'Playback speed: 1.5×' })).toBeTruthy();
  });

  it('closes the speed menu without a change', async () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Playback speed: 1×' }));
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });

    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(videoEl().playbackRate).toBe(1);
  });
});

describe('LearningPlayer — keyboard', () => {
  it('plays, seeks, restarts, changes speed and subtitles from the keys on the player', async () => {
    mount();
    const player = screen.getByTestId('learning-player');
    const video = videoEl();
    setReadOnly(video, 'duration', 120);
    fireEvent.loadedMetadata(video);
    await screen.findByRole('button', { name: 'Subtitles: English' });

    fireEvent.keyDown(player, { key: 'k' });
    expect(play).toHaveBeenCalledTimes(1);

    video.currentTime = 30;
    fireEvent.timeUpdate(video);
    fireEvent.keyDown(player, { key: 'ArrowRight' });
    expect(video.currentTime).toBe(35);
    fireEvent.keyDown(player, { key: 'j' });
    expect(video.currentTime).toBe(30);
    fireEvent.keyDown(player, { key: 'Home' });
    expect(video.currentTime).toBe(0);

    fireEvent.keyDown(player, { key: '>' });
    expect(video.playbackRate).toBe(1.25);
    fireEvent.keyDown(player, { key: '<' });
    expect(video.playbackRate).toBe(1);

    fireEvent.keyDown(player, { key: 'c' });
    expect(screen.getByRole('button', { name: 'Subtitles: हिन्दी' })).toBeTruthy();
  });
});

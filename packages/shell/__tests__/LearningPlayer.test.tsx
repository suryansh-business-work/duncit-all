/**
 * The shared Learning player (Partners app › Learning, the Learning console):
 * play / pause, the seek bar, Next, a failed video, the EN / HI audio switch at
 * the same second, subtitles, speed, the keyboard, and the chapter list.
 */
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import LearningPlayer from '../src/learning-player/LearningPlayer';
import { LEARNING_LOGGER } from '../src/learning-player/learning';
import type { LearningVideo } from '../src/learning-player/types';
import { playerVideo, renderWithLearningApollo, setReadOnly, type ScriptedAnswer } from './helpers/learningApollo';

const LEARNING: LearningVideo = {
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

const CHAPTERS = [
  { start_sec: 0, title: 'Open the studio' },
  { start_sec: 30, title: 'Set the hours' },
  { start_sec: 75, title: 'Save' },
];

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

interface Options {
  learning?: LearningVideo;
  captions?: ScriptedAnswer;
  onNext?: () => void;
  chaptersLabel?: string;
}

const mount = ({ learning = LEARNING, captions = TRACKS, onNext, chaptersLabel }: Options = {}) => {
  const callbacks = { onPlay: vi.fn(), onTime: vi.fn(), onEnded: vi.fn() };
  renderWithLearningApollo(
    <LearningPlayer learning={learning} autoPlay={false} onNext={onNext} chaptersLabel={chaptersLabel} {...callbacks} />,
    { LearningCaptions: captions },
  );
  return callbacks;
};

const videoEl = () => playerVideo(screen.getByTestId('learning-player'));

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
    mount({ learning: { ...LEARNING, description: '' } });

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

  it('still answers the Play button when the browser refuses to start, and logs it quietly', async () => {
    const debug = vi.spyOn(LEARNING_LOGGER, 'debug');
    play.mockImplementation(() => Promise.reject(new DOMException('Autoplay refused', 'NotAllowedError')));
    mount();

    fireEvent.click(screen.getByRole('button', { name: 'Play' }));

    await waitFor(() => expect(debug).toHaveBeenCalledWith('LearningPage', 'play', { message: expect.stringContaining('Autoplay refused') }));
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
    expect(screen.getByRole('slider', { name: 'Position in the video' })).toHaveProperty('disabled', true);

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
    mount({ onNext });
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
    mount({ learning: { ...LEARNING, audio_versions: [] } });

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
    mount({ captions: new Error('Captions down') });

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

describe('LearningPlayer — chapters', () => {
  it('lists each chapter with its start, marks the one playing and follows the playhead', () => {
    mount({ learning: { ...LEARNING, chapters: CHAPTERS }, chaptersLabel: 'Chapters' });
    const list = screen.getByRole('list', { name: 'Chapters' });
    const items = within(list).getAllByRole('button');

    expect(screen.getByRole('heading', { name: 'Chapters' })).toBeTruthy();
    expect(items.map((item) => item.textContent)).toEqual(['0:00Open the studio', '0:30Set the hours', '1:15Save']);
    expect(items[0]?.getAttribute('aria-current')).toBe('true');

    const video = videoEl();
    video.currentTime = 40;
    fireEvent.timeUpdate(video);

    expect(items[0]?.getAttribute('aria-current')).toBeNull();
    expect(items[1]?.getAttribute('aria-current')).toBe('true');
  });

  it('jumps to a chapter when it is clicked', () => {
    mount({ learning: { ...LEARNING, chapters: CHAPTERS }, chaptersLabel: 'Chapters' });
    const video = videoEl();
    setReadOnly(video, 'duration', 120);
    fireEvent.loadedMetadata(video);

    fireEvent.click(screen.getByRole('button', { name: /Save/ }));

    expect(video.currentTime).toBe(75);
    expect(screen.getByText('1:15 of 2:00')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Save/ }).getAttribute('aria-current')).toBe('true');
  });

  it('draws no chapter list without a heading for it, or for a video with no chapters', () => {
    mount({ learning: { ...LEARNING, chapters: CHAPTERS } });
    expect(screen.queryByRole('list', { name: 'Chapters' })).toBeNull();

    cleanup();
    mount({ learning: { ...LEARNING, chapters: null }, chaptersLabel: 'Chapters' });
    expect(screen.queryByRole('list', { name: 'Chapters' })).toBeNull();
  });
});

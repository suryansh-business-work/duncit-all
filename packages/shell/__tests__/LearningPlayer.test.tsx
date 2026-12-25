/**
 * The shared Learning player (Partners app › Learning, the Learning console) as
 * a viewer meets it: a click on the picture, the keys, resuming, the live EN /
 * HI switch at the same moment, subtitles, the transcript, chapters, a failed
 * video, what comes up next, Share and Download, and the floating mini player.
 */
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import LearningPlayer from '../src/learning-player/LearningPlayer';
import type { LearningVideo } from '../src/learning-player/types';
import { LEARNING_PREFS_KEY } from '../src/learning-player/learningPrefs';
import { CONTROLS_IDLE_MS } from '../src/learning-player/useLearningIdleControls';
import { playerVideo, renderWithLearningApollo, setReadOnly, type ScriptedAnswer } from './helpers/learningApollo';
import { learning, progress } from './helpers/learningPlayerHarness';

const ENGLISH_CHAPTERS = [
  { start_sec: 0, title: 'Open the studio' },
  { start_sec: 30, title: 'Set the hours' },
  { start_sec: 75, title: 'Save' },
];

/** The English video, with a Hindi recording of its own length and chapters. */
const BILINGUAL: LearningVideo = learning({
  duration_sec: 120,
  chapters: ENGLISH_CHAPTERS,
  language_versions: [
    {
      id: 'l1-hi',
      language: 'hi',
      title: 'वेन्यू का समय तय करें',
      video_url: 'https://cdn.test/l1-hi.mp4',
      thumbnail_url: 'https://cdn.test/l1-hi.jpg',
      duration_sec: 200,
      chapters: [
        { start_sec: 0, title: 'स्टूडियो खोलें' },
        { start_sec: 100, title: 'घंटे तय करें' },
        { start_sec: 150, title: 'सहेजें' },
      ],
      renditions: [],
    },
  ],
});

const cue = (text: string) => ({ __typename: 'VideoCaptionCue', start_ms: 1000, end_ms: 4000, text });
const TRACKS = {
  videoCaptions: [
    { __typename: 'VideoCaptionTrack', language: 'en', cues: [cue('Open the Venue Studio')] },
    { __typename: 'VideoCaptionTrack', language: 'hi', cues: [cue('वेन्यू स्टूडियो खोलें')] },
  ],
};
const BEAT = { reportLearningHeartbeat: { __typename: 'LearningHeartbeatResult', completed: false, watched_pct: 0, position_sec: 0 } };

interface Options {
  video?: LearningVideo;
  captions?: ScriptedAnswer;
  onNext?: () => void;
  next?: { title: string };
  chaptersLabel?: string;
  showDetails?: boolean;
  onLanguageChange?: (language: 'en' | 'hi') => void;
}

const mount = ({ video = learning(), captions = TRACKS, onNext, next, chaptersLabel, showDetails, onLanguageChange }: Options = {}) => {
  const callbacks = { onPlay: vi.fn(), onTime: vi.fn(), onEnded: vi.fn() };
  renderWithLearningApollo(
    <LearningPlayer
      learning={video}
      autoPlay={false}
      onNext={onNext}
      next={next}
      chaptersLabel={chaptersLabel}
      showDetails={showDetails}
      onLanguageChange={onLanguageChange}
      {...callbacks}
    />,
    { LearningCaptions: captions, ReportLearningHeartbeat: BEAT },
  );
  return callbacks;
};

const videoEl = () => playerVideo(screen.getByTestId('learning-player'));
/** The video as loaded: its length known, as the browser tells it after the metadata. */
const loaded = (seconds: number) => {
  const video = videoEl();
  setReadOnly(video, 'duration', seconds);
  fireEvent.loadedMetadata(video);
  return video;
};
const picture = () => screen.getByTestId('learning-tap-layer');

let play: MockInstance<HTMLMediaElement['play']>;
let pause: MockInstance<HTMLMediaElement['pause']>;
let load: MockInstance<HTMLMediaElement['load']>;
const requestFullscreen = vi.fn(() => Promise.resolve());

beforeEach(() => {
  localStorage.removeItem(LEARNING_PREFS_KEY);
  play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
  pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
  Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { configurable: true, value: requestFullscreen });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  requestFullscreen.mockClear();
  Reflect.deleteProperty(HTMLElement.prototype, 'requestFullscreen');
  vi.unstubAllGlobals();
});

describe('LearningPlayer — the video and what is said about it', () => {
  it('names the video for screen readers and shows its title, description, poster and file', () => {
    mount();

    expect(screen.getByRole('group', { name: 'Learning video: Set your venue timings' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Set your venue timings' })).toBeTruthy();
    expect(screen.getByText('Open hours, breaks and holidays.')).toBeTruthy();
    expect(videoEl().getAttribute('poster')).toBe('https://cdn.test/l1.jpg');
    expect(videoEl().getAttribute('src')).toBe('https://cdn.test/l1-en.mp4');
  });

  it('draws no title or description when the page draws its own', () => {
    mount({ showDetails: false });

    expect(screen.queryByRole('heading', { name: 'Set your venue timings' })).toBeNull();
    expect(screen.queryByText('Open hours, breaks and holidays.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Share' })).toBeNull();
  });

  it('offers Share and Download under the title', () => {
    mount();

    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    expect(screen.getByRole('menuitem', { name: 'Copy link' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'WhatsApp' })).toBeTruthy();
  });
});

describe('LearningPlayer — playing and pausing', () => {
  it('plays from the button, shows Pause while playing, and pauses again', () => {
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

  it('plays on a click on the picture and shows the mark for it; the next click pauses', () => {
    mount();
    fireEvent.click(picture(), { detail: 1 });
    expect(play).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('learning-tap-flash').getAttribute('data-kind')).toBe('play');

    const video = videoEl();
    fireEvent.play(video);
    setReadOnly(video, 'paused', false);
    fireEvent.click(picture(), { detail: 1 });
    expect(pause).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('learning-tap-flash').getAttribute('data-kind')).toBe('pause');
  });

  it('goes full screen on a double click on the picture', () => {
    mount();

    fireEvent.click(picture(), { detail: 1 });
    fireEvent.click(picture(), { detail: 2 });

    expect(requestFullscreen).toHaveBeenCalledTimes(1);
  });

  it('skips ten seconds from the right edge on a double tap', () => {
    mount();
    const video = loaded(120);
    picture().getBoundingClientRect = () => ({ left: 0, top: 0, right: 300, bottom: 200, width: 300, height: 200, x: 0, y: 0, toJSON: () => ({}) });
    const tap = () => {
      fireEvent.touchStart(picture(), { touches: [{ clientX: 280, clientY: 20 }] });
      fireEvent.touchEnd(picture(), { changedTouches: [{ clientX: 280, clientY: 20 }] });
    };

    tap();
    tap();

    expect(video.currentTime).toBe(10);
    expect(play).not.toHaveBeenCalled();
  });

  it('plays and pauses from the Space key on the player, and not from a key on a button inside it', () => {
    mount();
    const group = screen.getByRole('group', { name: 'Learning video: Set your venue timings' });

    fireEvent.keyDown(group, { key: ' ' });
    expect(play).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(screen.getByRole('button', { name: 'Play' }), { key: ' ' });
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('reports the playhead and the end of the video', () => {
    const { onTime, onEnded } = mount();
    const video = loaded(120);

    video.currentTime = 12;
    fireEvent.timeUpdate(video);
    fireEvent.ended(video);

    expect(onTime).toHaveBeenCalledWith(12, 120);
    expect(onEnded).toHaveBeenCalledTimes(1);
  });
});

describe('LearningPlayer — resuming', () => {
  it('opens where the viewer left off, says so, and starts over on request', async () => {
    mount({ video: learning({ my_progress: progress({ position_sec: 40 }) }) });

    expect(await screen.findByText('Continuing from 0:40')).toBeTruthy();
    const video = loaded(100);
    expect(video.currentTime).toBe(40);

    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    expect(video.currentTime).toBe(0);
  });
});

describe('LearningPlayer — language', () => {
  it('switches to Hindi at the same moment of the same chapter and carries on playing', () => {
    const onLanguageChange = vi.fn();
    mount({ video: BILINGUAL, onLanguageChange });
    const video = loaded(120);
    video.currentTime = 15;
    setReadOnly(video, 'paused', false);

    fireEvent.click(screen.getByRole('button', { name: 'Hindi' }));

    expect(video.getAttribute('src')).toBe('https://cdn.test/l1-hi.mp4');
    expect(screen.getByRole('heading', { name: 'वेन्यू का समय तय करें' })).toBeTruthy();
    expect(onLanguageChange).toHaveBeenCalledWith('hi');
    expect(screen.getByText('Now playing in Hindi')).toBeTruthy();

    setReadOnly(video, 'duration', 200);
    fireEvent.loadedMetadata(video);
    // Halfway through the English first chapter (0-30) is halfway through the Hindi one (0-100).
    expect(video.currentTime).toBe(50);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('switches while paused without starting the video', () => {
    mount({ video: BILINGUAL });
    const video = loaded(120);
    video.currentTime = 15;

    fireEvent.click(screen.getByRole('button', { name: 'Hindi' }));
    setReadOnly(video, 'duration', 200);
    fireEvent.loadedMetadata(video);

    expect(video.currentTime).toBe(50);
    expect(play).not.toHaveBeenCalled();
  });

  it('shows the other language switched off for a video in one language', () => {
    mount();

    expect(screen.getByRole('button', { name: 'Hindi not available' })).toBeDisabled();
  });
});

describe('LearningPlayer — subtitles and transcript', () => {
  it('shows the subtitle line at the playhead', async () => {
    mount();
    const video = loaded(120);

    video.currentTime = 2;
    fireEvent.timeUpdate(video);

    expect((await screen.findByTestId('learning-caption')).textContent).toBe('Open the Venue Studio');
  });

  it('draws no subtitle when there are none, and no subtitles button', () => {
    mount({ captions: { videoCaptions: [] } });
    const video = loaded(120);
    video.currentTime = 2;
    fireEvent.timeUpdate(video);

    expect(screen.queryByTestId('learning-caption')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Subtitles:/ })).toBeNull();
  });

  it('opens the transcript from its button and jumps to a line that is clicked', async () => {
    mount();
    const video = loaded(120);
    await screen.findByRole('button', { name: /^Subtitles:/ });

    fireEvent.click(screen.getByRole('button', { name: 'Transcript' }));
    const transcript = await screen.findByTestId('learning-transcript');
    await within(transcript).findByText('Open the Venue Studio');
    fireEvent.click(within(transcript).getByText('Open the Venue Studio'));

    expect(video.currentTime).toBe(1);
  });
});

describe('LearningPlayer — chapters', () => {
  it('lists each chapter and jumps to the one that is clicked', () => {
    mount({ video: BILINGUAL, chaptersLabel: 'Chapters' });
    const video = loaded(120);
    const chapters = screen.getByRole('list', { name: 'Chapters' });

    fireEvent.click(within(chapters).getByText('Set the hours'));

    expect(video.currentTime).toBe(30);
  });

  it('draws no chapter list without a heading for it, or for a video with no chapters', () => {
    mount({ video: BILINGUAL });
    expect(screen.queryByRole('list', { name: 'Chapters' })).toBeNull();
    cleanup();

    mount({ chaptersLabel: 'Chapters' });
    expect(screen.queryByRole('list', { name: 'Chapters' })).toBeNull();
  });
});

describe('LearningPlayer — when it cannot play, and what comes next', () => {
  it('says when the video cannot be played and loads it again on Try again', () => {
    mount();
    fireEvent.error(videoEl());

    expect(screen.getByText("This video couldn't be played.")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(load).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("This video couldn't be played.")).toBeNull();
  });

  it('still answers Play when the browser refuses to start it', async () => {
    play.mockImplementation(() => Promise.reject(new Error('NotAllowedError')));
    mount();

    fireEvent.click(screen.getByRole('button', { name: 'Play' }));

    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
  });

  it('turns Next off on the last video and offers it when there is one', () => {
    mount();
    expect(screen.getByRole('button', { name: 'Next video' })).toHaveProperty('disabled', true);
    cleanup();

    const onNext = vi.fn();
    mount({ onNext });
    fireEvent.click(screen.getByRole('button', { name: 'Next video' }));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('shows the next video when this one ends, and plays it on request', () => {
    const onNext = vi.fn();
    mount({ onNext, next: { title: 'Video b' } });

    fireEvent.ended(videoEl());
    const card = screen.getByRole('dialog', { name: 'Up next' });
    expect(within(card).getByText('Video b')).toBeTruthy();
    fireEvent.click(within(card).getByRole('button', { name: 'Play now' }));

    expect(onNext).toHaveBeenCalledTimes(1);
  });
});

describe('LearningPlayer — the mini player', () => {
  type Entry = { isIntersecting: boolean; intersectionRatio: number };
  let report: (entry: Entry) => void = () => undefined;

  class FakeObserver {
    constructor(callback: (entries: Entry[]) => void) {
      report = (entry) => act(() => callback([entry]));
    }

    observe() {}

    disconnect() {}
  }

  it('floats once the player has scrolled out of view while it plays, on the very same video', () => {
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    mount();
    const video = videoEl();
    fireEvent.play(video);
    setReadOnly(video, 'paused', false);

    report({ isIntersecting: false, intersectionRatio: 0 });

    expect(screen.getByTestId('learning-mini-note').textContent).toBe('Playing in the mini player');
    expect(videoEl()).toBe(video);
    expect(screen.queryByTestId('learning-controls')).toBeNull();

    report({ isIntersecting: true, intersectionRatio: 1 });
    expect(screen.queryByTestId('learning-mini-note')).toBeNull();
    expect(videoEl()).toBe(video);
  });

  it('stays in its place before the viewer has started it', () => {
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    mount();

    report({ isIntersecting: false, intersectionRatio: 0 });

    expect(screen.queryByTestId('learning-mini-note')).toBeNull();
  });

  it('closes from its own button: the video pauses and the player is back in its place', () => {
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    mount();
    const video = videoEl();
    fireEvent.play(video);
    setReadOnly(video, 'paused', false);
    report({ isIntersecting: false, intersectionRatio: 0 });
    expect(screen.getByTestId('learning-mini-note')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Close the mini player' }));

    expect(pause).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('learning-mini-note')).toBeNull();
    expect(screen.getByTestId('learning-controls')).toBeTruthy();
  });
});

describe('LearningPlayer — the control bar', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('skips ten seconds forward and back from its buttons', () => {
    mount();
    const video = loaded(120);
    const press = (name: string) => fireEvent.click(screen.getByRole('button', { name, hidden: true }));

    press('Forward 10 seconds');
    press('Forward 10 seconds');
    expect(video.currentTime).toBe(20);
    press('Back 10 seconds');
    expect(video.currentTime).toBe(10);
  });

  it('sets the volume from the slider, and counts a slider at zero as muted', () => {
    mount();
    const slider = () => screen.getByRole('slider', { name: 'Volume', hidden: true });

    fireEvent.change(slider(), { target: { value: '50' } });
    expect(slider()).toHaveValue('50');
    expect(screen.getByRole('button', { name: 'Mute' })).toHaveAttribute('aria-pressed', 'false');

    fireEvent.change(slider(), { target: { value: '0' } });
    expect(screen.getByRole('button', { name: 'Unmute' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('cycles the subtitles through each language and then off, from its button', async () => {
    mount();
    const video = loaded(120);
    video.currentTime = 2;
    fireEvent.timeUpdate(video);
    const caption = () => screen.getByTestId('learning-caption').textContent;
    const button = () => screen.getByRole('button', { name: /^Subtitles:/ });
    await waitFor(() => expect(caption()).toBe('Open the Venue Studio'));
    expect(button()).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(button());
    await waitFor(() => expect(caption()).toBe('वेन्यू स्टूडियो खोलें'));

    fireEvent.click(button());
    expect(button()).toHaveAttribute('aria-pressed', 'false');
    await waitFor(() => expect(screen.queryByTestId('learning-caption')).toBeNull());
  });

  it('opens the speed choices from the speed button', () => {
    mount();

    fireEvent.click(screen.getByRole('button', { name: /^Playback speed/ }));

    expect(screen.getByRole('group', { name: 'Speed presets' })).toBeTruthy();
  });

  it('opens the first page of the settings from the gear', () => {
    mount();

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));

    expect(screen.getByRole('list', { name: 'Settings' })).toBeTruthy();
  });

  it('keeps the controls up while focus is inside them, and lets them fade once it leaves', () => {
    vi.useFakeTimers();
    mount();
    const video = videoEl();
    fireEvent.play(video);
    setReadOnly(video, 'paused', false);
    const controls = screen.getByTestId('learning-controls');
    const pauseButton = screen.getByRole('button', { name: 'Pause' });
    const settingsButton = screen.getByRole('button', { name: 'Settings' });
    const settle = () =>
      act(() => {
        vi.advanceTimersByTime(CONTROLS_IDLE_MS + 100);
      });

    fireEvent.focus(pauseButton);
    settle();
    expect(controls).toHaveAttribute('data-visible', 'true');

    // Focus moving to another control of the bar is still inside it.
    fireEvent.blur(pauseButton, { relatedTarget: settingsButton });
    settle();
    expect(controls).toHaveAttribute('data-visible', 'true');

    fireEvent.blur(settingsButton, { relatedTarget: document.body });
    settle();
    expect(controls).toHaveAttribute('data-visible', 'false');
  });
});

describe('LearningPlayer — picture in picture, theater mode and full screen', () => {
  const requestPictureInPicture = vi.fn(() => Promise.resolve({}));
  const frame = () => screen.getByTestId('learning-player').parentElement as HTMLElement;

  beforeEach(() => {
    Object.defineProperty(document, 'pictureInPictureEnabled', { configurable: true, value: true });
    Object.defineProperty(HTMLVideoElement.prototype, 'requestPictureInPicture', { configurable: true, value: requestPictureInPicture });
  });

  afterEach(() => {
    Reflect.deleteProperty(document, 'pictureInPictureEnabled');
    Reflect.deleteProperty(HTMLVideoElement.prototype, 'requestPictureInPicture');
    Reflect.deleteProperty(document, 'fullscreenElement');
    requestPictureInPicture.mockClear();
  });

  it('floats the video out of the page from its button, and shows it pressed once it is out', () => {
    mount();
    const button = () => screen.getByRole('button', { name: 'Picture in picture', hidden: true });

    fireEvent.click(button());
    expect(requestPictureInPicture).toHaveBeenCalledTimes(1);
    expect(button()).toHaveAttribute('aria-pressed', 'false');

    fireEvent(videoEl(), new Event('enterpictureinpicture'));
    expect(button()).toHaveAttribute('aria-pressed', 'true');
  });

  it('switches to theater mode and back from its button', () => {
    mount();

    fireEvent.click(screen.getByRole('button', { name: 'Theater mode', hidden: true }));
    expect(screen.getByRole('button', { name: 'Exit theater mode', hidden: true })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Exit theater mode', hidden: true }));
    expect(screen.getByRole('button', { name: 'Theater mode', hidden: true })).toHaveAttribute('aria-pressed', 'false');
  });

  it('goes full screen from its button, and offers the way out once the player is the full screen element', () => {
    mount();

    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }));
    expect(requestFullscreen).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: frame() });
    act(() => {
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    expect(screen.getByRole('button', { name: 'Exit full screen' })).toBeTruthy();
  });
});

describe('LearningPlayer — what is drawn over the picture', () => {
  const player = () => screen.getByRole('group', { name: 'Learning video: Set your venue timings' });

  it('shows a spinner while the video waits for data, and takes it away once it plays', () => {
    mount();
    const video = videoEl();

    fireEvent.waiting(video);
    expect(screen.getByRole('progressbar', { name: 'Loading the video' })).toBeTruthy();

    fireEvent.playing(video);
    expect(screen.queryByRole('progressbar', { name: 'Loading the video' })).toBeNull();
  });

  it('shows the numbers of the playing file on V, and hides them on the next V', () => {
    mount();

    fireEvent.keyDown(player(), { key: 'v' });
    expect(screen.getByTestId('learning-stats').textContent).toContain('Original');

    fireEvent.keyDown(player(), { key: 'v' });
    expect(screen.queryByTestId('learning-stats')).toBeNull();
  });

  it('shows the volume as 0% in those numbers while the sound is muted, and 100% once it is back', () => {
    mount();
    const volumeRow = () => within(screen.getByTestId('learning-stats')).getByText('Volume').nextElementSibling?.textContent;

    fireEvent.keyDown(player(), { key: 'v' });
    expect(volumeRow()).toBe('100%');

    fireEvent.keyDown(player(), { key: 'm' });
    expect(volumeRow()).toBe('0%');

    fireEvent.keyDown(player(), { key: 'm' });
    expect(volumeRow()).toBe('100%');
  });

  it('names the smaller copy in those numbers when Auto picked one', () => {
    mount({ video: learning({ renditions: [{ label: '720p', height: 720, url: 'https://cdn.test/l1-720.mp4', size_bytes: 1000 }] }) });

    fireEvent.keyDown(player(), { key: 'v' });

    expect(screen.getByTestId('learning-stats').textContent).toContain('720p');
  });

  it('opens the keyboard shortcuts on ? and closes them from their own button', async () => {
    mount();

    fireEvent.keyDown(player(), { key: '?' });
    const dialog = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull());
  });

  it('plays the video again from the start from the card shown at its end', () => {
    mount({ onNext: vi.fn() });
    const video = loaded(120);
    video.currentTime = 118;
    fireEvent.timeUpdate(video);
    fireEvent.ended(video);
    const card = screen.getByRole('dialog', { name: 'Up next' });
    expect(within(card).getByText('Next video')).toBeTruthy();

    fireEvent.click(within(card).getByRole('button', { name: 'Watch again' }));

    expect(video.currentTime).toBe(0);
    expect(play).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog', { name: 'Up next' })).toBeNull();
  });
});

describe('LearningPlayer — keys, controls height and the preload', () => {
  const player = () => screen.getByTestId('learning-player');

  it('opens the shortcuts from the control bar, where page shortcuts can be switched off', async () => {
    mount();

    fireEvent.keyDown(document.body, { key: '?' });
    const first = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    fireEvent.click(within(first).getByRole('switch', { name: 'Use shortcuts anywhere on this page' }));
    fireEvent.click(within(first).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.keyDown(document.body, { key: '?' });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(within(player()).getByRole('button', { name: 'Keyboard shortcuts' }));
    const again = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    expect(within(again).getByRole('switch', { name: 'Use shortcuts anywhere on this page' })).not.toBeChecked();
  });

  it('shrinks the picture above the controls by their measured height', () => {
    let measure: () => void = () => undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          measure = callback;
        }
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
    mount();
    Object.defineProperty(screen.getByTestId('learning-controls'), 'offsetHeight', { configurable: true, value: 96 });

    act(() => measure());

    expect(getComputedStyle(videoEl()).height).toBe('calc(100% - 96px)');
    // A phone's two rows of controls never take more than a quarter of the picture.
    expect(getComputedStyle(videoEl()).minHeight).toBe('75%');
  });

  it('buffers the other language once the video is under way', () => {
    mount({ video: BILINGUAL });
    expect(screen.queryByTestId('learning-preload-language')).toBeNull();

    fireEvent.play(videoEl());

    expect(screen.getByTestId('learning-preload-language').getAttribute('src')).toBe('https://cdn.test/l1-hi.mp4');
  });
});

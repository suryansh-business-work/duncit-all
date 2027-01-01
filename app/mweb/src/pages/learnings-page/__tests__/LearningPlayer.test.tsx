import '@testing-library/jest-dom/vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MARK_LEARNING_WATCHED, RECORD_LEARNING_PLAY } from '../queries';
import { LEARNING_AUDIO_KEY } from '../useLearningPlayerPrefs';
import { card, page, renderLearnings } from './testkit';

const play = () => vi.mocked(HTMLMediaElement.prototype.play);
const pause = () => vi.mocked(HTMLMediaElement.prototype.pause);

const video = async () => (await screen.findByTestId('learning-video-t1')) as HTMLVideoElement;
/** jsdom plays nothing, so the element is told what a browser would report. */
const set = (element: HTMLVideoElement, values: Record<string, unknown>) =>
  Object.entries(values).forEach(([key, value]) => Object.defineProperty(element, key, { value, configurable: true, writable: true }));

const watchedMock = { request: { query: MARK_LEARNING_WATCHED, variables: { tutorial_id: 't1' } }, result: vi.fn(() => ({ data: { markTutorialWatched: { __typename: 'TutorialWatchResult', tutorial_id: 't1', watched: true, view_count: 31 } } })) };
const playMock = { request: { query: RECORD_LEARNING_PLAY, variables: { tutorial_id: 't1' } }, result: vi.fn(() => ({ data: { recordTutorialPlay: { __typename: 'TutorialActivityResult', tutorial_id: 't1' } } })) };

beforeEach(() => {
  play().mockReset().mockResolvedValue(undefined);
  pause().mockReset();
  localStorage.clear();
  watchedMock.result.mockClear();
  playMock.result.mockClear();
});

describe('play and pause', () => {
  it('pauses on a tap and plays on the next one, and says which it will do', async () => {
    renderLearnings(page());
    const element = await video();
    set(element, { paused: false });
    fireEvent.play(element);
    const toggle = screen.getByTestId('learning-toggle-t1');
    expect(toggle).toHaveAccessibleName('Pause');
    fireEvent.click(toggle);
    expect(pause().mock.instances.at(-1)).toBe(element);
    set(element, { paused: true });
    fireEvent.pause(element);
    expect(toggle).toHaveAccessibleName('Play');
    const before = play().mock.calls.length;
    fireEvent.click(toggle);
    expect(play()).toHaveBeenCalledTimes(before + 1);
  });

  it('offers to watch again at the end, and counts the video as watched', async () => {
    renderLearnings([...page(), watchedMock]);
    const element = await video();
    fireEvent.ended(element);
    expect(screen.getByTestId('learning-toggle-t1')).toHaveAccessibleName('Watch again');
    await waitFor(() => expect(watchedMock.result).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByTestId('learning-more-text-t1'));
    expect(await screen.findByTestId('learning-watched-t1')).toBeInTheDocument();
  });

  it('never crops the video, whatever its shape', async () => {
    renderLearnings(page());
    // From the very top of the card: what a tall phone leaves free is under it.
    expect(await video()).toHaveStyle({ objectFit: 'contain', top: '0px', maxHeight: '100%' });
  });

  it('fills the bare space around the video with a foggy copy of its cover', async () => {
    renderLearnings(page());
    await video();
    const backdrop = screen.getByTestId('learning-backdrop');
    expect(backdrop).toHaveAttribute('aria-hidden', 'true');
    expect(backdrop.querySelector('img')).toHaveAttribute('src', 'https://ik.imagekit.io/duncit/a.jpg');
  });

  it('keeps a plain black card when the video has no cover', async () => {
    renderLearnings(page([card({ thumbnail_url: '' })]));
    await video();
    expect(screen.queryByTestId('learning-backdrop')).toBeNull();
  });

  it('plays the stored file, not ImageKit\'s metered re-encode', async () => {
    renderLearnings(page());
    expect(await video()).toHaveAttribute('src', expect.stringContaining('tr=orig-true'));
  });

  it('starts with sound, and the speaker switches it off and on', async () => {
    renderLearnings(page());
    const element = await video();
    expect(element.muted).toBe(false);
    const speaker = screen.getByTestId('learning-sound-t1-button');
    expect(speaker).toHaveAccessibleName('Mute');
    fireEvent.click(speaker);
    expect(element.muted).toBe(true);
    expect(speaker).toHaveAccessibleName('Unmute');
    fireEvent.click(speaker);
    expect(element.muted).toBe(false);
  });

  describe('when the browser refuses sound before the first tap', () => {
    async function refused() {
      play().mockRejectedValueOnce(new DOMException('no', 'NotAllowedError'));
      renderLearnings(page([card(), card({ id: 't2' })]));
      const element = await video();
      expect(await screen.findByTestId('learning-tap-for-sound')).toHaveTextContent('Tap for sound');
      expect(element.muted).toBe(true);
      expect(play()).toHaveBeenCalledTimes(2);
      return element;
    }
    const soundIsBack = (element: HTMLVideoElement) => {
      expect(element.muted).toBe(false);
      expect(screen.queryByTestId('learning-tap-for-sound')).toBeNull();
      expect(screen.getByTestId('learning-sound-t1-button')).toHaveAccessibleName('Mute');
    };

    it('plays on muted, and a tap on the video brings the sound without pausing it', async () => {
      const element = await refused();
      set(element, { paused: false });
      fireEvent.play(element);
      const toggle = screen.getByTestId('learning-toggle-t1');
      expect(toggle).toHaveAccessibleName('Tap for sound');
      pause().mockClear();
      fireEvent.click(toggle);
      soundIsBack(element);
      expect(pause()).not.toHaveBeenCalled();
      expect(toggle).toHaveAccessibleName('Pause');
    });

    it('takes the speaker button as the tap', async () => {
      const element = await refused();
      fireEvent.click(screen.getByTestId('learning-sound-t1-button'));
      soundIsBack(element);
    });

    it('takes a tap anywhere on the page', async () => {
      const element = await refused();
      fireEvent.click(document.body);
      soundIsBack(element);
    });
  });

  it('keeps quiet about a play() that a swipe cut short', async () => {
    renderLearnings(page());
    const element = await video();
    play().mockRejectedValueOnce(new DOMException('cut', 'AbortError'));
    await act(async () => {
      fireEvent.click(screen.getByTestId('learning-toggle-t1'));
    });
    expect(element.muted).toBe(false);
    expect(screen.queryByTestId('learning-tap-for-sound')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says so when the video cannot be played, and loads it again on a tap', async () => {
    const load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
    renderLearnings(page());
    const element = await video();
    fireEvent.error(element);
    expect(await screen.findByRole('alert')).toHaveTextContent("This video couldn't be played.");
    const toggle = screen.getByTestId('learning-toggle-t1');
    expect(toggle).toHaveAccessibleName('Try again');
    fireEvent.click(toggle);
    expect(load.mock.instances.at(-1)).toBe(element);
    expect(play().mock.instances.at(-1)).toBe(element);
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    load.mockRestore();
  });

  it('shows that it is buffering, and stops when it plays', async () => {
    renderLearnings(page());
    const element = await video();
    fireEvent.play(element);
    fireEvent.waiting(element);
    expect(screen.getByTestId('learning-toggle-t1').querySelector('[role="progressbar"]')).not.toBeNull();
    fireEvent.playing(element);
    expect(screen.getByTestId('learning-toggle-t1').querySelector('[role="progressbar"]')).toBeNull();
  });
});

describe('the seek bar', () => {
  it('shows where the video is and moves it', async () => {
    renderLearnings(page());
    const element = await video();
    set(element, { duration: 120, videoWidth: 1920, videoHeight: 1080, currentTime: 0 });
    fireEvent.loadedMetadata(element);
    expect(screen.getByTestId('learning-time-t1')).toHaveTextContent('0:00 / 2:00');
    set(element, { currentTime: 30 });
    fireEvent.timeUpdate(element);
    expect(screen.getByTestId('learning-time-t1')).toHaveTextContent('0:30 / 2:00');
    const slider = screen.getByRole('slider', { name: 'Position in the video' });
    expect(slider).toHaveAttribute('aria-valuetext', '0:30 of 2:00');
    fireEvent.change(slider, { target: { value: 90 } });
    expect(element.currentTime).toBe(90);
    expect(screen.getByTestId('learning-time-t1')).toHaveTextContent('1:30 / 2:00');
  });

  it('shows the length Support saved until the browser has read the file', async () => {
    renderLearnings(page([card({ duration_sec: 65 })]));
    await video();
    expect(screen.getByTestId('learning-time-t1')).toHaveTextContent('0:00 / 1:05');
  });
});

describe('what is counted', () => {
  it('counts a start after three seconds and a watch at 90%, once each', async () => {
    renderLearnings([...page(), watchedMock, playMock]);
    const element = await video();
    set(element, { duration: 100, currentTime: 2 });
    fireEvent.timeUpdate(element);
    expect(playMock.result).not.toHaveBeenCalled();
    set(element, { currentTime: 3.5 });
    fireEvent.timeUpdate(element);
    fireEvent.timeUpdate(element);
    await waitFor(() => expect(playMock.result).toHaveBeenCalledTimes(1));
    expect(watchedMock.result).not.toHaveBeenCalled();
    set(element, { currentTime: 91 });
    fireEvent.timeUpdate(element);
    fireEvent.timeUpdate(element);
    await waitFor(() => expect(watchedMock.result).toHaveBeenCalledTimes(1));
    expect(playMock.result).toHaveBeenCalledTimes(1);
  });

  it('tries again after a count that failed', async () => {
    renderLearnings([...page(), { ...playMock, result: undefined, error: new Error('down') } as never, playMock, { ...watchedMock, result: undefined, error: new Error('down') } as never, watchedMock]);
    const element = await video();
    set(element, { duration: 100, currentTime: 95 });
    fireEvent.timeUpdate(element);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    fireEvent.timeUpdate(element);
    await waitFor(() => expect(playMock.result).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(watchedMock.result).toHaveBeenCalledTimes(1));
  });
});

describe('the text', () => {
  it('is just the title until the arrow opens it, and gets small again', async () => {
    renderLearnings(page());
    const arrow = await screen.findByTestId('learning-more-text-t1');
    expect(arrow).toHaveAttribute('aria-expanded', 'false');
    expect(arrow).toHaveAccessibleName('Join a pod, More');
    expect(screen.queryByText('Open a pod and tap Join.')).toBeNull();
    fireEvent.click(arrow);
    expect(arrow).toHaveAttribute('aria-expanded', 'true');
    expect(arrow).toHaveAccessibleName('Join a pod, Less');
    expect(screen.getByText('Open a pod and tap Join.')).toHaveAttribute('id', arrow.getAttribute('aria-controls'));
    expect(within(screen.getByTestId('learning-card-t1')).getByText('Joining pods')).toBeInTheDocument();
    fireEvent.click(arrow);
    expect(screen.queryByText('Open a pod and tap Join.')).toBeNull();
  });

  it('shows nothing it does not have', async () => {
    renderLearnings(page([card({ description: '', topic: 'unknown', thumbnail_url: '' })]));
    expect(await video()).not.toHaveAttribute('poster');
    fireEvent.click(screen.getByTestId('learning-more-text-t1'));
    expect(document.getElementById('learning-text-t1')).toBeNull();
    expect(screen.queryByTestId('learning-watched-t1')).toBeNull();
  });

  it('shows the watched badge without a topic', async () => {
    renderLearnings(page([card({ topic: 'unknown', watched_by_me: true })]));
    fireEvent.click(await screen.findByTestId('learning-more-text-t1'));
    expect(screen.getByTestId('learning-watched-t1')).toBeInTheDocument();
  });
});

describe('the language it is heard in', () => {
  const HINDI = { __typename: 'TutorialAudioVersion' as const, language: 'hi' as const, video_url: 'https://ik.imagekit.io/duncit/hi.mp4' };
  const button = () => screen.getByTestId('learning-audio-t1');

  async function playing(at: number, over: Parameters<typeof card>[0] = {}, entry?: string) {
    renderLearnings(page([card({ audio_versions: [HINDI], ...over })]), entry);
    const element = await video();
    set(element, { duration: 60, videoWidth: 1080, videoHeight: 1920, paused: false });
    fireEvent.play(element);
    if (at) {
      set(element, { currentTime: at });
      fireEvent.timeUpdate(element);
    }
    return element;
  }

  it('changes while it plays, carries on from the same second, and is remembered', async () => {
    const element = await playing(12);
    expect(button()).toHaveAccessibleName('Audio: English');
    fireEvent.click(button());
    expect(element).toHaveAttribute('src', expect.stringContaining('/hi.mp4'));
    expect(element).not.toHaveAttribute('poster');
    expect(button()).toHaveAccessibleName('Audio: Hindi');
    expect(localStorage.getItem(LEARNING_AUDIO_KEY)).toBe('hi');
    // The browser rewinds it while the new file loads; the bar must not jump.
    set(element, { currentTime: 0 });
    fireEvent.timeUpdate(element);
    expect(screen.getByTestId('learning-time-t1')).toHaveTextContent('0:12');
    // Back before it loaded: still the first place.
    fireEvent.click(button());
    const plays = play().mock.calls.length;
    fireEvent.loadedMetadata(element);
    expect(element.currentTime).toBe(12);
    expect(play()).toHaveBeenCalledTimes(plays + 1);
    expect(element).toHaveAttribute('src', expect.stringContaining('/a.mp4'));
  });

  it('stays paused when it was paused', async () => {
    const element = await playing(12);
    fireEvent.pause(element);
    fireEvent.click(button());
    const plays = play().mock.calls.length;
    fireEvent.loadedMetadata(element);
    expect(element.currentTime).toBe(12);
    expect(play()).toHaveBeenCalledTimes(plays);
  });

  it('starts over when the video had ended', async () => {
    const element = await playing(59);
    fireEvent.ended(element);
    fireEvent.click(button());
    const plays = play().mock.calls.length;
    fireEvent.loadedMetadata(element);
    expect(element.currentTime).toBe(0);
    expect(play()).toHaveBeenCalledTimes(plays + 1);
    expect(screen.getByTestId('learning-toggle-t1')).not.toHaveAccessibleName('Watch again');
  });

  it('opens in the language saved on an earlier visit, or the one the feed is filtered to', async () => {
    localStorage.setItem(LEARNING_AUDIO_KEY, 'hi');
    const { unmount } = renderLearnings(page([card({ audio_versions: [HINDI] })]));
    await video();
    expect(button()).toHaveAccessibleName('Audio: Hindi');
    unmount();
    localStorage.clear();
    renderLearnings(page([card({ audio_versions: [HINDI] })]), '/learnings?lang=hi');
    await video();
    expect(button()).toHaveAccessibleName('Audio: Hindi');
  });

  it('is not offered when the video has one language', async () => {
    renderLearnings(page());
    await video();
    expect(screen.queryByTestId('learning-audio-t1')).toBeNull();
  });
});

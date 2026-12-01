import '@testing-library/jest-dom/vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MARK_LEARNING_WATCHED, RECORD_LEARNING_PLAY } from '../queries';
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
    expect(play().mock.calls.length).toBe(before + 1);
  });

  it('offers to watch again at the end, and counts the video as watched', async () => {
    renderLearnings([...page(), watchedMock]);
    const element = await video();
    fireEvent.ended(element);
    expect(screen.getByTestId('learning-toggle-t1')).toHaveAccessibleName('Watch again');
    await waitFor(() => expect(watchedMock.result).toHaveBeenCalledTimes(1));
    expect(await screen.findByTestId('learning-watched-t1')).toBeInTheDocument();
  });

  it('never crops the video, whatever its shape', async () => {
    renderLearnings(page());
    expect(await video()).toHaveStyle({ objectFit: 'contain' });
  });

  it('plays the stored file, not ImageKit\'s metered re-encode', async () => {
    renderLearnings(page());
    expect(await video()).toHaveAttribute('src', expect.stringContaining('tr=orig-true'));
  });

  it('carries on muted when the browser refuses sound', async () => {
    renderLearnings(page());
    const element = await video();
    fireEvent.click(await screen.findByTestId('learning-sound-t1-button'));
    await waitFor(() => expect(element.muted).toBe(false));
    play().mockRejectedValueOnce(new DOMException('no', 'NotAllowedError'));
    set(element, { paused: true });
    await act(async () => {
      fireEvent.click(screen.getByTestId('learning-toggle-t1'));
    });
    await waitFor(() => expect(element.muted).toBe(true));
    expect(screen.getByTestId('learning-sound-t1-button')).toHaveAccessibleName('Unmute');
  });

  it('keeps quiet about a play() that a swipe cut short', async () => {
    renderLearnings(page());
    const element = await video();
    play().mockRejectedValueOnce(new DOMException('cut', 'AbortError'));
    await act(async () => {
      fireEvent.click(screen.getByTestId('learning-toggle-t1'));
    });
    expect(element.muted).toBe(true);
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

describe('the caption', () => {
  it('opens the whole description and closes it again', async () => {
    renderLearnings(page());
    const more = await screen.findByTestId('learning-more-text-t1');
    expect(more).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(more);
    expect(more).toHaveTextContent('Less');
    fireEvent.click(more);
    expect(more).toHaveTextContent('More');
  });

  it('shows nothing it does not have', async () => {
    renderLearnings(page([card({ description: '', topic: 'unknown', thumbnail_url: '' })]));
    await video();
    expect(screen.queryByTestId('learning-more-text-t1')).toBeNull();
  });
});

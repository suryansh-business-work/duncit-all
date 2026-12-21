import '@testing-library/jest-dom/vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logs } from '@duncit/logs';
import { LEARNING_CAPTIONS } from '../queries';
import { LEARNING_CAPTIONS_KEY } from '../useLearningPlayerPrefs';
import { captionsMock, card, feedMock, optionsMock, renderLearnings, topicsMock } from './testkit';

const EN = { language: 'en' as const, cues: [{ start_ms: 1000, end_ms: 3000, text: 'Tap Join' }] };
const HI = { language: 'hi' as const, cues: [{ start_ms: 1000, end_ms: 3000, text: 'जॉइन दबाएँ' }] };

const mocks = (tracks = [EN, HI], asked: string[] = [], rows = [card()]) => [feedMock(rows), topicsMock(), optionsMock(), captionsMock(tracks, asked)];
const video = async (id = 't1') => (await screen.findByTestId(`learning-video-${id}`)) as HTMLVideoElement;
/** jsdom plays nothing, so the element is told what a browser would report. */
const set = (target: object, values: Record<string, unknown>) =>
  Object.entries(values).forEach(([key, value]) => Object.defineProperty(target, key, { value, configurable: true, writable: true }));
const at = (element: HTMLVideoElement, seconds: number) => {
  set(element, { currentTime: seconds });
  fireEvent.timeUpdate(element);
};

beforeEach(() => {
  vi.mocked(HTMLMediaElement.prototype.play).mockReset().mockResolvedValue(undefined);
  localStorage.clear();
});

describe('subtitles', () => {
  it('shows the line at the playhead in the UI language, steps through English, Hindi and off, and remembers the pick', async () => {
    renderLearnings(mocks([HI, EN]));
    const cc = await screen.findByTestId('learning-captions-t1');
    expect(cc).toHaveAccessibleName('Subtitles: English');
    expect(cc).toHaveAttribute('aria-pressed', 'true');
    const element = await video();
    at(element, 1.5);
    expect(screen.getByTestId('learning-subtitle-t1')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByTestId('learning-subtitle-t1')).toHaveTextContent('Tap Join');
    fireEvent.click(cc);
    expect(cc).toHaveAccessibleName('Subtitles: हिन्दी');
    expect(screen.getByTestId('learning-subtitle-t1')).toHaveTextContent('जॉइन दबाएँ');
    expect(localStorage.getItem(LEARNING_CAPTIONS_KEY)).toBe('hi');
    fireEvent.click(cc);
    expect(cc).toHaveAccessibleName('Subtitles: Off');
    expect(cc).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByTestId('learning-subtitle-t1')).toBeNull();
    expect(localStorage.getItem(LEARNING_CAPTIONS_KEY)).toBe('off');
  });

  it('follows the language it is heard in, unless it is off or has no such track', async () => {
    const spoken = card({ audio_versions: [{ __typename: 'TutorialAudioVersion', language: 'hi', video_url: 'https://ik.imagekit.io/duncit/hi.mp4' } as never] });
    const { unmount } = renderLearnings(mocks([EN, HI], [], [spoken]));
    const cc = await screen.findByTestId('learning-captions-t1');
    fireEvent.click(screen.getByTestId('learning-audio-t1'));
    expect(cc).toHaveAccessibleName('Subtitles: हिन्दी');
    fireEvent.click(cc);
    fireEvent.click(screen.getByTestId('learning-audio-t1'));
    expect(cc).toHaveAccessibleName('Subtitles: Off');
    unmount();
    localStorage.clear();
    renderLearnings(mocks([EN], [], [spoken]));
    const onlyEnglish = await screen.findByTestId('learning-captions-t1');
    fireEvent.click(screen.getByTestId('learning-audio-t1'));
    expect(onlyEnglish).toHaveAccessibleName('Subtitles: English');
  });

  it('shows nothing between lines', async () => {
    renderLearnings(mocks());
    await screen.findByTestId('learning-captions-t1');
    at(await video(), 4);
    expect(screen.getByTestId('learning-subtitle-t1')).toHaveTextContent('');
  });

  it('opens on the choice saved on an earlier visit', async () => {
    localStorage.setItem(LEARNING_CAPTIONS_KEY, 'hi');
    renderLearnings(mocks());
    expect(await screen.findByTestId('learning-captions-t1')).toHaveAccessibleName('Subtitles: हिन्दी');
  });

  it('offers no subtitles when no track has lines, and asks only for the video on screen', async () => {
    const asked: string[] = [];
    renderLearnings(mocks([{ language: 'en', cues: [] }], asked, [card(), card({ id: 't2' })]));
    await video();
    await waitFor(() => expect(asked).toContain('t1'));
    expect(asked).not.toContain('t2');
    expect(screen.queryByTestId('learning-captions-t1')).toBeNull();
    expect(screen.queryByTestId('learning-subtitle-t1')).toBeNull();
  });

  it('logs a failed ask and plays on without subtitles', async () => {
    const warn = vi.spyOn(logs.mWeb, 'warn').mockImplementation(() => undefined);
    renderLearnings([feedMock([card()]), topicsMock(), optionsMock(), { request: { query: LEARNING_CAPTIONS, variables: () => true }, error: new Error('down') }]);
    await waitFor(() => expect(warn).toHaveBeenCalledWith('LearningsPage', 'captions', { error: expect.any(Error) }));
    expect(screen.queryByTestId('learning-captions-t1')).toBeNull();
    warn.mockRestore();
  });
});

describe('speed and the loaded bar', () => {
  it('steps the speed, for this video and after a reload', async () => {
    renderLearnings(mocks());
    const element = await video();
    const speed = screen.getByTestId('learning-speed-t1');
    expect(speed).toHaveAccessibleName('Playback speed: 1×');
    expect(speed).toHaveTextContent('1×');
    fireEvent.click(speed);
    expect(speed).toHaveAccessibleName('Playback speed: 1.25×');
    expect(element.playbackRate).toBe(1.25);
    expect(element.defaultPlaybackRate).toBe(1.25);
  });

  it('draws how far the video has loaded around the playhead', async () => {
    renderLearnings(mocks());
    const element = await video();
    set(element, { duration: 120, currentTime: 10, buffered: { length: 1, start: () => 0, end: () => 60 } });
    fireEvent.progress(element);
    const loaded = () => screen.getByTestId('learning-seek-t1').style.getPropertyValue('--learning-loaded');
    expect(loaded()).toBe('50%');
    set(element, { buffered: { length: 1, start: () => 0, end: () => 90 } });
    at(element, 20);
    expect(loaded()).toBe('75%');
  });
});

describe('full screen', () => {
  const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
  const videoProto = HTMLVideoElement.prototype as unknown as Record<string, unknown>;
  afterEach(() => {
    delete (document as unknown as Record<string, unknown>).fullscreenEnabled;
    delete (document as unknown as Record<string, unknown>).fullscreenElement;
    delete (document as unknown as Record<string, unknown>).exitFullscreen;
    delete proto.requestFullscreen;
    delete videoProto.webkitEnterFullscreen;
  });

  it('is not offered where the browser has none', async () => {
    renderLearnings(mocks());
    await video();
    expect(screen.queryByTestId('learning-fullscreen-t1')).toBeNull();
  });

  it('puts the whole stage in full screen and takes it out again', async () => {
    const request = vi.fn(() => Promise.resolve());
    const exit = vi.fn(() => Promise.resolve());
    set(document, { fullscreenEnabled: true, fullscreenElement: null, exitFullscreen: exit });
    set(proto, { requestFullscreen: request });
    renderLearnings(mocks());
    const button = await screen.findByTestId('learning-fullscreen-t1');
    expect(button).toHaveAccessibleName('Full screen');
    fireEvent.click(button);
    const stage = screen.getByTestId('learning-stage-t1');
    expect(request.mock.contexts[0]).toBe(stage);
    set(document, { fullscreenElement: stage });
    act(() => {
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    expect(button).toHaveAccessibleName('Exit full screen');
    fireEvent.click(button);
    expect(exit).toHaveBeenCalledTimes(1);
    set(document, { fullscreenElement: null });
    act(() => {
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    expect(button).toHaveAccessibleName('Full screen');
  });

  it('logs a refused full screen', async () => {
    const warn = vi.spyOn(logs.mWeb, 'warn').mockImplementation(() => undefined);
    set(document, { fullscreenEnabled: true, fullscreenElement: null });
    set(proto, { requestFullscreen: vi.fn(() => Promise.reject(new Error('denied'))) });
    renderLearnings(mocks());
    fireEvent.click(await screen.findByTestId('learning-fullscreen-t1'));
    await waitFor(() => expect(warn).toHaveBeenCalledWith('LearningsPage', 'fullscreen', { error: expect.any(Error) }));
    warn.mockRestore();
  });

  it("uses the video's own full screen on an iPhone", async () => {
    const enter = vi.fn();
    set(videoProto, { webkitEnterFullscreen: enter });
    renderLearnings(mocks());
    fireEvent.click(await screen.findByTestId('learning-fullscreen-t1'));
    expect(enter.mock.contexts[0]).toBe(await video());
  });
});

describe('the keyboard', () => {
  async function ready() {
    renderLearnings(mocks([EN, HI], [], [card(), card({ id: 't2' })]));
    const element = await video();
    await screen.findByTestId('learning-captions-t1');
    set(element, { duration: 120, videoWidth: 1080, videoHeight: 1920, paused: true });
    fireEvent.loadedMetadata(element);
    at(element, 30);
    return { element, toggle: screen.getByTestId('learning-toggle-t1') };
  }

  it('jumps, starts over and plays from the focused card', async () => {
    const { element, toggle } = await ready();
    expect(fireEvent.keyDown(toggle, { key: 'l' })).toBe(false);
    expect(element.currentTime).toBe(35);
    fireEvent.keyDown(toggle, { key: 'ArrowLeft' });
    expect(element.currentTime).toBe(30);
    fireEvent.keyDown(toggle, { key: 'Home' });
    expect(element.currentTime).toBe(0);
    const before = vi.mocked(HTMLMediaElement.prototype.play).mock.calls.length;
    fireEvent.keyDown(toggle, { key: 'K' });
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(before + 1);
  });

  it('switches sound, subtitles and speed', async () => {
    const { toggle } = await ready();
    fireEvent.keyDown(toggle, { key: 'm' });
    expect(screen.getByTestId('learning-sound-t1-button')).toHaveAccessibleName('Unmute');
    fireEvent.keyDown(toggle, { key: 'c' });
    expect(screen.getByTestId('learning-captions-t1')).toHaveAccessibleName('Subtitles: हिन्दी');
    fireEvent.keyDown(toggle, { key: '>' });
    expect(screen.getByTestId('learning-speed-t1')).toHaveAccessibleName('Playback speed: 1.25×');
    fireEvent.keyDown(toggle, { key: '<' });
    expect(screen.getByTestId('learning-speed-t1')).toHaveAccessibleName('Playback speed: 1×');
  });

  it('goes full screen with F', async () => {
    const request = vi.fn(() => Promise.resolve());
    set(document, { fullscreenEnabled: true, fullscreenElement: null });
    set(HTMLElement.prototype, { requestFullscreen: request });
    const { toggle } = await ready();
    fireEvent.keyDown(toggle, { key: 'f' });
    expect(request.mock.contexts[0]).toBe(screen.getByTestId('learning-stage-t1'));
    delete (document as unknown as Record<string, unknown>).fullscreenEnabled;
    delete (document as unknown as Record<string, unknown>).fullscreenElement;
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).requestFullscreen;
  });

  it('leaves keys alone that belong to someone else', async () => {
    const { element, toggle } = await ready();
    // Up / Down scroll the reel; volume keys have no control here.
    expect(fireEvent.keyDown(toggle, { key: 'ArrowDown' })).toBe(true);
    // A shortcut with a modifier is the browser's.
    expect(fireEvent.keyDown(toggle, { key: 'l', ctrlKey: true })).toBe(true);
    // Space on a button presses that button.
    expect(fireEvent.keyDown(screen.getByTestId('learning-like-t1-button'), { key: ' ' })).toBe(true);
    // The seek slider keeps its own keys.
    expect(fireEvent.keyDown(screen.getAllByRole('slider', { name: 'Position in the video' })[0], { key: 'l' })).toBe(true);
    // A key that is no shortcut at all.
    expect(fireEvent.keyDown(toggle, { key: 'x' })).toBe(true);
    expect(element.currentTime).toBe(30);
    // The card below is not on screen, so it does not answer.
    const next = await video('t2');
    set(next, { currentTime: 3 });
    expect(fireEvent.keyDown(screen.getByTestId('learning-toggle-t2'), { key: 'l' })).toBe(true);
    expect(next.currentTime).toBe(3);
  });
});

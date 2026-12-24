/**
 * `useLearningPlayer`, wired: each key reaches the part that handles it (full
 * screen, picture in picture, speed, language, loop, the sheets, the picture),
 * what the viewer is told when the browser refuses, how the controls hide and
 * show, and what is reported to the server while the video is watched.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, waitFor } from '@testing-library/react';
import { LEARNING_LOG_PAGE } from '../src/learning-player/learning';
import { LEARNING_PREFS_KEY } from '../src/learning-player/learningPrefs';
import { captureFrame } from '../src/learning-player/learningSnapshot';
import { defineProp, quietLogs } from './helpers/learningHooks';
import { learning, mountPlayer, player, stubMedia } from './helpers/learningPlayerHarness';

vi.mock('../src/learning-player/learningSnapshot', () => ({ captureFrame: vi.fn() }));

let media: ReturnType<typeof stubMedia>;
let logs: ReturnType<typeof quietLogs>;

beforeEach(() => {
  localStorage.clear();
  vi.mocked(captureFrame).mockReset();
  logs = quietLogs();
  media = stubMedia();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const withBoostedBass = () => localStorage.setItem(LEARNING_PREFS_KEY, JSON.stringify({ audio: { bass: true } }));

describe('useLearningPlayer — full screen and picture in picture', () => {
  it('asks the frame (not the video) to go full screen with F', async () => {
    const { frame } = await mountPlayer();
    const request = vi.fn().mockResolvedValue(undefined);
    defineProp(frame, 'requestFullscreen', request);

    fireEvent.keyDown(frame, { key: 'f' });

    expect(request).toHaveBeenCalledTimes(1);
  });

  it('tells the viewer, and logs why, when the browser refuses full screen', async () => {
    const { frame } = await mountPlayer();
    defineProp(frame, 'requestFullscreen', vi.fn().mockRejectedValue(new Error('denied')));

    await act(async () => {
      await player().display.toggleFullscreen();
    });

    expect(player().toast.message?.text).toBe("Full screen isn't available here.");
    expect(logs.warn).toHaveBeenCalledWith(LEARNING_LOG_PAGE, 'fullscreen', { message: 'denied' });
  });

  it('asks the video for picture in picture with I', async () => {
    const { frame, video } = await mountPlayer();
    const request = vi.fn().mockResolvedValue(undefined);
    defineProp(video(), 'requestPictureInPicture', request);

    fireEvent.keyDown(frame, { key: 'i' });

    expect(request).toHaveBeenCalledTimes(1);
  });

  it('tells the viewer, and logs why, when the browser refuses picture in picture', async () => {
    const { video } = await mountPlayer();
    defineProp(video(), 'requestPictureInPicture', vi.fn().mockRejectedValue(new Error('not allowed')));

    await act(async () => {
      await player().display.togglePip();
    });

    expect(player().toast.message?.text).toBe("Picture in picture isn't available here.");
    expect(logs.warn).toHaveBeenCalledWith(LEARNING_LOG_PAGE, 'pip', { message: 'not allowed' });
  });
});

describe('useLearningPlayer — sound effects the browser cannot give', () => {
  it('tells the viewer once when the browser has no Web Audio, and turns the effects off', async () => {
    withBoostedBass();

    await mountPlayer();

    expect(player().audioFx.problem).toBe('unsupported');
    expect(player().toast.message?.text).toBe("Your browser can't change the sound, so the volume boost and sound effects are off.");
  });

  it('tells the viewer when the video\'s host does not allow it, and puts the video back as it was', async () => {
    withBoostedBass();
    vi.stubGlobal('AudioContext', class FakeAudioContext {});
    const { video } = await mountPlayer();
    expect(video().crossOrigin).toBe('anonymous');

    fireEvent.error(video());

    expect(player().audioFx.problem).toBe('cors');
    expect(player().toast.message?.text).toBe("This video's host doesn't allow sound effects, so they are off.");
    expect(video().hasAttribute('crossorigin')).toBe(false);
    expect(media.load).toHaveBeenCalledTimes(2);
  });
});

describe('useLearningPlayer — the keys', () => {
  it('opens and closes the stats and shortcuts sheets with V and ?', async () => {
    const { frame } = await mountPlayer();

    fireEvent.keyDown(frame, { key: 'v' });
    expect(player().panels).toEqual({ transcript: false, stats: true, help: false });
    fireEvent.keyDown(frame, { key: '?' });
    expect(player().panels).toEqual({ transcript: false, stats: true, help: true });
    fireEvent.keyDown(frame, { key: 'v' });
    expect(player().panels.stats).toBe(false);
    act(() => {
      player().togglePanel('transcript');
    });

    expect(player().panels).toEqual({ transcript: true, stats: false, help: true });
  });

  it('changes the speed with > , saves it, puts it on the video and says it', async () => {
    const { frame, video } = await mountPlayer();

    fireEvent.keyDown(frame, { key: '>' });

    expect(player().prefs.rate).toBe(1.25);
    expect(video().playbackRate).toBe(1.25);
    expect(player().toast.message?.text).toBe('Speed 1.25x');
  });

  it('cycles the subtitles with C and keeps the pick', async () => {
    const { frame } = await mountPlayer();
    expect(player().captions.choice).toBe('en');

    fireEvent.keyDown(frame, { key: 'c' });
    expect(player().captions.choice).toBe('hi');
    fireEvent.keyDown(frame, { key: 'c' });
    expect(player().captions.choice).toBe('off');

    expect(JSON.parse(localStorage.getItem(LEARNING_PREFS_KEY) ?? '{}')).toMatchObject({ captions: 'off' });
  });

  it('switches to the other language with E, tells the page and the viewer, and remembers it', async () => {
    const onLanguageChange = vi.fn();
    const hindi = { language: 'hi' as const, video_url: 'https://cdn.test/l1-hi.mp4' };
    const { frame } = await mountPlayer({ props: { learning: learning({ audio_versions: [hindi] }), onLanguageChange } });

    fireEvent.keyDown(frame, { key: 'e' });

    expect(player().source.variant.language).toBe('hi');
    expect(onLanguageChange).toHaveBeenCalledWith('hi');
    expect(player().toast.message?.text).toBe('Now playing in Hindi');
    expect(player().prefs.language).toBe('hi');

    fireEvent.keyDown(frame, { key: 'e' });
    expect(player().source.variant.language).toBe('en');
    expect(player().toast.message?.text).toBe('Now playing in English');
  });

  it('marks a loop with [ and ], jumps back to its start when it reaches the end, and clears it with \\', async () => {
    const { frame, video } = await mountPlayer();
    act(() => {
      player().video.seek(10);
    });
    fireEvent.keyDown(frame, { key: '[' });
    act(() => {
      player().video.seek(20);
    });
    expect(player().video.position).toBe(20);

    fireEvent.keyDown(frame, { key: ']' });

    expect(player().loop.loop).toEqual({ a: 10, b: 20 });
    expect(player().loop.active).toBe(true);
    expect(player().video.position).toBe(10);
    expect(video().currentTime).toBe(10);

    fireEvent.keyDown(frame, { key: '\\' });
    expect(player().loop.active).toBe(false);
    expect(player().loop.loop).toEqual({ a: null, b: null });
  });
});

describe('useLearningPlayer — the picture', () => {
  it('saves the picture with S, named after the video, and says so', async () => {
    vi.mocked(captureFrame).mockResolvedValue(true);
    const { frame, video } = await mountPlayer();

    fireEvent.keyDown(frame, { key: 's' });

    await waitFor(() => expect(player().toast.message?.text).toBe('Picture saved.'));
    expect(captureFrame).toHaveBeenCalledWith(video(), 'Set your venue timings');
  });

  it('says so when the picture cannot be saved', async () => {
    vi.mocked(captureFrame).mockResolvedValue(false);
    const { frame } = await mountPlayer();

    fireEvent.keyDown(frame, { key: 's' });

    await waitFor(() => expect(player().toast.message?.text).toBe("We couldn't save this picture."));
  });

  it('takes no picture, and says nothing, while there is no video on the page', async () => {
    const { frame } = await mountPlayer({ noVideo: true });

    fireEvent.keyDown(frame, { key: 's' });

    expect(captureFrame).not.toHaveBeenCalled();
    expect(player().toast.message).toBeNull();
  });
});

describe('useLearningPlayer — the frame and its controls', () => {
  it('hands the page its frame once it is mounted', async () => {
    const { frame } = await mountPlayer();
    expect(player().container).toBe(frame);
  });

  it('opens the settings menu on the page asked for, and on the main page when none is', async () => {
    await mountPlayer();
    const anchor = document.createElement('button');

    act(() => {
      player().openSettings(anchor, 'speed');
    });
    expect(player().settingsAnchor).toBe(anchor);
    expect(player().settingsView).toBe('speed');

    act(() => {
      player().openSettings(anchor);
    });
    expect(player().settingsView).toBe('main');

    act(() => {
      player().setSettingsAnchor(null);
    });
    expect(player().settingsAnchor).toBeNull();
  });

  it('hides the controls a moment after playing starts, but not while a control has focus or a menu is open', async () => {
    const { video } = await mountPlayer();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    fireEvent.play(video());
    expect(player().idle.visible).toBe(true);
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(player().idle.visible).toBe(false);

    act(() => {
      player().setFocusWithin(true);
    });
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(player().idle.visible).toBe(true);

    act(() => {
      player().setFocusWithin(false);
    });
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(player().idle.visible).toBe(false);

    act(() => {
      player().openSettings(document.createElement('button'));
    });
    expect(player().idle.visible).toBe(true);
  });

  it('shows the controls on any key, even one the player does not use', async () => {
    const { video, frame } = await mountPlayer();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fireEvent.play(video());
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(player().idle.visible).toBe(false);

    fireEvent.keyDown(frame, { key: 'q' });

    expect(player().idle.visible).toBe(true);
  });
});

describe('useLearningPlayer — what is reported while the video is watched', () => {
  const heartbeats = (sent: { name: string; variables: Record<string, unknown> }[]) => sent.filter((operation) => operation.name === 'ReportLearningHeartbeat');

  it('reports the recording being watched, in its language, and calls the page when the server says it is done', async () => {
    const onCompleted = vi.fn();
    const done = { reportLearningHeartbeat: { __typename: 'LearningHeartbeatResult', completed: true, watched_pct: 100, position_sec: 100 } };
    const { video, sent } = await mountPlayer({ props: { trackProgress: undefined, onCompleted }, answers: { ReportLearningHeartbeat: done } });

    fireEvent.ended(video());

    await waitFor(() => expect(onCompleted).toHaveBeenCalledWith('l1'));
    expect(heartbeats(sent)).toHaveLength(1);
    expect(heartbeats(sent)[0]?.variables.input).toMatchObject({ tutorial_id: 'l1', language: 'en', ended: true });
    await waitFor(() => expect(player().heartbeat.completed).toBe(true));
  });

  it('reports nothing for a viewer who is not counted', async () => {
    const { video, sent } = await mountPlayer();

    fireEvent.ended(video());
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(heartbeats(sent)).toEqual([]);
  });
});

/**
 * The subtitles a Learning has (the track chosen, the line at the playhead, the
 * transcript's rows) and what a viewer has played and watched, told to the
 * server once each.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useLearningCaptions } from '../src/learning-player/useLearningCaptions';
import { useLearningProgress } from '../src/learning-player/useLearningProgress';
import type { CaptionChoice } from '@duncit/utils';
import type { SentOperation } from './helpers/learningApollo';
import { apolloWrapper, quietLogs } from './helpers/learningHooks';

afterEach(() => {
  vi.restoreAllMocks();
});

const cue = (text: string) => ({ __typename: 'VideoCaptionCue', start_ms: 1000, end_ms: 4000, text });
const track = (language: string, cues: ReturnType<typeof cue>[]) => ({ __typename: 'VideoCaptionTrack', language, cues });
const TRACKS = { videoCaptions: [track('en', [cue('Open the Venue Studio')]), track('hi', [cue('वेन्यू स्टूडियो खोलें')])] };

describe('useLearningCaptions', () => {
  interface Props {
    id: string;
    position: number;
    preferred: CaptionChoice | null;
  }

  let sent: SentOperation[] = [];
  const mount = (answer: Record<string, unknown> | Error, over: Partial<Props> = {}) => {
    sent = [];
    const initial: Props = { id: 'l1', position: 2, preferred: null, ...over };
    return renderHook((props: Props) => useLearningCaptions(props.id, props.position, props.preferred), {
      initialProps: initial,
      wrapper: apolloWrapper({ LearningCaptions: answer }, sent),
    });
  };
  const loaded = (result: { current: { tracks: readonly unknown[] } }) => waitFor(() => expect(result.current.tracks.length).toBeGreaterThan(0));

  it('has no subtitles while they load', () => {
    const { result } = mount(TRACKS);

    expect(result.current.tracks).toEqual([]);
    expect(result.current.available).toEqual([]);
    expect(result.current.cues).toEqual([]);
    expect(result.current.choice).toBe('off');
    expect(result.current.line).toBeNull();
  });

  it("asks for this video's tracks, and picks the one in the viewer's language", async () => {
    const { result } = mount(TRACKS);
    await loaded(result);

    expect(sent[0]).toMatchObject({ name: 'LearningCaptions', variables: { owner_id: 'l1' } });
    expect(result.current.available).toEqual(['en', 'hi']);
    expect(result.current.choice).toBe('en');
    expect(result.current.line).toBe('Open the Venue Studio');
    expect(result.current.cues.map((row) => row.text)).toEqual(['Open the Venue Studio']);
    expect(result.current.tracks).toHaveLength(2);
  });

  it('shows the line that is on screen at the playhead, and none between lines', async () => {
    const { result, rerender } = mount(TRACKS);
    await loaded(result);

    rerender({ id: 'l1', position: 5, preferred: null });
    expect(result.current.line).toBeNull();
    rerender({ id: 'l1', position: 3.5, preferred: null });
    expect(result.current.line).toBe('Open the Venue Studio');
  });

  it('follows the track the viewer chose, and leaves every track for the download menu when subtitles are off', async () => {
    const { result, rerender } = mount(TRACKS, { preferred: 'hi' });
    await loaded(result);
    expect(result.current.choice).toBe('hi');
    expect(result.current.line).toBe('वेन्यू स्टूडियो खोलें');
    expect(result.current.cues.map((row) => row.text)).toEqual(['वेन्यू स्टूडियो खोलें']);

    rerender({ id: 'l1', position: 2, preferred: 'off' });
    expect(result.current.choice).toBe('off');
    expect(result.current.line).toBeNull();
    expect(result.current.cues).toEqual([]);
    expect(result.current.tracks).toHaveLength(2);
  });

  it('offers no track that has no lines', async () => {
    const { result } = mount({ videoCaptions: [track('en', []), track('hi', [cue('वेन्यू स्टूडियो खोलें')])] });
    await loaded(result);

    expect(result.current.available).toEqual(['hi']);
    expect(result.current.choice).toBe('off');
    expect(result.current.cues).toEqual([]);
  });

  it('asks again for another video', async () => {
    const { result, rerender } = mount(TRACKS);
    await loaded(result);

    rerender({ id: 'l2', position: 2, preferred: null });

    await waitFor(() => expect(sent.map((operation) => operation.variables.owner_id)).toContain('l2'));
  });

  it('logs subtitles that fail to load, and the video still has none to show', async () => {
    const { warn } = quietLogs();
    const { result } = mount(new Error('Captions down'));

    await waitFor(() => expect(warn).toHaveBeenCalledWith('LearningPage', 'captions', { message: expect.stringContaining('Captions down') }));
    expect(result.current.tracks).toEqual([]);
    expect(result.current.choice).toBe('off');
  });
});

describe('useLearningProgress', () => {
  const PLAYED = { recordTutorialPlay: { __typename: 'TutorialActivityResult', tutorial_id: 'l1' } };
  const WATCHED = { markTutorialWatched: { __typename: 'TutorialWatchResult', tutorial_id: 'l1', watched: true } };
  const video = (id: string, watched_by_me = false) => ({ id, watched_by_me });

  let sent: SentOperation[] = [];
  const mount = (answers: Record<string, Record<string, unknown> | Error> = { RecordLearningPlay: PLAYED, MarkLearningWatched: WATCHED }) => {
    sent = [];
    return renderHook(() => useLearningProgress(), { wrapper: apolloWrapper(answers, sent) });
  };
  const count = (name: string) => sent.filter((operation) => operation.name === name).length;

  it('tells the server a video was played once, however often it starts again', async () => {
    const { result } = mount();

    act(() => {
      result.current.onPlay('l1');
      result.current.onPlay('l1');
    });
    await waitFor(() => expect(count('RecordLearningPlay')).toBe(1));
    expect(sent[0]?.variables).toEqual({ tutorial_id: 'l1' });

    act(() => result.current.onPlay('l2'));
    await waitFor(() => expect(count('RecordLearningPlay')).toBe(2));
    expect(sent[1]?.variables).toEqual({ tutorial_id: 'l2' });
  });

  it('logs a play the server could not count, and the player carries on', async () => {
    const { error } = quietLogs();
    const { result } = mount({ RecordLearningPlay: new Error('Down') });

    act(() => result.current.onPlay('l1'));

    await waitFor(() => expect(error).toHaveBeenCalledWith('LearningPage', 'recordPlay', { error: expect.any(Error) }));
  });

  it('counts a finished video once, and shows it as watched without reloading the list', async () => {
    const { result } = mount();
    const learning = video('l1');
    expect(result.current.isWatched(learning)).toBe(false);

    act(() => {
      result.current.onEnded(learning);
      result.current.onEnded(learning);
    });
    await waitFor(() => expect(result.current.isWatched(learning)).toBe(true));

    act(() => result.current.onEnded(learning));
    expect(count('MarkLearningWatched')).toBe(1);
    expect(sent[0]?.variables).toEqual({ tutorial_id: 'l1' });
  });

  it('leaves a video that was already watched alone', () => {
    const { result } = mount();
    const learning = video('l2', true);

    act(() => result.current.onEnded(learning));

    expect(count('MarkLearningWatched')).toBe(0);
    expect(result.current.isWatched(learning)).toBe(true);
  });

  it('asks again the next time when counting failed, and logs it', async () => {
    const { warn } = quietLogs();
    const { result } = mount({ MarkLearningWatched: new Error('Try later') });
    const learning = video('l1');

    act(() => result.current.onEnded(learning));
    await waitFor(() => expect(warn).toHaveBeenCalledWith('LearningPage', 'markWatched', { message: expect.stringContaining('Try later') }));
    expect(result.current.isWatched(learning)).toBe(false);

    act(() => result.current.onEnded(learning));
    await waitFor(() => expect(count('MarkLearningWatched')).toBe(2));
  });

  it('counts a video as watched once it has played far enough, and not before', async () => {
    const { result } = mount();
    const learning = video('l1');

    act(() => result.current.onTime(learning, 89, 100));
    act(() => result.current.onTime(learning, 5, 0));
    expect(count('MarkLearningWatched')).toBe(0);

    act(() => result.current.onTime(learning, 90, 100));
    act(() => result.current.onTime(learning, 95, 100));
    await waitFor(() => expect(result.current.isWatched(learning)).toBe(true));
    expect(count('MarkLearningWatched')).toBe(1);
  });

  it('ticks a video in the list the moment the server says it is done, and only that video', () => {
    const { result } = mount();

    act(() => result.current.markDone('l9'));
    act(() => result.current.markDone('l9'));

    expect(result.current.isWatched(video('l9'))).toBe(true);
    expect(result.current.isWatched(video('l8'))).toBe(false);
    expect(count('MarkLearningWatched')).toBe(0);
  });
});

/**
 * What the composing-hook suites (`useLearningPlayer`) share: the hook mounted
 * the way the player mounts it (a frame, a place marker and a `<video>`, with
 * the key handler on the frame), the Learning rows it plays, and the server's
 * answers for subtitles and watch time.
 */
import { expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { useLearningPlayer, type LearningPlayerModel, type LearningPlayerProps } from '../../src/learning-player/useLearningPlayer';
import type { LearningMyProgress, LearningVideo } from '../../src/learning-player/types';
import type { ScriptedAnswer, SentOperation } from './learningApollo';
import { apolloWrapper, present } from './learningHooks';

export const learning = (over: Partial<LearningVideo> = {}): LearningVideo => ({
  id: 'l1',
  title: 'Set your venue timings',
  description: 'Open hours, breaks and holidays.',
  language: 'en',
  video_url: 'https://cdn.test/l1-en.mp4',
  thumbnail_url: 'https://cdn.test/l1.jpg',
  duration_sec: 100,
  watched_by_me: false,
  audio_versions: [],
  ...over,
});

/** What the viewer has watched: 40 of 100 seconds unless told. */
export const progress = (over: Partial<LearningMyProgress> = {}): LearningMyProgress => ({ position_sec: 40, watched_pct: 40, completed: false, watch_seconds: 40, ...over });

const cue = (text: string) => ({ __typename: 'VideoCaptionCue', start_ms: 1000, end_ms: 4000, text });
const track = (language: string, text: string) => ({ __typename: 'VideoCaptionTrack', language, cues: [cue(text)] });
const CAPTIONS = { videoCaptions: [track('en', 'Open the Venue Studio'), track('hi', 'वेन्यू स्टूडियो खोलें')] };
const BEAT = { reportLearningHeartbeat: { __typename: 'LearningHeartbeatResult', completed: false, watched_pct: 10, position_sec: 5 } };

type HarnessProps = LearningPlayerProps & { noVideo?: boolean };

let latest: LearningPlayerModel | null = null;

function PlayerHarness({ noVideo, ...props }: HarnessProps) {
  const model = useLearningPlayer(props);
  latest = model;
  return (
    <div ref={model.frameRef} data-testid="frame" onKeyDown={model.onKeyDown}>
      <div ref={model.placeRef} />
      {noVideo ? null : <video ref={model.video.ref} src={model.source.source.option.url} data-testid="video" {...model.video.handlers} />}
    </div>
  );
}

/** The hook's latest result: it is read after each act, so it is always the one on screen. */
export const player = (): LearningPlayerModel => present(latest);

/** The `<video>` methods jsdom does not implement: nothing plays, and every call is on record. */
export const stubMedia = () => ({
  play: vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve()),
  pause: vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined),
  load: vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined),
});

interface PlayerSetup {
  props?: Partial<LearningPlayerProps>;
  answers?: Record<string, ScriptedAnswer>;
  /** Mount the frame without a `<video>`. */
  noVideo?: boolean;
}

/**
 * Mounts the player (watch time is not reported unless `props.trackProgress` is
 * given as `undefined`) and waits until its subtitles have loaded, so nothing
 * lands outside `act` later.
 */
export async function mountPlayer({ props = {}, answers = {}, noVideo = false }: PlayerSetup = {}) {
  const fns = { onPlay: vi.fn(), onTime: vi.fn(), onEnded: vi.fn() };
  const sent: SentOperation[] = [];
  const all: HarnessProps = { learning: learning(), autoPlay: false, trackProgress: false, ...fns, ...props, noVideo };
  const view = render(<PlayerHarness {...all} />, { wrapper: apolloWrapper({ LearningCaptions: CAPTIONS, ReportLearningHeartbeat: BEAT, ...answers }, sent) });
  await waitFor(() => expect(player().captions.available).toEqual(['en', 'hi']));
  return {
    fns,
    sent,
    frame: screen.getByTestId('frame'),
    video: () => screen.getByTestId<HTMLVideoElement>('video'),
    rerender: (patch: Partial<LearningPlayerProps>) => view.rerender(<PlayerHarness {...all} {...patch} />),
  };
}

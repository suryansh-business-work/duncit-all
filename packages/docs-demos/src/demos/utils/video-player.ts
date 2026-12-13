import {
  activeCue,
  bufferedFraction,
  captionState,
  cuesToVtt,
  formatTutorialDuration,
  nextCaptionChoice,
  nextPlaybackRate,
  parseVtt,
  pickCaptionLanguage,
  playerKeyAction,
  playlistProgress,
  seekBy,
  stepPlaybackRate,
  toCaptionChoice,
  TUTORIAL_CAPTION_LABEL_KEYS,
  TUTORIAL_SEEK_STEP,
  type CaptionLanguage,
} from '@duncit/utils';
import { defineDemo, type PackageDemo } from '../../types';

interface VideoPlayerMock {
  /** A caption file as an editor pastes it (WebVTT or SRT). */
  vtt: string;
  /** The playhead and the video's length, in seconds. */
  position: number;
  duration: number;
  /** What the browser reports as loaded, in seconds. */
  buffered: { start: number; end: number }[];
  rate: number;
  /** A `KeyboardEvent.key` the member pressed. */
  key: string;
  /** Tracks that are READY, the member's saved choice and the UI language. */
  available: CaptionLanguage[];
  /** The saved choice as storage hands it back — any string; unknown values count as nothing saved. */
  preferred: string | null;
  uiLanguage: string;
  /** The playlist, what the member has watched and what is playing. */
  playlist: string[];
  watched: string[];
  currentId: string | null;
}

export const videoPlayerDemos: PackageDemo[] = [
  defineDemo<VideoPlayerMock>({
    id: 'video-player',
    title: 'video-player — captions, speed, seeking, keys and playlist progress for the common player',
    note:
      'vtt accepts WebVTT and SRT: change position to 4.2 and the caption on screen changes. key is any KeyboardEvent.key ("K" works like "k"). Set preferred to "off" and captions stay off; set it to null (or junk) and the UI language picks the track. captionsAfterCcTap is what one tap on CC shows next.',
    mock: {
      vtt: 'WEBVTT\n\n00:00:01.000 --> 00:00:04.000\nWelcome to <b>Duncit</b>\n\n2\n00:00:04,000 --> 00:00:07,500\nPick a pod near you',
      position: 2.5,
      duration: 95,
      buffered: [{ start: 0, end: 30 }],
      rate: 1,
      key: 'ArrowRight',
      available: ['en', 'hi'],
      preferred: null,
      uiLanguage: 'hi-IN',
      playlist: ['intro', 'join', 'host'],
      watched: ['intro'],
      currentId: 'join',
    },
    compute: ({ vtt, position, duration, buffered, rate, key, available, preferred, uiLanguage, playlist, watched, currentId }) => {
      const cues = parseVtt(vtt);
      const captions = pickCaptionLanguage(available, toCaptionChoice(preferred), uiLanguage);
      return {
        cues,
        onScreen: activeCue(cues, position * 1000)?.text ?? null,
        asVtt: cuesToVtt(cues),
        time: `${formatTutorialDuration(position)} / ${formatTutorialDuration(duration)}`,
        loadedBar: bufferedFraction(buffered, duration, position),
        keyAction: playerKeyAction(key),
        afterForward: seekBy(position, TUTORIAL_SEEK_STEP, duration),
        afterBack: seekBy(position, -TUTORIAL_SEEK_STEP, duration),
        speedButton: nextPlaybackRate(rate),
        slower: stepPlaybackRate(rate, -1),
        faster: stepPlaybackRate(rate, 1),
        captions,
        captionsLabelKey: TUTORIAL_CAPTION_LABEL_KEYS[captions],
        captionsAfterCcTap: nextCaptionChoice(available, captions),
        onScreenForPlayer: captionState([{ language: available[0] ?? 'en', cues }], toCaptionChoice(preferred), uiLanguage, position * 1000),
        playlist: playlistProgress(playlist, new Set(watched), currentId),
      };
    },
  }),
];

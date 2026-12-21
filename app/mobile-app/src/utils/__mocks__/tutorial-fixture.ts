import { TutorialLanguage } from '@/generated/graphql/graphql';
import type { TutorialItem } from '@/hooks/useTutorialFeed';

export const tutorialItem = (over: Partial<TutorialItem> = {}): TutorialItem => ({
  id: 't1',
  title: 'Join a pod',
  description: 'Open a pod and tap Join.',
  topic: 'joining',
  language: TutorialLanguage.En,
  video_url: 'https://ik.imagekit.io/duncit/a.mp4',
  audio_versions: [],
  thumbnail_url: 'https://ik.imagekit.io/duncit/a.jpg',
  duration_sec: 125,
  like_count: 4,
  comment_count: 2,
  view_count: 30,
  share_count: 1,
  save_count: 6,
  helpful_count: 7,
  not_helpful_count: 1,
  liked_by_me: false,
  watched_by_me: false,
  saved_by_me: false,
  helpful_by_me: null,
  ...over,
});

type Listener = (event: Record<string, unknown>) => void;

/** An expo-video player the test can drive: it keeps the listeners and what it was told. */
export function fakePlayer() {
  const listeners = new Map<string, Set<Listener>>();
  const player = {
    loop: true,
    muted: false,
    volume: 1,
    playing: false,
    currentTime: 0,
    duration: 0,
    playbackRate: 1,
    timeUpdateEventInterval: 0,
    play: jest.fn(),
    pause: jest.fn(),
    replay: jest.fn(),
    replaceAsync: jest.fn(() => Promise.resolve()),
    addListener: jest.fn((name: string, listener: Listener) => {
      const set = listeners.get(name) ?? new Set<Listener>();
      set.add(listener);
      listeners.set(name, set);
      return { remove: () => set.delete(listener) };
    }),
    emit: (name: string, event: Record<string, unknown> = {}) =>
      listeners.get(name)?.forEach((listener) => listener(event)),
    listening: () => [...listeners.values()].reduce((sum, set) => sum + set.size, 0),
  };
  return player;
}

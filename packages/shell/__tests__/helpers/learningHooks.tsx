/**
 * What the Learning player's hook suites share: Apollo answering by operation
 * name, a `<video>`-shaped event target, loaded ranges, and the logger kept
 * quiet (and readable) for the rows a hook writes.
 */
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { ApolloClient, InMemoryCache } from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import { LEARNING_LOGGER } from '../../src/learning-player/learning';
import { scriptedLink, type ScriptedAnswer, type SentOperation } from './learningApollo';

/** The provider `renderHook` and `render` take as `wrapper`; `sent` collects every operation. */
export function apolloWrapper(answers: Readonly<Record<string, ScriptedAnswer>>, sent: SentOperation[] = []) {
  const client = new ApolloClient({ link: scriptedLink(answers, sent), cache: new InMemoryCache() });
  return function LearningApolloWrapper({ children }: { children: ReactNode }) {
    return <ApolloProvider client={client}>{children}</ApolloProvider>;
  };
}

/** The loaded stretches of a video, as `video.buffered` reads them. */
export const timeRanges = (pairs: readonly (readonly [number, number])[]): TimeRanges => ({
  length: pairs.length,
  start: (index: number) => pairs[index]?.[0] ?? 0,
  end: (index: number) => pairs[index]?.[1] ?? 0,
});

/** Keeps the rows a hook logs out of the output, and hands them back to assert on. */
export const quietLogs = () => ({
  debug: vi.spyOn(LEARNING_LOGGER, 'debug').mockImplementation(() => undefined),
  warn: vi.spyOn(LEARNING_LOGGER, 'warn').mockImplementation(() => undefined),
  error: vi.spyOn(LEARNING_LOGGER, 'error').mockImplementation(() => undefined),
});

/** Sets a property jsdom never fills in itself (`buffered`, `currentSrc`, …) on one element. */
export const defineProp = (target: object, name: string, value: unknown) => Object.defineProperty(target, name, { configurable: true, value });

/** A `<video>`'s numbers on a plain element: it takes the same events, and jsdom never fires a media event by itself. */
export type FakeVideo = HTMLDivElement & { currentTime: number; paused: boolean; playbackRate: number; muted: boolean; volume: number };

export const fakeVideo = (): FakeVideo =>
  Object.assign(document.createElement('div'), { currentTime: 0, paused: true, playbackRate: 1, muted: false, volume: 1 });

/** A fake element handed to a hook that asks for a `<video>`. */
export const asVideo = (fake: object): HTMLVideoElement => fake as HTMLVideoElement;

/** Fires a plain event (`play`, `seeking`, `visibilitychange`, …) at an element or the document. */
export const dispatch = (target: EventTarget, name: string) => target.dispatchEvent(new Event(name));

/** A value a test has just set up: it throws, instead of asserting non-null, when it is missing. */
export function present<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('The test expected this value to exist');
  return value;
}

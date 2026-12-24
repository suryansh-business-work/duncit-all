/**
 * An Apollo client for the Learning player suites that answers each operation
 * BY NAME, whatever its variables, and records every operation it was sent —
 * the suites assert on what the player asked the server, not on how a mock
 * spells its variables.
 */
import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { ApolloClient, ApolloLink, InMemoryCache } from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import { Observable } from '@apollo/client/utilities';

export type ScriptedResult = Record<string, unknown> | Error;
export type ScriptedAnswer = ScriptedResult | ((variables: Record<string, unknown>) => ScriptedResult);

export interface SentOperation {
  name: string;
  variables: Record<string, unknown>;
}

/** An answer that never arrives: the screen stays in its loading state. */
export const STAY_PENDING = new Error('stay-pending');

export function scriptedLink(answers: Readonly<Record<string, ScriptedAnswer>>, sent: SentOperation[]): ApolloLink {
  return new ApolloLink((operation) => {
    const name = operation.operationName ?? '';
    sent.push({ name, variables: operation.variables });
    return new Observable((observer) => {
      const script = answers[name];
      const answer = typeof script === 'function' ? script(operation.variables) : script;
      if (answer === STAY_PENDING) return;
      Promise.resolve().then(() => {
        if (answer === undefined) {
          observer.error(new Error(`No scripted answer for ${name}`));
          return;
        }
        if (answer instanceof Error) observer.next({ errors: [{ message: answer.message }] });
        else observer.next({ data: answer });
        observer.complete();
      });
    });
  });
}

/** Renders `ui` under a client answering from `answers`; `sent` collects every operation. */
export function renderWithLearningApollo(ui: ReactElement, answers: Readonly<Record<string, ScriptedAnswer>>, sent: SentOperation[] = []) {
  const client = new ApolloClient({ link: scriptedLink(answers, sent), cache: new InMemoryCache() });
  // The player reads the theme (breakpoints), as it always has inside a console.
  return render(
    <ThemeProvider theme={createTheme()}>
      <ApolloProvider client={client}>{ui}</ApolloProvider>
    </ThemeProvider>,
  );
}

/** A Learning row as the server sends it. */
export const learningRow = (id: string, over: Record<string, unknown> = {}) => ({
  __typename: 'Tutorial',
  id,
  title: `Video ${id}`,
  description: `How ${id} works`,
  language: 'en',
  video_url: `https://cdn.test/${id}.mp4`,
  thumbnail_url: `https://cdn.test/${id}.jpg`,
  duration_sec: 125,
  watched_by_me: false,
  audio_versions: [],
  ...over,
});

/** The `<video>` inside the player. */
export const playerVideo = (player: HTMLElement) => {
  const video = player.querySelector('video');
  if (!video) throw new Error('the player has no video');
  return video;
};

/** Sets a media property jsdom never fills in itself (`duration`, `paused`). */
export const setReadOnly = (video: HTMLVideoElement, name: 'duration' | 'paused', value: number | boolean) =>
  Object.defineProperty(video, name, { configurable: true, value });

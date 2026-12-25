/**
 * Renders a Learning console screen the way the console mounts it: an Apollo
 * client that answers each operation BY NAME (recording what it was sent), a
 * router at `route`, and the current location printed for URL assertions.
 */
import type { ReactNode } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { ApolloClient, ApolloLink, InMemoryCache } from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import { Observable } from '@apollo/client/utilities';

export type ScriptedResult = Record<string, unknown> | Error;
export type ScriptedAnswer = ScriptedResult | ((variables: Record<string, unknown>) => ScriptedResult);

export interface SentOperation {
  name: string;
  variables: Record<string, unknown>;
}

/** A refusal the server sends with its error code (FORBIDDEN, NOT_FOUND...). */
export const codedError = (code: string): Error => Object.assign(new Error(code), { code });

/** An answer that never arrives: the screen stays in its loading state. */
export const STAY_PENDING = new Error('stay-pending');

function scriptedLink(answers: Readonly<Record<string, ScriptedAnswer>>, sent: SentOperation[]): ApolloLink {
  return new ApolloLink((operation) => {
    const name = operation.operationName ?? '';
    sent.push({ name, variables: operation.variables });
    return new Observable((observer) => {
      const script = answers[name] ?? (name === 'PublicAppSettings' ? { publicAppSettings: null } : undefined);
      const answer = typeof script === 'function' ? script(operation.variables) : script;
      if (answer === STAY_PENDING) return;
      Promise.resolve().then(() => {
        if (answer === undefined) {
          observer.error(new Error(`No scripted answer for ${name}`));
          return;
        }
        if (answer instanceof Error) {
          const code = (answer as Error & { code?: string }).code;
          observer.next({ errors: [{ message: answer.message, ...(code ? { extensions: { code } } : {}) }] });
        } else observer.next({ data: answer });
        observer.complete();
      });
    });
  });
}

function Location() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

export function renderScreen(ui: ReactNode, answers: Readonly<Record<string, ScriptedAnswer>>, route = '/', sent: SentOperation[] = []) {
  const client = new ApolloClient({ link: scriptedLink(answers, sent), cache: new InMemoryCache() });
  return render(
    <ApolloProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        {ui}
        <Location />
      </MemoryRouter>
    </ApolloProvider>,
  );
}

export const sentNamed = (sent: SentOperation[], name: string) => sent.filter((operation) => operation.name === name);

/** The staff portals list as the server answers it. */
export const portalsAnswer = (portals: { portal: string; label: string | null; count: number }[]) => ({
  staffLearningPortals: portals.map((portal) => ({ __typename: 'StaffLearningPortal', ...portal })),
});

/** A staff Learning row as the server sends it. */
export const staffRow = (id: string, over: Record<string, unknown> = {}) => ({
  __typename: 'Tutorial',
  id,
  title: `Video ${id}`,
  description: `How ${id} works`,
  language: 'en',
  video_url: `https://cdn.test/${id}.mp4`,
  thumbnail_url: `https://cdn.test/${id}.jpg`,
  duration_sec: 125,
  watched_by_me: false,
  playlist: null,
  only_language: null,
  audio_versions: [],
  chapters: [],
  ...over,
});

export const staffPage = (rows: unknown[], hasMore = false, page = 1) => ({
  staffLearnings: { __typename: 'TutorialPage', rows, page, has_more: hasMore },
});

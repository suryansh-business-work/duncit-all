/**
 * Fixtures for the Learning comments suites: a comment as the server sends it,
 * a page of them, and a render that answers each operation by its name.
 */
import type { ReactElement, ReactNode } from 'react';
import { ApolloClient, InMemoryCache } from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import { renderWithLearningApollo, scriptedLink, type ScriptedAnswer, type SentOperation } from './learningApollo';
import type { LearningCommentItem } from '../../src/learning-comments/types';

// jsdom has no scrollIntoView, which a highlighted comment calls on itself.
Element.prototype.scrollIntoView ??= () => undefined;

export const TUTORIAL = 'tut1';

/** The admin's clock in every suite: comments are aged against this instant. */
export const SERVER_NOW = new Date('2026-12-24T12:00:00.000Z');

/** A comment with the plain fields the screen reads. */
export function comment(id: string, over: Partial<LearningCommentItem> = {}): LearningCommentItem {
  return {
    id,
    tutorial_id: TUTORIAL,
    parent_id: null,
    depth: 0,
    text: `Text of ${id}`,
    reply_count: 0,
    like_count: 0,
    share_count: 0,
    liked_by_me: false,
    mine: false,
    edited: false,
    removed: false,
    author_name: `Author ${id}`,
    author_avatar: null,
    created_at: '2026-12-24T11:55:00.000Z',
    updated_at: '2026-12-24T11:55:00.000Z',
    ...over,
  };
}

/** The same comment as the GraphQL wire carries it. */
export const wire = (item: LearningCommentItem) => ({ __typename: 'TutorialComment', ...item });

/** A `tutorialComments` answer. */
export const pageOf = (rows: LearningCommentItem[], over: Record<string, unknown> = {}) => ({
  tutorialComments: { __typename: 'TutorialCommentPage', rows: rows.map(wire), total: rows.length, page: 1, page_size: 20, has_more: false, ...over },
});

/** Renders `ui` under a client answering each operation by name; `sent` collects every operation. */
export const renderThread = (ui: ReactElement, answers: Readonly<Record<string, ScriptedAnswer>>, sent: SentOperation[] = []) =>
  renderWithLearningApollo(ui, answers, sent);

/** Every operation of a given name that was sent. */
export const sentNamed = (sent: readonly SentOperation[], name: string) => sent.filter((operation) => operation.name === name);

/** A real Apollo client answering by operation name, and the wrapper that provides it to a hook under test. */
export function commentsClient(answers: Readonly<Record<string, ScriptedAnswer>>, sent: SentOperation[] = []) {
  const client = new ApolloClient({ link: scriptedLink(answers, sent), cache: new InMemoryCache() });
  const wrapper = ({ children }: { children: ReactNode }) => <ApolloProvider client={client}>{children}</ApolloProvider>;
  return { client, wrapper };
}

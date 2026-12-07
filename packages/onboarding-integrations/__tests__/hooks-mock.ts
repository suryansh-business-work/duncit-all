import type { DocumentNode } from 'graphql';
import { useState } from 'react';
import { vi, type Mock } from 'vitest';

/**
 * Apollo's hooks answered from a table the test fills in. What each panel
 * does with an answer (show it, refetch, say so) is what is under test, not
 * Apollo's cache. Wire it in with:
 *   vi.mock('@apollo/client/react', async (io) => ({ ...(await io()), ...(await import('./hooks-mock')).hooks }));
 */
interface QueryAnswer {
  data?: unknown;
  loading?: boolean;
  error?: Error;
}

type Mutate = (options?: { variables?: Record<string, unknown> }) => Promise<unknown>;

const queries = new Map<DocumentNode, QueryAnswer>();
const lazy = new Map<DocumentNode, QueryAnswer>();
const mutations = new Map<DocumentNode, Mock<Mutate>>();
export const mutationOptions = new Map<DocumentNode, unknown>();

export function answerQuery(document: DocumentNode, answer: QueryAnswer): void {
  queries.set(document, answer);
}

/** What a lazy query reports once it has been fired. */
export function answerLazy(document: DocumentNode, answer: QueryAnswer): void {
  lazy.set(document, answer);
}

export function mutationOf(document: DocumentNode): Mock<Mutate> {
  let mutate = mutations.get(document);
  if (!mutate) {
    mutate = vi.fn<Mutate>(async () => ({ data: {} }));
    mutations.set(document, mutate);
  }
  return mutate;
}

export function resetApollo(): void {
  queries.clear();
  lazy.clear();
  mutations.clear();
  mutationOptions.clear();
}

export const fakeClient = { query: vi.fn() };

function useLazyQuery(document: DocumentNode) {
  const [fired, setFired] = useState(false);
  const answer = fired ? (lazy.get(document) ?? {}) : {};
  const fire = vi.fn(async () => setFired(true));
  return [fire, { data: answer.data, loading: answer.loading ?? false, error: answer.error, called: fired }] as const;
}

export const hooks = {
  useQuery: (document: DocumentNode) => {
    const answer = queries.get(document) ?? {};
    return { data: answer.data, loading: answer.loading ?? false, error: answer.error, refetch: vi.fn() };
  },
  useLazyQuery,
  useMutation: (document: DocumentNode, options?: unknown) => {
    mutationOptions.set(document, options);
    return [mutationOf(document), { loading: false }];
  },
  useApolloClient: () => fakeClient,
};

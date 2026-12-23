import type { DocumentNode } from 'graphql';
import { vi, type Mock } from 'vitest';

/**
 * Apollo's hooks answered from a table the test fills in: what a panel does
 * with an answer is under test here, not Apollo's cache. Wire it in with:
 *   vi.mock('@apollo/client/react', async () => (await import('./hooks-mock')).hooks);
 */
type Variables = Record<string, unknown>;
interface Answer {
  data?: unknown;
  loading?: boolean;
  error?: Error;
}
interface Options {
  variables?: Variables;
  skip?: boolean;
  pollInterval?: number;
  fetchPolicy?: string;
}

const queries = new Map<DocumentNode, Answer | ((variables: Variables) => Answer)>();
const mutations = new Map<DocumentNode, Mock>();
const refetches = new Map<DocumentNode, Mock>();

/** The options each mutation hook was set up with, and the mutations that report loading. */
export const mutationSetup = new Map<DocumentNode, Variables | undefined>();
export const busy = new Set<DocumentNode>();
/** The options each query was last asked with. */
export const asked = new Map<DocumentNode, Options>();
export const polling = { start: vi.fn(), stop: vi.fn() };
export const client = { query: vi.fn() };

export const answer = (document: DocumentNode, with_: Answer | ((variables: Variables) => Answer)) => queries.set(document, with_);

const mockIn = (store: Map<DocumentNode, Mock>, document: DocumentNode, make: () => Mock): Mock => {
  const known = store.get(document) ?? make();
  store.set(document, known);
  return known;
};
export const mutationOf = (document: DocumentNode) => mockIn(mutations, document, () => vi.fn(async () => ({ data: {} })));
export const refetchOf = (document: DocumentNode) => mockIn(refetches, document, () => vi.fn(async () => ({})));

export function resetApollo(): void {
  queries.clear();
  mutations.clear();
  refetches.clear();
  asked.clear();
  mutationSetup.clear();
  busy.clear();
  polling.start.mockReset();
  polling.stop.mockReset();
  client.query.mockReset();
}

export const hooks = {
  useQuery: (document: DocumentNode, options: Options = {}) => {
    asked.set(document, options);
    const found = options.skip ? {} : (queries.get(document) ?? {});
    const { data, loading = false, error } = typeof found === 'function' ? found(options.variables ?? {}) : found;
    return { data, loading, error, refetch: refetchOf(document), startPolling: polling.start, stopPolling: polling.stop };
  },
  useMutation: (document: DocumentNode, options?: Variables) => {
    mutationSetup.set(document, options);
    return [mutationOf(document), { loading: busy.has(document) }];
  },
  useApolloClient: () => client,
};

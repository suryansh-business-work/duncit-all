import { makeContext } from '@test/harness';
import { searchEngineResolvers } from '../../searchEngine.resolver';
import { searchEngineService } from '../../searchEngine.service';

jest.mock('../../searchEngine.service', () => ({
  searchEngineService: Object.fromEntries(
    ['overview', 'compare', 'setMode', 'setSynonyms', 'rebuild', 'rollBack', 'retryFailures'].map((name) => [name, jest.fn(async () => name)])
  ),
}));

const { Query: Q, Mutation: M } = searchEngineResolvers;
type Resolver = (parent: unknown, args: never, ctx: ReturnType<typeof makeContext>) => Promise<unknown>;

const OPERATIONS: [string, Resolver, Record<string, unknown>, keyof typeof searchEngineService, unknown[]][] = [
  ['searchEngineOverview', Q.searchEngineOverview as Resolver, {}, 'overview', []],
  ['searchEngineCompare', Q.searchEngineCompare as Resolver, { entity: 'Club' }, 'compare', ['Club']],
  ['setSearchEngineMode', M.setSearchEngineMode as Resolver, { mode: 'MONGO' }, 'setMode', ['MONGO']],
  ['setSearchEngineSynonyms', M.setSearchEngineSynonyms as Resolver, { groups: [['a', 'b']] }, 'setSynonyms', [[['a', 'b']]]],
  ['rebuildSearchIndexes', M.rebuildSearchIndexes as Resolver, { entities: null }, 'rebuild', [null]],
  ['rollBackSearchIndex', M.rollBackSearchIndex as Resolver, { entity: 'Club' }, 'rollBack', ['Club']],
  ['retrySearchFailures', M.retrySearchFailures as Resolver, {}, 'retryFailures', []],
];

describe.each(OPERATIONS)('%s', (_name, resolver, args, method, passed) => {
  it.each(['TECH_MANAGER', 'SUPER_ADMIN'])('answers a %s', async (role) => {
    await expect(resolver({}, args as never, makeContext({ id: 'u', roles: [role] }))).resolves.toBe(method);
    expect(searchEngineService[method]).toHaveBeenCalledWith(...passed);
  });

  it.each([
    ['a finance manager', makeContext({ id: 'f', roles: ['FINANCE_MANAGER'] })],
    ['a member', makeContext({ id: 'm', roles: ['USER'] })],
    ['nobody signed in', makeContext(null)],
  ])('refuses %s before doing anything', (_who, ctx) => {
    expect(() => resolver({}, args as never, ctx)).toThrow();
    expect(searchEngineService[method]).not.toHaveBeenCalled();
  });
});

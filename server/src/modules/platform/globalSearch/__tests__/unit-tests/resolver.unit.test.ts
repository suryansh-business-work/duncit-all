import type { ApolloServer } from '@apollo/server';
import type { GraphQLContext } from '@context';
import { requireAuth } from '@middleware/rbac';
import { watchClientPresence } from '@utils/clientPresence';
import { globalSearchApollo, registerGlobalSearchApollo } from '../../globalSearch.apollo';
import { askGlobalSearchAi } from '../../globalSearch.ai';
import { globalSearchResolvers } from '../../globalSearch.resolver';
import { searchEverywhere } from '../../globalSearch.service';

jest.mock('@middleware/rbac', () => ({ requireAuth: jest.fn() }));
jest.mock('@utils/clientPresence', () => ({ watchClientPresence: jest.fn() }));
jest.mock('../../globalSearch.service', () => ({ searchEverywhere: jest.fn() }));
jest.mock('../../globalSearch.ai', () => ({ askGlobalSearchAi: jest.fn() }));

const auth = requireAuth as jest.Mock;
const search = searchEverywhere as jest.Mock;
const ask = askGlobalSearchAi as jest.Mock;

describe('globalSearchApollo', () => {
  it('refuses to hand out a server that was never registered, then returns the registered one', () => {
    expect(() => globalSearchApollo()).toThrow('registerGlobalSearchApollo');
    const server = { name: 'apollo' } as unknown as ApolloServer<GraphQLContext>;
    registerGlobalSearchApollo(server);
    expect(globalSearchApollo()).toBe(server);
  });
});

describe('global search resolvers', () => {
  const user = { id: 'u1' };
  const ctx = { req: { id: 'req' }, res: { id: 'res' } } as unknown as GraphQLContext;

  beforeEach(() => {
    auth.mockReturnValue(user);
    (watchClientPresence as jest.Mock).mockReturnValue(() => false);
    search.mockResolvedValue({ text: 'asha' });
    ask.mockResolvedValue({ question: 'q' });
  });

  it('globalSearch cleans the text, clamps the group size and runs as the signed-in person', async () => {
    await globalSearchResolvers.Query.globalSearch({}, { query: '  asha   k ', per_group: 99, portals: ['crm'] }, ctx);
    const request = search.mock.calls[0][0];
    expect(request).toMatchObject({ user, text: 'asha k', perGroup: 10, portals: ['crm'] });
    expect(request.caller).toMatchObject({ user, req: ctx.req, res: ctx.res });
    expect(request.caller.apollo).toBeDefined();
    expect(request.caller.isClientGone()).toBe(false);
  });

  it('globalSearch rejects a too-short query before reading anything', () => {
    expect(() => globalSearchResolvers.Query.globalSearch({}, { query: 'a' }, ctx)).toThrow('Type at least 2 characters');
    expect(search).not.toHaveBeenCalled();
  });

  it('globalSearch needs a signed-in person', () => {
    auth.mockImplementation(() => {
      throw new Error('Unauthenticated');
    });
    expect(() => globalSearchResolvers.Query.globalSearch({}, { query: 'asha' }, ctx)).toThrow('Unauthenticated');
    expect(search).not.toHaveBeenCalled();
  });

  it('globalSearchAi passes the question and the default group size to the planner', async () => {
    await globalSearchResolvers.Query.globalSearchAi({}, { question: 'leads in Lucknow' }, ctx);
    expect(ask.mock.calls[0][0]).toMatchObject({ user, question: 'leads in Lucknow', perGroup: 5 });
  });

  it('globalSearchAi needs a signed-in person', () => {
    auth.mockImplementation(() => {
      throw new Error('Unauthenticated');
    });
    expect(() => globalSearchResolvers.Query.globalSearchAi({}, { question: 'x y' }, ctx)).toThrow('Unauthenticated');
    expect(ask).not.toHaveBeenCalled();
  });
});

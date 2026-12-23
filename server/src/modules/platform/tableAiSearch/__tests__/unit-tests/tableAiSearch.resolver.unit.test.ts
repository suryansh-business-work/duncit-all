import type { GraphQLContext } from '@context';
import { tableAiSearchResolvers } from '../../tableAiSearch.resolver';
import { tableAiSearchService } from '../../tableAiSearch.service';
import { tableAiSearchTypeDefs } from '../../tableAiSearch.schema';

jest.mock('../../tableAiSearch.service', () => ({ tableAiSearchService: { interpret: jest.fn() } }));

const input = { table: 'orders', text: 'pending', columns: [{ field: 'status', label: 'Status', type: 'text' }] };
const signedIn = { user: { id: 'u1', email: 'a@b.c', roles: [] } } as unknown as GraphQLContext;

describe('tableAiSearch resolver', () => {
  it('runs the search as the signed-in person', async () => {
    (tableAiSearchService.interpret as jest.Mock).mockResolvedValue({ search: 'x', filters: [], summary: '' });
    const result = await tableAiSearchResolvers.Query.tableAiSearch(null, { input }, signedIn);
    expect(tableAiSearchService.interpret).toHaveBeenCalledWith(signedIn.user, { input });
    expect(result).toEqual({ search: 'x', filters: [], summary: '' });
  });

  it('refuses a caller who is not signed in, without reaching the model', async () => {
    expect(() => tableAiSearchResolvers.Query.tableAiSearch(null, { input }, { user: null } as unknown as GraphQLContext)).toThrow();
    expect(tableAiSearchService.interpret).not.toHaveBeenCalled();
  });

  it('declares the query it answers', () => {
    expect(tableAiSearchTypeDefs).toContain('tableAiSearch(input: TableAiSearchInput!): TableAiSearchResult!');
  });
});

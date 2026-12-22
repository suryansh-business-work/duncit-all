import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TableAiSearchApi, TableChangeLogApi } from '@duncit/table';

const { client } = vi.hoisted(() => ({ client: { query: vi.fn() } }));

vi.mock('@apollo/client/react', () => ({ useApolloClient: () => client }));

const { useTableAiSearchApi, useTableChangeLogApi } = await import('@duncit/table');
const { TableAiSearchProvider, TABLE_AI_SEARCH } = await import('../src/change-logs/TableAiSearchProvider');
const { TableToolsProvider } = await import('../src/change-logs/TableToolsProvider');

const seen: { ai: TableAiSearchApi | null; log: TableChangeLogApi | null } = { ai: null, log: null };

function Probe() {
  seen.ai = useTableAiSearchApi();
  seen.log = useTableChangeLogApi();
  return null;
}

const REQUEST = {
  table: 'orders',
  text: 'pending of asha',
  columns: [
    { field: 'name', label: 'Name', type: 'text' as const },
    { field: 'status', label: 'Status', type: 'enum' as const, options: [{ value: 'PENDING', label: 'Pending' }] },
  ],
};

beforeEach(() => {
  seen.ai = null;
  seen.log = null;
  client.query.mockReset();
});

describe('TableAiSearchProvider', () => {
  it('gives grids no AI search until someone is signed in', () => {
    render(
      <TableAiSearchProvider enabled={false}>
        <Probe />
      </TableAiSearchProvider>,
    );
    expect(seen.ai).toBeNull();
  });

  it('sends the grid’s columns and the typed words, and hands back the table’s own filters', async () => {
    client.query.mockResolvedValue({
      data: {
        tableAiSearch: {
          search: 'asha',
          summary: 'Pending for Asha',
          filters: [
            { field: 'status', op: 'in', value: null, values: ['PENDING'] },
            { field: 'name', op: 'regex', value: '.*', values: null },
          ],
        },
      },
    });
    render(
      <TableAiSearchProvider enabled>
        <Probe />
      </TableAiSearchProvider>,
    );

    await expect(seen.ai?.interpret(REQUEST)).resolves.toEqual({
      search: 'asha',
      summary: 'Pending for Asha',
      filters: [{ field: 'status', op: 'in', values: ['PENDING'] }],
    });
    expect(client.query).toHaveBeenCalledWith({
      query: TABLE_AI_SEARCH,
      variables: {
        input: {
          table: 'orders',
          text: 'pending of asha',
          columns: [
            { field: 'name', label: 'Name', type: 'text', options: undefined },
            { field: 'status', label: 'Status', type: 'enum', options: [{ value: 'PENDING', label: 'Pending' }] },
          ],
        },
      },
      fetchPolicy: 'network-only',
    });
  });

  it('fails when the server answers with no data, and when it refuses', async () => {
    render(
      <TableAiSearchProvider enabled>
        <Probe />
      </TableAiSearchProvider>,
    );
    client.query.mockResolvedValueOnce({ data: undefined });
    await expect(seen.ai?.interpret(REQUEST)).rejects.toThrow('no data');
    client.query.mockRejectedValueOnce(new Error('AI usage limit reached'));
    await expect(seen.ai?.interpret(REQUEST)).rejects.toThrow('AI usage limit reached');
  });
});

describe('TableToolsProvider', () => {
  it('gives grids both the change log and the AI search once someone is signed in', () => {
    render(
      <TableToolsProvider enabled detailed>
        <Probe />
      </TableToolsProvider>,
    );
    expect(seen.ai).not.toBeNull();
    expect(seen.log?.detailed).toBe(true);
  });

  it('gives grids neither before that', () => {
    render(
      <TableToolsProvider enabled={false} detailed={false}>
        <Probe />
      </TableToolsProvider>,
    );
    expect(seen.ai).toBeNull();
    expect(seen.log).toBeNull();
  });
});

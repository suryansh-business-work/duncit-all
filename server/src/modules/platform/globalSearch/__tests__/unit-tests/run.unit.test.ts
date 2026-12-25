import { executeAsUser, type UserCaller } from '@utils/execute-as-user';
import { logs } from '@observability/log';
import { GLOBAL_SEARCH_RATE_LIMIT_CLIENT, PROVIDER_TIMEOUT_MS } from '../../globalSearch.constants';
import { runProvider, toHit } from '../../globalSearch.run';
import type { SearchProvider } from '../../globalSearch.types';

jest.mock('@utils/execute-as-user', () => ({ executeAsUser: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));

const execute = executeAsUser as jest.Mock;
const caller = { user: { id: 'u1' } } as unknown as UserCaller;

const provider: SearchProvider = {
  key: 'crm.lead',
  portal: 'crm',
  entityKey: 'lead',
  entityLabel: 'Lead',
  table: 'leadsTable',
  select: 'id name city',
  title: (row) => (row.name as string | null) ?? null,
  subtitle: (row) => (row.city as string | null) ?? null,
  path: (row) => `/leads/${row.id}`,
};

const page = (rows: unknown[], total = rows.length) => ({ data: { leadsTable: { rows, total } } });

describe('toHit', () => {
  it('builds a hit with the provider key, portal, path and a trimmed title', () => {
    expect(toHit(provider, { id: 7, name: '  Asha ', city: 'Lucknow' })).toEqual({
      id: '7',
      provider: 'crm.lead',
      portal: 'crm',
      title: 'Asha',
      subtitle: 'Lucknow',
      path: '/leads/7',
    });
  });

  it('leaves the subtitle null when the provider has none or it is blank', () => {
    expect(toHit({ ...provider, subtitle: undefined }, { id: 1, name: 'A' })?.subtitle).toBeNull();
    expect(toHit(provider, { id: 1, name: 'A', city: '  ' })?.subtitle).toBeNull();
  });

  it('drops a row with no id, no title or an unsafe path', () => {
    expect(toHit(provider, { name: 'A' })).toBeNull();
    expect(toHit(provider, { id: 1, name: '   ' })).toBeNull();
    expect(toHit({ ...provider, path: () => '//evil.example' }, { id: 1, name: 'A' })).toBeNull();
    expect(toHit({ ...provider, path: () => '/\\evil' }, { id: 1, name: 'A' })).toBeNull();
    expect(toHit({ ...provider, path: () => 'https://evil.example' }, { id: 1, name: 'A' })).toBeNull();
    expect(toHit({ ...provider, path: () => '/has space' }, { id: 1, name: 'A' })).toBeNull();
    expect(toHit({ ...provider, path: () => null }, { id: 1, name: 'A' })).toBeNull();
  });

  it('shortens a long title and subtitle with an ellipsis', () => {
    const long = toHit({ ...provider, subtitle: () => 's'.repeat(300) }, { id: 1, name: 'n'.repeat(300) });
    expect(long?.title).toHaveLength(160);
    expect(long?.title.endsWith('…')).toBe(true);
    expect(long?.subtitle).toHaveLength(200);
  });
});

describe('runProvider', () => {
  afterEach(() => jest.useRealTimers());

  it('reads the table as the person, labelled for rate limiting, with twice the page size capped at 20', async () => {
    execute.mockResolvedValue(page([]));
    await runProvider(caller, provider, 'asha', 5);
    const [options, request] = execute.mock.calls[0];
    expect(options.client).toBe(GLOBAL_SEARCH_RATE_LIMIT_CLIENT);
    expect(request.variables).toEqual({ query: { search: 'asha', page: 1, page_size: 10 } });
    await runProvider(caller, provider, 'asha', 10);
    expect(execute.mock.calls[1][1].variables.query.page_size).toBe(20);
  });

  it('returns ranked hits cut to the per-group size, with the full total', async () => {
    execute.mockResolvedValue(
      page(
        [
          { id: 1, name: 'Old Asha' },
          { id: 2, name: 'Asha' },
          { id: 3, name: 'Asha K' },
        ],
        42
      )
    );
    const outcome = await runProvider(caller, provider, 'asha', 2);
    expect(outcome).toMatchObject({ kind: 'ok', total: 42 });
    expect(outcome.kind === 'ok' && outcome.hits.map((h) => h.id)).toEqual(['2', '3']);
  });

  it('never reports a total below the hits it returns, and treats missing rows/total as empty', async () => {
    execute.mockResolvedValue({ data: { leadsTable: { rows: [{ id: 1, name: 'Asha' }] } } });
    expect(await runProvider(caller, provider, 'asha', 5)).toMatchObject({ kind: 'ok', total: 1 });
    execute.mockResolvedValue({ data: { leadsTable: {} } });
    expect(await runProvider(caller, provider, 'asha', 5)).toMatchObject({ kind: 'ok', total: 0, hits: [] });
  });

  it.each(['FORBIDDEN', 'UNAUTHENTICATED'])('counts %s as skipped, not as a fault, and logs nothing', async (code) => {
    execute.mockResolvedValue({ errors: [{ message: 'no', extensions: { code } }], data: null });
    expect(await runProvider(caller, provider, 'asha', 5)).toEqual({ kind: 'skipped', provider });
    expect(logs.server.warn).not.toHaveBeenCalled();
  });

  it('reports other GraphQL errors as failed with the code and logs a warning without the search text', async () => {
    execute.mockResolvedValue({ errors: [{ message: 'boom', extensions: { code: 'INTERNAL_SERVER_ERROR' } }], data: null });
    expect(await runProvider(caller, provider, 'secret-text', 5)).toEqual({ kind: 'failed', provider, reason: 'INTERNAL_SERVER_ERROR' });
    expect(JSON.stringify((logs.server.warn as jest.Mock).mock.calls)).not.toContain('secret-text');
  });

  it('reports an error without a code, and a missing page, as UNKNOWN failures', async () => {
    execute.mockResolvedValue({ errors: [{ message: 'boom' }], data: null });
    expect(await runProvider(caller, provider, 'asha', 5)).toMatchObject({ kind: 'failed', reason: 'UNKNOWN' });
    execute.mockResolvedValue({ data: { leadsTable: null } });
    expect(await runProvider(caller, provider, 'asha', 5)).toMatchObject({ kind: 'failed', reason: 'UNKNOWN' });
    execute.mockResolvedValue({ data: null });
    expect(await runProvider(caller, provider, 'asha', 5)).toMatchObject({ kind: 'failed', reason: 'UNKNOWN' });
  });

  it('reports a read that takes longer than the timeout as failed TIMEOUT', async () => {
    jest.useFakeTimers();
    execute.mockReturnValue(new Promise(() => undefined));
    const pending = runProvider(caller, provider, 'asha', 5);
    await jest.advanceTimersByTimeAsync(PROVIDER_TIMEOUT_MS + 1);
    expect(await pending).toEqual({ kind: 'failed', provider, reason: 'TIMEOUT' });
    expect(logs.server.warn).toHaveBeenCalledWith('globalSearch', 'timeout', { provider: 'crm.lead' });
  });

  it('turns a thrown error into a failed EXCEPTION and logs it', async () => {
    execute.mockRejectedValue(new Error('network'));
    expect(await runProvider(caller, provider, 'asha', 5)).toEqual({ kind: 'failed', provider, reason: 'EXCEPTION' });
    expect(logs.server.error).toHaveBeenCalled();
  });

  it('leaves out a row that has no headline and keeps the others', async () => {
    execute.mockResolvedValue(page([{ id: 1, name: '' }, { id: 2, name: 'Asha' }]));
    const outcome = await runProvider(caller, provider, 'asha', 5);
    expect(outcome.kind === 'ok' && outcome.hits.map((h) => h.id)).toEqual(['2']);
    expect(logs.server.warn).not.toHaveBeenCalled();
  });

  it('skips a row its provider cannot read, keeps the rest, and logs the provider', async () => {
    const fragile: SearchProvider = {
      ...provider,
      title: (row) => {
        if (row.id === 2) throw new Error('bad row');
        return row.name as string;
      },
    };
    execute.mockResolvedValue(page([{ id: 1, name: 'Asha' }, { id: 2, name: 'Bad' }]));
    const outcome = await runProvider(caller, fragile, 'a', 5);
    expect(outcome.kind === 'ok' && outcome.hits.map((h) => h.id)).toEqual(['1']);
    expect(logs.server.warn).toHaveBeenCalledWith('globalSearch', 'rowSkipped', expect.objectContaining({ provider: 'crm.lead' }));
  });
});

describe('runProvider timing', () => {
  afterEach(() => jest.restoreAllMocks());

  it('logs how long each source took and how it ended, never what was typed', async () => {
    const info = logs.server.info as jest.Mock;
    info.mockClear();
    jest.spyOn(Date, 'now').mockReturnValueOnce(1_000).mockReturnValueOnce(1_250);
    execute.mockResolvedValue(page([]));
    await runProvider(caller, provider, 'secret words', 5);
    expect(info).toHaveBeenCalledWith('globalSearch', 'providerTime', { provider: 'crm.lead', ms: 250, outcome: 'ok' });

    execute.mockRejectedValue(new Error('down'));
    await runProvider(caller, provider, 'secret words', 5);
    expect(info.mock.calls[1][2]).toMatchObject({ provider: 'crm.lead', outcome: 'failed' });
    expect(JSON.stringify(info.mock.calls)).not.toContain('secret words');
  });
});

import { GraphQLError } from 'graphql';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { outboundFetch } from '@utils/outboundFetch';
import {
  listDashboards,
  NOT_CONNECTED,
  probeSignoz,
  requireSignozConfig,
  signozConfig,
  signozConnection,
  signozRequest,
  signozSql,
} from '../../signoz.client';

jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

const mockEnv = getRuntimeEnvValue as jest.Mock;
const mockFetch = outboundFetch as jest.Mock;
const CFG = { url: 'https://signoz.example.test', apiKey: 'key-1' };

/** A fetch Response with a JSON (or non-JSON) body. */
function reply(status: number, body: unknown): Response {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return new Response(text, { status });
}

function envOf(values: Record<string, string>) {
  mockEnv.mockImplementation(async (key: string) => values[key] ?? '');
}

/** The thrown GraphQLError of a call. */
async function failure(run: () => Promise<unknown>): Promise<GraphQLError> {
  const err = await run().then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(GraphQLError);
  return err as GraphQLError;
}

beforeEach(() => jest.clearAllMocks());

describe('signozConfig', () => {
  it('reads the URL and key saved in Tech, without trailing slashes or spaces', async () => {
    envOf({ SIGNOZ_URL: ' https://signoz.example.test// ', SIGNOZ_API_KEY: ' key-1 ' });
    await expect(signozConfig()).resolves.toEqual(CFG);
  });

  it.each([
    [{ SIGNOZ_URL: 'https://signoz.example.test' }],
    [{ SIGNOZ_API_KEY: 'key-1' }],
  ])('is null while either value is missing: %p', async (values) => {
    envOf(values);
    await expect(signozConfig()).resolves.toBeNull();
  });

  it('requireSignozConfig names where to connect SigNoz', async () => {
    envOf({});
    const err = await failure(() => requireSignozConfig());
    expect(err.message).toBe(NOT_CONNECTED);
    expect(err.extensions.code).toBe('BAD_REQUEST');
    envOf({ SIGNOZ_URL: CFG.url, SIGNOZ_API_KEY: CFG.apiKey });
    await expect(requireSignozConfig()).resolves.toEqual(CFG);
  });
});

describe('signozRequest', () => {
  it('GETs with the API key header when there is no body', async () => {
    mockFetch.mockResolvedValue(reply(200, { version: 'v1' }));
    await expect(signozRequest(CFG, '/api/v1/version')).resolves.toEqual({ version: 'v1' });
    const [service, url, init] = mockFetch.mock.calls[0];
    expect(service).toBe('SigNoz');
    expect(url).toBe('https://signoz.example.test/api/v1/version');
    expect(init).toMatchObject({ method: 'GET', headers: { 'SIGNOZ-API-KEY': 'key-1' }, body: undefined });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('POSTs a JSON body', async () => {
    mockFetch.mockResolvedValue(reply(200, { ok: true }));
    await signozRequest(CFG, '/api/v5/query_range', { a: 1 });
    expect(mockFetch.mock.calls[0][2]).toMatchObject({ method: 'POST', body: '{"a":1}' });
  });

  it.each([
    [401, { error: { message: 'unauthenticated' } }, 'SigNoz refused the API key. Create a new one in SigNoz → Settings → API Keys and save it in Tech → Environment Variables → SigNoz.'],
    [403, { error: { message: 'forbidden' } }, 'The SigNoz API key may not read this. Give it at least the Viewer role.'],
    [400, { error: { message: 'syntax error near ORDER' } }, 'SigNoz answered HTTP 400: syntax error near ORDER'],
    [502, '<html>Bad Gateway</html>', 'SigNoz answered HTTP 502.'],
    [500, {}, 'SigNoz answered HTTP 500.'],
  ])('turns HTTP %i into words an operator can act on', async (status, body, message) => {
    mockFetch.mockResolvedValue(reply(status, body));
    const err = await failure(() => signozRequest(CFG, '/x'));
    expect(err.message).toBe(message);
    expect(err.extensions).toMatchObject({ code: 'BAD_GATEWAY', signoz_status: status });
  });

  it.each([
    [new Error('connect ECONNREFUSED'), 'connect ECONNREFUSED'],
    ['socket hang up', 'socket hang up'],
  ])('says SigNoz could not be reached when the request never lands: %p', async (thrown, reason) => {
    mockFetch.mockRejectedValue(thrown);
    const err = await failure(() => signozRequest(CFG, '/x'));
    expect(err.message).toBe(`SigNoz could not be reached at https://signoz.example.test: ${reason}`);
    expect(err.extensions.code).toBe('BAD_GATEWAY');
  });
});

describe('signozSql', () => {
  it('sends every query in one scalar request and answers rows by query name', async () => {
    mockFetch.mockResolvedValue(
      reply(200, {
        status: 'success',
        data: {
          data: {
            results: [
              { queryName: 'b', columns: [{ name: 'n' }], data: [[3]] },
              { queryName: 'a', columns: [{ name: 'level' }, { name: 'n' }], data: [['ERROR', 2], ['WARN', 5]] },
            ],
          },
        },
      }),
    );
    const rows = await signozSql(CFG, { a: 'SELECT 1', b: 'SELECT 2', c: 'SELECT 3' }, 100, 200);
    expect(rows).toEqual({ a: [{ level: 'ERROR', n: 2 }, { level: 'WARN', n: 5 }], b: [{ n: 3 }], c: [] });
    const body = JSON.parse(mockFetch.mock.calls[0][2].body);
    expect(mockFetch.mock.calls[0][1]).toBe('https://signoz.example.test/api/v5/query_range');
    expect(body).toEqual({
      schemaVersion: 'v1',
      start: 100,
      end: 200,
      requestType: 'scalar',
      compositeQuery: {
        queries: [
          { type: 'clickhouse_sql', spec: { name: 'a', query: 'SELECT 1' } },
          { type: 'clickhouse_sql', spec: { name: 'b', query: 'SELECT 2' } },
          { type: 'clickhouse_sql', spec: { name: 'c', query: 'SELECT 3' } },
        ],
      },
    });
  });

  it('answers no rows for an empty or result-less reply', async () => {
    mockFetch.mockResolvedValueOnce(reply(200, { data: { data: { results: [{ queryName: 'a', columns: null, data: null }] } } }));
    await expect(signozSql(CFG, { a: 'q' }, 1, 2)).resolves.toEqual({ a: [] });
    mockFetch.mockResolvedValueOnce(reply(200, {}));
    await expect(signozSql(CFG, { a: 'q' }, 1, 2)).resolves.toEqual({ a: [] });
  });
});

describe('listDashboards and probeSignoz', () => {
  const listed = (count: number, from = 0) =>
    Array.from({ length: count }, (_, index) => ({ id: `d${from + index}`, name: `slug-${from + index}`, spec: { display: { name: `Board ${from + index}` } } }));

  it('lists the dashboards from the v2 list, titled by their display name', async () => {
    mockFetch.mockResolvedValueOnce(
      reply(200, { data: { total: 3, dashboards: [{ id: 'd1', name: 'errors', spec: { display: { name: 'Errors', description: 'All of them' } } }, { id: 'd2', name: 'bare' }, { id: 'd3' }] } }),
    );
    await expect(listDashboards(CFG)).resolves.toEqual([
      { id: 'd1', data: { title: 'Errors', description: 'All of them' } },
      { id: 'd2', data: { title: 'bare', description: undefined } },
      { id: 'd3', data: { title: '', description: undefined } },
    ]);
    expect(mockFetch.mock.calls[0][1]).toBe(`${CFG.url}/api/v2/dashboards?limit=200&offset=0`);
  });

  it('reads every page, and stops at the total', async () => {
    mockFetch.mockResolvedValueOnce(reply(200, { data: { total: 250, dashboards: listed(200) } })).mockResolvedValueOnce(reply(200, { data: { total: 250, dashboards: listed(50, 200) } }));
    const rows = await listDashboards(CFG);
    expect(rows).toHaveLength(250);
    expect(rows[249]).toEqual({ id: 'd249', data: { title: 'Board 249', description: undefined } });
    expect(mockFetch.mock.calls[1][1]).toBe(`${CFG.url}/api/v2/dashboards?limit=200&offset=200`);
    mockFetch.mockReset().mockResolvedValueOnce(reply(200, { data: { total: 200, dashboards: listed(200) } }));
    await expect(listDashboards(CFG)).resolves.toHaveLength(200);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('never asks forever when a full page comes without a total', async () => {
    mockFetch.mockResolvedValueOnce(reply(200, { data: { dashboards: listed(200) } }));
    await expect(listDashboards(CFG)).resolves.toHaveLength(200);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('lists none when SigNoz sends no list', async () => {
    mockFetch.mockResolvedValueOnce(reply(200, { data: null }));
    await expect(listDashboards(CFG)).resolves.toEqual([]);
    mockFetch.mockResolvedValueOnce(reply(200, { data: { dashboards: null } }));
    await expect(listDashboards(CFG)).resolves.toEqual([]);
  });

  it('reads the version, then counts the dashboards', async () => {
    mockFetch.mockResolvedValueOnce(reply(200, { version: 'v0.127.1' })).mockResolvedValueOnce(reply(200, { data: { total: 2, dashboards: [{ id: 'a' }, { id: 'b' }] } }));
    await expect(probeSignoz(CFG)).resolves.toEqual({ version: 'v0.127.1', dashboards: 2 });
    mockFetch.mockResolvedValueOnce(reply(200, {})).mockResolvedValueOnce(reply(200, { data: { total: 0, dashboards: [] } }));
    await expect(probeSignoz(CFG)).resolves.toEqual({ version: null, dashboards: 0 });
  });
});

describe('signozConnection', () => {
  const entry = (fields: Record<string, string>) => (name: string) => fields[name] ?? '';

  it('asks for both values before calling SigNoz', async () => {
    await expect(signozConnection(entry({ url: 'https://signoz.example.test' }))).resolves.toEqual({
      ok: false,
      message: 'The SigNoz URL and an API key are both required',
      details: [],
    });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('reports the version and how many dashboards the key can see', async () => {
    mockFetch.mockResolvedValueOnce(reply(200, { version: 'v0.127.1' })).mockResolvedValueOnce(reply(200, { data: { total: 1, dashboards: [{ id: 'a' }] } }));
    await expect(signozConnection(entry({ url: 'https://signoz.example.test/', api_key: 'key-1' }))).resolves.toEqual({
      ok: true,
      message: 'Connected to SigNoz v0.127.1',
      details: ['1 dashboard(s) in SigNoz.'],
    });
    expect(mockFetch.mock.calls[1][1]).toBe('https://signoz.example.test/api/v2/dashboards?limit=200&offset=0');
  });

  it('says Connected without a version SigNoz did not send', async () => {
    mockFetch.mockResolvedValueOnce(reply(200, {})).mockResolvedValueOnce(reply(200, { data: { total: 0, dashboards: [] } }));
    await expect(signozConnection(entry({ url: CFG.url, api_key: 'k' }))).resolves.toMatchObject({ ok: true, message: 'Connected to SigNoz' });
  });

  it('repeats why it failed', async () => {
    mockFetch.mockResolvedValueOnce(reply(200, { version: 'v1' })).mockResolvedValueOnce(reply(401, { error: { message: 'unauthenticated' } }));
    const result = await signozConnection(entry({ url: CFG.url, api_key: 'bad' }));
    expect(result.ok).toBe(false);
    expect(result.message).toContain('SigNoz refused the API key');
  });
});

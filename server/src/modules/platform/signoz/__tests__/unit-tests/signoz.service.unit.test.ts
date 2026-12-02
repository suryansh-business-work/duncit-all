import { GraphQLError } from 'graphql';
import { listDashboards, probeSignoz, requireSignozConfig, signozConfig, signozSql } from '../../signoz.client';
import { signozService } from '../../signoz.service';

jest.mock('../../signoz.client', () => ({
  ...jest.requireActual('../../signoz.client'),
  signozConfig: jest.fn(),
  requireSignozConfig: jest.fn(),
  probeSignoz: jest.fn(),
  signozSql: jest.fn(),
  listDashboards: jest.fn(),
}));

const CFG = { url: 'https://signoz.example.test', apiKey: 'k' };
const mockConfig = signozConfig as jest.Mock;
const mockRequire = requireSignozConfig as jest.Mock;
const mockProbe = probeSignoz as jest.Mock;
const mockSql = signozSql as jest.Mock;
const mockDashboards = listDashboards as jest.Mock;

const T1 = Date.parse('2026-12-02T10:00:00.000Z');

beforeEach(() => {
  jest.clearAllMocks();
  mockRequire.mockResolvedValue(CFG);
});

describe('status', () => {
  it('says where to connect SigNoz instead of throwing', async () => {
    mockConfig.mockResolvedValue(null);
    await expect(signozService.status()).resolves.toEqual({
      connected: false,
      url: null,
      version: null,
      dashboards: null,
      message: 'SigNoz is not connected. Add its URL and an API key in Tech → Environment Variables → SigNoz.',
    });
    expect(mockProbe).not.toHaveBeenCalled();
  });

  it('reports the version and dashboard count when connected', async () => {
    mockConfig.mockResolvedValue(CFG);
    mockProbe.mockResolvedValue({ version: 'v0.127.1', dashboards: 42 });
    await expect(signozService.status()).resolves.toEqual({
      connected: true,
      url: CFG.url,
      version: 'v0.127.1',
      dashboards: 42,
      message: 'Connected',
    });
  });

  it.each([
    [new GraphQLError('SigNoz refused the API key.'), 'SigNoz refused the API key.'],
    ['timeout', 'timeout'],
  ])('reports why a configured SigNoz cannot be read: %p', async (thrown, message) => {
    mockConfig.mockResolvedValue(CFG);
    mockProbe.mockRejectedValue(thrown);
    await expect(signozService.status()).resolves.toEqual({ connected: false, url: CFG.url, version: null, dashboards: null, message });
  });
});

describe('logs', () => {
  const full = {
    time_ms: T1,
    level: 'ERROR',
    environment: 'production',
    app: 'portal',
    portal: 'crm',
    platform: 'web',
    os: 'web',
    page: 'Leads',
    component: 'Table',
    message: 'boom',
    error_name: 'TypeError',
    error_stack: 'at x',
    url: 'https://crm.duncit.com/leads',
    user_id: 'u1',
    app_version: '1.2.3',
    service: 'duncit-server',
    data: { 'data.code': 'X' },
  };

  const { time_ms: _time, data: _data, ...fields } = full;

  it('validates first, then reads one page and maps each record', async () => {
    mockSql.mockResolvedValue({ logs: [full, { time_ms: T1 - 1000, level: 'WARN', message: 'slow', data: null, app: '' }] });
    const page = await signozService.logs({ limit: 2, surface: 'crm', from: '2026-12-02T09:00:00Z', to: '2026-12-02T11:00:00Z' });
    expect(page).toEqual({
      logs: [
        { ...fields, time: '2026-12-02T10:00:00.000Z', data_json: '{"data.code":"X"}' },
        {
          time: '2026-12-02T09:59:59.000Z',
          level: 'WARN',
          environment: '',
          app: null,
          portal: null,
          platform: null,
          os: null,
          page: null,
          component: null,
          message: 'slow',
          error_name: null,
          error_stack: null,
          url: null,
          user_id: null,
          app_version: null,
          service: null,
          data_json: null,
        },
      ],
      has_more: false,
      from: '2026-12-02T09:00:00.000Z',
      to: '2026-12-02T11:00:00.000Z',
    });
    const [cfg, queries, fromMs, toMs] = mockSql.mock.calls[0];
    expect(cfg).toBe(CFG);
    expect(queries.logs).toContain('LIMIT 3 OFFSET 0');
    expect(queries.logs).toContain("attributes_string['portal'] = 'crm'");
    expect([fromMs, toMs]).toEqual([Date.parse('2026-12-02T09:00:00Z'), Date.parse('2026-12-02T11:00:00Z')]);
  });

  it('drops the extra row and says more exist', async () => {
    mockSql.mockResolvedValue({ logs: [full, full] });
    const page = await signozService.logs({ limit: 1, to: '2026-12-02T11:00:00Z' });
    expect(page.logs).toHaveLength(1);
    expect(page.has_more).toBe(true);
  });

  it('refuses bad input before touching SigNoz', async () => {
    await expect(signozService.logs({ limit: 500 })).rejects.toThrow(GraphQLError);
    expect(mockRequire).not.toHaveBeenCalled();
    expect(mockSql).not.toHaveBeenCalled();
  });
});

describe('summary', () => {
  it('maps the five result sets', async () => {
    mockSql.mockResolvedValue({
      totals: [{ errors: '7', warnings: 30, people: 4 }],
      surfaces: [{ key: 'server', errors: 5, warnings: 20 }],
      environments: [{ key: 'production', errors: 7, warnings: 30 }],
      messages: [{ message: 'boom', errors: 3, warnings: 0, last_seen_ms: T1 }],
      locations: [{ page: 'graphql', component: '', errors: 3, warnings: 1 }],
    });
    await expect(signozService.summary({ environment: 'PRODUCTION', to: '2026-12-02T11:00:00Z' })).resolves.toEqual({
      from: '2026-12-01T11:00:00.000Z',
      to: '2026-12-02T11:00:00.000Z',
      errors: 7,
      warnings: 30,
      people_affected: 4,
      by_surface: [{ key: 'server', errors: 5, warnings: 20 }],
      by_environment: [{ key: 'production', errors: 7, warnings: 30 }],
      top_messages: [{ message: 'boom', errors: 3, warnings: 0, last_seen: '2026-12-02T10:00:00.000Z' }],
      by_location: [{ page: 'graphql', component: null, errors: 3, warnings: 1 }],
    });
    expect(Object.keys(mockSql.mock.calls[0][1])).toEqual(['totals', 'surfaces', 'environments', 'messages', 'locations']);
  });

  it('answers zeros for a range with nothing in it', async () => {
    mockSql.mockResolvedValue({ totals: [], surfaces: [], environments: [], messages: [], locations: [] });
    await expect(signozService.summary(undefined)).resolves.toMatchObject({
      errors: 0,
      warnings: 0,
      people_affected: 0,
      by_surface: [],
      top_messages: [],
    });
  });

  it('passes a not-connected refusal through', async () => {
    mockRequire.mockRejectedValue(new GraphQLError('SigNoz is not connected.'));
    await expect(signozService.summary(null)).rejects.toThrow('SigNoz is not connected.');
  });
});

describe('dashboards', () => {
  it('lists each dashboard with its link', async () => {
    mockDashboards.mockResolvedValue([
      { id: 'd1', data: { title: 'Duncit — App: server', description: 'Warnings and errors' } },
      { id: 'd2', data: null },
    ]);
    await expect(signozService.dashboards()).resolves.toEqual([
      { id: 'd1', title: 'Duncit — App: server', description: 'Warnings and errors', url: 'https://signoz.example.test/dashboard/d1' },
      { id: 'd2', title: '', description: null, url: 'https://signoz.example.test/dashboard/d2' },
    ]);
  });
});

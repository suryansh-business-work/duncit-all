import { apiHost, logOs, startStudioAppLogs } from '../logging';

const mockConfigure = jest.fn();
const mockTransport = jest.fn((_url: string, _opts: Record<string, () => unknown>) => 'transport');
jest.mock('@duncit/logs', () => ({
  configureLogs: (...args: unknown[]) => mockConfigure(...args),
  httpTransport: (url: string, opts: Record<string, () => unknown>) => mockTransport(url, opts),
  detectEnvironment: (url: string) => (url.includes('staging') ? 'staging' : 'production'),
}));
jest.mock('@/constants/config', () => ({
  config: { apiUrl: 'https://staging-server.example.com' },
}));
jest.mock('@/services/device', () => ({
  cachedDuid: () => 'duid-1',
  logClientInfo: () => ({ app: 'venue' }),
}));
jest.mock('@/stores/auth.store', () => ({ useAuthStore: { getState: () => ({ token: 'tok' }) } }));

describe('apiHost', () => {
  it('reads the host of a URL', () =>
    expect(apiHost('https://a.example.com:8080/x')).toBe('a.example.com:8080'));
  it('gives undefined for something that is not a URL', () =>
    expect(apiHost('not a url')).toBeUndefined());
});

describe('logOs', () => {
  it.each(['ios', 'android'])('keeps %s', (os) => expect(logOs(os)).toBe(os));
  it('files anything else under web', () => expect(logOs('windows')).toBe('web'));
});

it('ships logs to the API /logs ingest, signed with the session and device', () => {
  startStudioAppLogs();
  expect(mockTransport).toHaveBeenCalledWith(
    'https://staging-server.example.com/logs',
    expect.any(Object),
  );
  const opts = mockTransport.mock.calls[0]?.[1];
  expect(opts?.getToken?.()).toBe('tok');
  expect(opts?.getDeviceId?.()).toBe('duid-1');
  const [transport, meta] = mockConfigure.mock.calls[0];
  expect(transport).toBe('transport');
  expect(meta).toMatchObject({ platform: 'native', os: 'ios', environment: 'staging' });
  expect(meta.url()).toBe('https://staging-server.example.com');
  expect(meta.host()).toBe('staging-server.example.com');
  expect(meta.client()).toEqual({ app: 'venue' });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';

const renderSpy = vi.hoisted(() => vi.fn());
const createRootSpy = vi.hoisted(() => vi.fn(() => ({ render: renderSpy })));
const logs = vi.hoisted(() => ({
  configureLogs: vi.fn(),
  httpTransport: vi.fn(() => 'transport'),
  createLogger: vi.fn(() => ({ error: vi.fn(), warn: vi.fn() })),
  toPortalKey: vi.fn(),
  installBrowserErrorCapture: vi.fn(),
}));

vi.mock('@fontsource/nunito/400.css', () => ({}));
vi.mock('@fontsource/nunito/600.css', () => ({}));
vi.mock('@fontsource/nunito/700.css', () => ({}));
vi.mock('@fontsource/nunito/800.css', () => ({}));
vi.mock('react-dom/client', () => ({ default: { createRoot: createRootSpy }, createRoot: createRootSpy }));
vi.mock('@duncit/logs', async (importOriginal) => {
  // The real key mapping, so the assertions prove which portal name logs carry.
  const actual = await importOriginal<typeof import('@duncit/logs')>();
  logs.toPortalKey.mockImplementation(actual.toPortalKey);
  return logs;
});

const sessionSocket = vi.hoisted(() => ({ factory: null as (() => unknown) | null }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  configureSessionSocket: (next: () => unknown) => {
    sessionSocket.factory = next;
  },
}));

const ioSpy = vi.hoisted(() => vi.fn(() => 'socket-instance'));
vi.mock('socket.io-client', () => ({ io: ioSpy }));

// The product domains request is the network edge; everything else in
// @duncit/utils stays real.
const fetchProductDomainsSpy = vi.hoisted(() => vi.fn<(url: string) => Promise<unknown>>());
vi.mock('@duncit/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/utils')>()),
  fetchProductDomains: fetchProductDomainsSpy,
}));

import { mountPortal } from '../src/mountPortal';
import { getGoogleClientId, setGoogleClientId } from '../src/lib/google-client-id';
import type { MountPortalOptions } from '../src/types';

/** Boot resolves the Google client id before rendering, so every assertion
 *  about the render waits for that promise chain to settle. */
const mounted = () => vi.waitFor(() => expect(renderSpy).toHaveBeenCalledTimes(1));

/** An Apollo stub answering the shell's publicClientConfig query. */
const apolloWith = (googleClientId: string | null) =>
  ({ query: vi.fn().mockResolvedValue({ data: { publicClientConfig: { google_client_id: googleClientId } } }) }) as unknown as MountPortalOptions['apolloClient'];

function baseOpts(over: Partial<MountPortalOptions> = {}): MountPortalOptions {
  return {
    config: { key: 'crm', name: 'CRM', tokenKey: 'tok_key', colorModeKey: 'cm' },
    apolloClient: apolloWith(''),
    graphqlUrl: 'https://api.test/graphql',
    logsPortal: 'crm' as MountPortalOptions['logsPortal'],
    loadUser: vi.fn(),
    children: 'app',
    ...over,
  };
}

/** The `fallback` prop of the LocaleProvider, found by walking the element
 * tree — so the assertion does not break when a provider is added above it. */
function findFallback(node: any): Record<string, string> | null {
  if (!node?.props) return null;
  if (node.props.fallback) return node.props.fallback;
  return findFallback(node.props.children);
}

/** The `clientId` of the GoogleOAuthProvider, or null when it is not mounted. */
function findClientId(node: any): string | null {
  if (!node?.props) return null;
  if (node.props.clientId) return node.props.clientId;
  return findClientId(node.props.children);
}

describe('mountPortal', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    renderSpy.mockClear();
    createRootSpy.mockClear();
    logs.configureLogs.mockClear();
    logs.httpTransport.mockClear();
    logs.createLogger.mockClear();
    logs.installBrowserErrorCapture.mockClear();
    localStorage.clear();
    setGoogleClientId('');
    fetchProductDomainsSpy.mockReset();
    fetchProductDomainsSpy.mockResolvedValue({ mweb_url: 'https://mweb.test' });
  });

  it('configures logging and mounts the provider tree on #root', async () => {
    const root = document.createElement('div');
    root.id = 'root';
    document.body.appendChild(root);

    mountPortal(baseOpts());

    // The session token + device id ride along as headers, read lazily per call.
    expect(logs.httpTransport).toHaveBeenCalledWith('https://api.test/logs', {
      getToken: expect.any(Function),
      getDeviceId: expect.any(Function),
    });
    const { getToken } = logs.httpTransport.mock.calls[0][1] as { getToken: () => string | null };
    expect(getToken()).toBeNull();
    localStorage.setItem('tok_key', 'jwt');
    expect(getToken()).toBe('jwt');
    localStorage.removeItem('tok_key');
    expect(logs.configureLogs).toHaveBeenCalledWith('transport', { platform: 'web', portal: 'crm' });
    await mounted();
    expect(createRootSpy).toHaveBeenCalledWith(root);
    // Everything above the page boundary sits in a root boundary logging as this portal.
    const boundary = renderSpy.mock.calls[0][0].props.children;
    expect(boundary.props).toMatchObject({ surface: 'crm', scope: 'root' });
    expect(logs.createLogger).toHaveBeenCalledWith('portal', 'crm');
    // Errors outside every boundary are captured once, scrubbed, through the same portal logger.
    const portalLog = logs.createLogger.mock.results[0].value;
    expect(logs.installBrowserErrorCapture).toHaveBeenCalledTimes(1);
    expect(logs.installBrowserErrorCapture).toHaveBeenCalledWith({
      logger: portalLog,
      component: 'globalError',
      redact: expect.any(Function),
    });
    const { redact } = logs.installBrowserErrorCapture.mock.calls[0][0] as { redact: (text: string) => string };
    expect(redact('owner a.k@duncit.com')).toBe('owner [email]');
    expect(boundary.props.logger).toBe(portalLog);

    // The `isAuthed` closure handed to UserProvider reads the token key.
    //
    // Found by walking down for the prop rather than by counting providers: the
    // old fixed path broke the moment another provider was added between
    // ApolloProvider and UserProvider, which says nothing about isAuthed.
    const findIsAuthed = (node: any): (() => boolean) | undefined => {
      if (!node?.props) return undefined;
      if (typeof node.props.isAuthed === 'function') return node.props.isAuthed;
      return findIsAuthed(node.props.children);
    };
    const isAuthed = findIsAuthed(renderSpy.mock.calls[0][0])!;
    expect(isAuthed()).toBe(false);
    localStorage.setItem('tok_key', '1');
    expect(isAuthed()).toBe(true);
  });

  it('logs a portal mounted under a short key with its PORTALS name', async () => {
    const root = document.createElement('div');
    root.id = 'root';
    document.body.appendChild(root);

    mountPortal(baseOpts({ config: { key: 'partners', name: 'Partners', tokenKey: 'tok_key', colorModeKey: 'cm' } }));

    expect(logs.configureLogs).toHaveBeenCalledWith('transport', { platform: 'web', portal: 'partners-app' });
    await mounted();
    expect(logs.createLogger).toHaveBeenCalledWith('portal', 'partners-app');
    // The boundary's surface stays the mount key — only the log identity is mapped.
    expect(renderSpy.mock.calls[0][0].props.children.props).toMatchObject({ surface: 'partners', scope: 'root' });
  });

  it("layers the portal's own copy over the shell chrome bundle", async () => {
    const root = document.createElement('div');
    root.id = 'root';
    document.body.appendChild(root);

    mountPortal(
      baseOpts({
        i18nFallback: {
          'crm.leads.title': 'Leads',
          // A portal may override shared chrome copy without forking it.
          'shell.profile.title': 'My CRM profile',
        },
      }),
    );

    await mounted();
    const fallback = findFallback(renderSpy.mock.calls[0][0]);
    expect(fallback?.['crm.leads.title']).toBe('Leads');
    expect(fallback?.['shell.profile.title']).toBe('My CRM profile');
    // The shell's own keys survive the merge.
    expect(fallback?.['mweb.common.language']).toBe('Language');
  });

  it('throws a clear error when the mount node is missing', () => {
    expect(() => mountPortal(baseOpts({ rootId: 'missing' }))).toThrow('mountPortal: #missing mount node not found');
  });

  it('honours a custom wrap, rootId and optional slots', async () => {
    const node = document.createElement('div');
    node.id = 'app';
    document.body.appendChild(node);
    const wrap = vi.fn((n) => n);

    mountPortal(
      baseOpts({
        rootId: 'app',
        wrap,
        extras: 'extras',
        googleClientId: 'gid',
        userStorageKey: 'crm_user_override',
      }),
    );

    await mounted();
    expect(wrap).toHaveBeenCalledTimes(1);
    expect(createRootSpy).toHaveBeenCalledWith(node);
    // Nothing configured server-side → the `googleClientId` option is the fallback.
    expect(getGoogleClientId()).toBe('gid');
    expect(findClientId(renderSpy.mock.calls[0][0])).toBe('gid');
  });

  it('prefers the runtime client id from the server over the mount option', async () => {
    const root = document.createElement('div');
    root.id = 'root';
    document.body.appendChild(root);

    mountPortal(baseOpts({ apolloClient: apolloWith('runtime-id'), googleClientId: 'built-in' }));

    await mounted();
    expect(getGoogleClientId()).toBe('runtime-id');
    expect(findClientId(renderSpy.mock.calls[0][0])).toBe('runtime-id');
  });

  it('leaves the Google provider out entirely when no client id is configured', async () => {
    const root = document.createElement('div');
    root.id = 'root';
    document.body.appendChild(root);

    mountPortal(baseOpts());

    await mounted();
    expect(getGoogleClientId()).toBe('');
    expect(findClientId(renderSpy.mock.calls[0][0])).toBeNull();
  });

  it('wires the session socket factory to skip connecting with no token, and to connect once one is set', async () => {
    const root = document.createElement('div');
    root.id = 'root';
    document.body.appendChild(root);
    ioSpy.mockClear();

    mountPortal(baseOpts());
    await mounted();

    localStorage.removeItem('tok_key');
    expect(sessionSocket.factory?.()).toBeNull();
    expect(ioSpy).not.toHaveBeenCalled();

    localStorage.setItem('tok_key', 'jwt');
    expect(sessionSocket.factory?.()).toBe('socket-instance');
    expect(ioSpy).toHaveBeenCalledWith('https://api.test', {
      path: '/socket.io',
      auth: { token: 'jwt' },
      transports: ['websocket', 'polling'],
    });
  });

  describe('product domains', () => {
    const mountOnRoot = (over: Partial<MountPortalOptions> = {}) => {
      const root = document.createElement('div');
      root.id = 'root';
      document.body.appendChild(root);
      mountPortal(baseOpts(over));
    };

    it("asks the portal's own server for them, alongside the Google client id", () => {
      const apolloClient = apolloWith('runtime-id');
      mountOnRoot({ apolloClient, graphqlUrl: 'https://staging.server.duncit.com/graphql' });

      // Both requests leave before either answers: the waits overlap, they do not add up.
      expect(fetchProductDomainsSpy).toHaveBeenCalledTimes(1);
      expect(fetchProductDomainsSpy).toHaveBeenCalledWith('https://staging.server.duncit.com/graphql');
      expect(apolloClient.query).toHaveBeenCalledTimes(1);
    });

    it('holds the first render until the domains have answered', async () => {
      let answer: (value: unknown) => void = () => undefined;
      fetchProductDomainsSpy.mockReturnValue(new Promise((resolve) => (answer = resolve)));
      mountOnRoot({ apolloClient: apolloWith('runtime-id') });

      // The client id is in, the domains are not: nothing may render with stale links yet.
      await vi.waitFor(() => expect(getGoogleClientId()).toBe('runtime-id'));
      expect(renderSpy).not.toHaveBeenCalled();

      answer({ mweb_url: 'https://mweb.test' });
      await mounted();
      expect(findClientId(renderSpy.mock.calls[0][0])).toBe('runtime-id');
    });

    it('still renders, with the server client id, when the domains could not be fetched', async () => {
      fetchProductDomainsSpy.mockResolvedValue(null);
      mountOnRoot({ apolloClient: apolloWith('runtime-id') });

      await mounted();
      expect(findClientId(renderSpy.mock.calls[0][0])).toBe('runtime-id');
    });

    it('still renders, with the server client id, even if the domains request rejects', async () => {
      fetchProductDomainsSpy.mockRejectedValue(new Error('network down'));
      mountOnRoot({ apolloClient: apolloWith('runtime-id') });

      await mounted();
      expect(findClientId(renderSpy.mock.calls[0][0])).toBe('runtime-id');
    });
  });

  it('renders again with the built-in client id when the first render throws', async () => {
    const root = document.createElement('div');
    root.id = 'root';
    document.body.appendChild(root);
    renderSpy.mockImplementationOnce(() => {
      throw new Error('render failed');
    });

    mountPortal(baseOpts({ apolloClient: apolloWith('runtime-id'), googleClientId: 'built-in' }));

    await vi.waitFor(() => expect(renderSpy).toHaveBeenCalledTimes(2));
    expect(findClientId(renderSpy.mock.calls[0][0])).toBe('runtime-id');
    expect(findClientId(renderSpy.mock.calls[1][0])).toBe('built-in');
  });
});

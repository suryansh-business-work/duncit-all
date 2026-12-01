import * as SecureStore from 'expo-secure-store';

import { config, demoServer } from '@/constants/config';
import { activeApiUrl, useWorkspaceStore } from '../workspace.store';

/** Which server the app talks to, and what it refuses to be pointed at. */

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
const REVIEW = 'https://review.server.duncit.com';

beforeEach(() => {
  store.clear();
  useWorkspaceStore.setState({ demo: null, hydrated: false });
});

describe('demoServer', () => {
  it('takes an https Duncit host, without its trailing slash', () => {
    expect(demoServer(` ${REVIEW}/ `)).toBe(REVIEW);
    expect(demoServer('HTTPS://Review.Server.Duncit.com')).toBe(REVIEW);
  });

  it.each([
    null,
    undefined,
    '',
    'http://review.server.duncit.com',
    'https://duncit.com.evil.com',
    'https://evilduncit.com',
    'https://.duncit.com',
    'https://evil.com/.duncit.com',
    'https://evil.com#.duncit.com',
    'https://user@evil.com:443?x=.duncit.com',
    'https://review.server.duncit.com:8443',
    'https://server.duncit.com',
    'https://staging.server.duncit.com/',
  ])('refuses %s', (raw) => {
    expect(demoServer(raw)).toBeNull();
  });

  it('refuses the server this build already talks to', () => {
    const { apiUrl } = config;
    Object.assign(config, { apiUrl: 'https://other.server.duncit.com' });
    expect(demoServer('https://other.server.duncit.com')).toBeNull();
    Object.assign(config, { apiUrl });
  });
});

describe('the workspace in use', () => {
  it('is Duncit’s own until a demo is entered, and again after it is left', async () => {
    expect(await activeApiUrl()).toBe(config.apiUrl);
    expect(await useWorkspaceStore.getState().enter(REVIEW)).toBe(true);
    expect(await activeApiUrl()).toBe(REVIEW);
    await useWorkspaceStore.getState().leave();
    expect(await activeApiUrl()).toBe(config.apiUrl);
    expect(store.size).toBe(0);
  });

  it('survives a restart', async () => {
    await useWorkspaceStore.getState().enter(REVIEW);
    useWorkspaceStore.setState({ demo: null, hydrated: false });
    expect(await activeApiUrl()).toBe(REVIEW);
  });

  it('never opens on an address it would not have accepted', async () => {
    expect(await useWorkspaceStore.getState().enter('https://evil.com')).toBe(false);
    expect(store.size).toBe(0);
    store.set('duncit_crm_demo_server', 'https://evil.com');
    useWorkspaceStore.setState({ demo: null, hydrated: false });
    expect(await activeApiUrl()).toBe(config.apiUrl);
  });
});

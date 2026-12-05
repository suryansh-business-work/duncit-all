import { badInput, conflict, forbidden, idOrNotFound, notFound } from '../../simulator.errors';
import { DEFAULT_ROLE_PERMISSIONS, HUMAN_ONLY_PERMISSIONS, MANAGED_ROLES, SIMULATOR_PERMISSIONS } from '../../simulator.constants';
import { digestOf, type ChainableEvent } from '../../events/simulatorEvent.chain';
import { cleanData, cleanText } from '../../events/simulatorEvent.redact';
import { csvCell } from '../../events/simulatorEvent.service';
import { captureOf } from '../../registry/simulatorDevice.service';
import { applicationSeeds, deviceSeeds } from '../../registry/simulatorRegistry.seed';
import { DEFAULT_SIMULATOR_SETTINGS } from '../../settings/simulatorSettings.model';
import { plainSettings } from '../../settings/simulatorSettings.store';
import { hintOf, isExpired, rotationStatus } from '../../vault/simulatorAccount.pub';
import { PORTAL_REGISTRY } from '@modules/platform/portalMode/portalMode.registry';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('refusals', () => {
  it('carry the code a client acts on, and the reason or field only when there is one', () => {
    expect(notFound('device')).toMatchObject({ message: 'That device no longer exists.', extensions: { code: 'NOT_FOUND' } });
    expect(badInput('Wrong', 'name').extensions).toEqual({ code: 'BAD_USER_INPUT', field: 'name' });
    expect(badInput('Wrong').extensions).toEqual({ code: 'BAD_USER_INPUT' });
    expect(conflict('Taken', 'AT_CAPACITY').extensions).toEqual({ code: 'CONFLICT', reason: 'AT_CAPACITY' });
    expect(conflict('Taken').extensions).toEqual({ code: 'CONFLICT' });
    expect(forbidden('No', 'AI_DISABLED').extensions).toEqual({ code: 'FORBIDDEN', reason: 'AI_DISABLED' });
    expect(forbidden('No').extensions).toEqual({ code: 'FORBIDDEN' });
  });

  it('answer an id that is no id the same as one that names nothing', () => {
    expect(idOrNotFound('64b7f0c2a1d3e4f5a6b7c8d9', 'device')).toBe('64b7f0c2a1d3e4f5a6b7c8d9');
    for (const bad of ['', 'x', '64B7F0C2A1D3E4F5A6B7C8D9', '64b7f0c2a1d3e4f5a6b7c8d9 ', '{"$ne":null}']) {
      expect(() => idOrNotFound(bad, 'device')).toThrow('That device no longer exists.');
    }
  });
});

describe('permission defaults', () => {
  it('give nobody production changes, and only real permissions', () => {
    const all = new Set<string>(SIMULATOR_PERMISSIONS);
    for (const permissions of Object.values(DEFAULT_ROLE_PERMISSIONS)) {
      expect(permissions).not.toContain('simulator.production.mutate');
      expect(permissions.every((permission) => all.has(permission))).toBe(true);
    }
    expect([...HUMAN_ONLY_PERMISSIONS].every((permission) => all.has(permission))).toBe(true);
    expect(MANAGED_ROLES).toEqual(['SUPER_ADMIN', ...Object.keys(DEFAULT_ROLE_PERMISSIONS)]);
  });

  it('keep credential writes and settings with Tech alone', () => {
    const writers = (permission: (typeof SIMULATOR_PERMISSIONS)[number]) =>
      Object.entries(DEFAULT_ROLE_PERMISSIONS).filter(([, held]) => held.includes(permission)).map(([role]) => role);
    for (const permission of HUMAN_ONLY_PERMISSIONS) {
      expect(writers(permission)).toEqual(permission === 'simulator.production.mutate' ? [] : ['TECH_MANAGER']);
    }
    expect(DEFAULT_ROLE_PERMISSIONS.SIMULATOR_USER).toEqual(['simulator.view']);
  });
});

describe('redaction', () => {
  it.each([
    ['a JSON web token', 'saw eyJhbGciOiJIUzI1NiJ9.eyJpZCI6IjEifQ12.c2lnbmF0dXJl here', 'saw [redacted] here'],
    ['a bearer header', 'sent Bearer abcdef1234567890', 'sent [redacted]'],
    ['a basic header', 'sent basic dXNlcjpwYXNz', 'sent [redacted]'],
    ['an email address', 'mail demo.host+1@duncit.co.in now', 'mail [contact] now'],
    ['a phone number', 'call +91 98765-43210 now', 'call [number] now'],
    ['a card number', 'card 4111 1111 1111 1111', 'card [number]'],
    ['a long opaque key', `key ${'a1'.repeat(30)}`, 'key [redacted]'],
    ['nothing', 'Clicked Save 3 times at 10:45', 'Clicked Save 3 times at 10:45'],
  ])('hides %s', (_what, raw, expected) => {
    expect(cleanText(raw, 300)).toBe(expected);
  });

  it('redacts before it cuts, so a secret cannot survive as a prefix', () => {
    const cut = cleanText(`${'x '.repeat(5)}demo.host@duncit.com`, 14);
    expect(cut).toBe('x x x x x [co…');
    expect(cut).toHaveLength(14);
    expect(cleanText('exactly ten', 11)).toBe('exactly ten');
  });

  it('never keeps the value of anything named like a secret', () => {
    const raw = { password: 'hunter2', accessToken: 'abc', OTP: 1234, api_key: 'k', apikey: 'k', private_key: 'k', setCookie: 'c', Authorization: 'x', cvv: '123', clientSecret: 's', credentials: 'c' };
    expect(Object.values(cleanData(raw))).toEqual(Object.keys(raw).map(() => '[redacted]'));
  });

  it('keeps flat values only, with keys a document can hold', () => {
    const data = cleanData({ 'a.b$c': 'mail me@duncit.com', ok: true, count: 3, bad: Number.NaN, far: Infinity, nested: { password: 'x' }, list: ['x'], nothing: null });
    expect(data).toEqual({ a_b_c: 'mail [contact]', ok: true, count: 3 });
  });

  it('keeps at most twenty values and forty characters of a name', () => {
    const many = Object.fromEntries(Array.from({ length: 30 }, (_, index) => [`key${index}`, index]));
    expect(Object.keys(cleanData(many))).toHaveLength(20);
    expect(Object.keys(cleanData({ ['n'.repeat(60)]: 1 }))).toEqual(['n'.repeat(40)]);
  });

  it('keeps an id whole even when its digits read like a phone number', () => {
    const id = '6a1234567890123456789abc';
    expect(cleanData({ subject: id, note: `about ${id}` })).toEqual({ subject: id, note: expect.stringContaining('[number]') });
  });
});

describe('CSV cells', () => {
  it.each([
    ['=HYPERLINK("http://x")', `"'=HYPERLINK(""http://x"")"`],
    ['+1', `"'+1"`],
    ['-1', `"'-1"`],
    ['@SUM(A1)', `"'@SUM(A1)"`],
    ['\tcmd', `"'\tcmd"`],
    ['\rcmd', `"'\rcmd"`],
    ['plain, "quoted"', '"plain, ""quoted"""'],
    [0, '"0"'],
    [null, '""'],
    [undefined, '""'],
  ])('writes %j so no spreadsheet runs it', (value, cell) => {
    expect(csvCell(value)).toBe(cell);
  });
});

describe('the chain digest', () => {
  const event: ChainableEvent = {
    at: new Date('2026-12-01T10:00:00.000Z'),
    category: 'SECURITY',
    type: 'ACCESS_CHANGED',
    result: 'OK',
    correlation_id: 'c',
    actor_id: 'a',
    actor_kind: 'HUMAN',
    application_key: 'partners',
    environment: 'STAGING',
    device_name: 'Pixel',
    account_id: 'acc',
    session_id: 's',
    recording_id: 'r',
    project_id: 'p',
    operation: 'o',
    duration_ms: 5,
    error_code: 'E',
    message: 'm',
    data: { b: 2, a: 1 },
    expires_at: new Date('2027-12-01T10:00:00.000Z'),
  };
  const base = digestOf(event, 1, 'prev');

  it('is the same whatever order the data came in', () => {
    expect(digestOf({ ...event, data: { a: 1, b: 2 } }, 1, 'prev')).toBe(base);
    expect(base).toMatch(/^[0-9a-f]{64}$/);
  });

  it('changes with every part of the row, its place and the row before it', () => {
    const changed = [
      digestOf(event, 2, 'prev'),
      digestOf(event, 1, 'other'),
      digestOf({ ...event, at: new Date('2026-12-01T10:00:00.001Z') }, 1, 'prev'),
      digestOf({ ...event, data: { a: 1, b: 3 } }, 1, 'prev'),
      ...(['type', 'correlation_id', 'actor_id', 'application_key', 'environment', 'device_name', 'account_id', 'session_id', 'recording_id', 'project_id', 'operation', 'error_code', 'message'] as const).map((field) =>
        digestOf({ ...event, [field]: 'changed' }, 1, 'prev')
      ),
      digestOf({ ...event, category: 'MCP' }, 1, 'prev'),
      digestOf({ ...event, result: 'DENIED' }, 1, 'prev'),
      digestOf({ ...event, actor_kind: 'AI' }, 1, 'prev'),
      digestOf({ ...event, duration_ms: 6 }, 1, 'prev'),
    ];
    expect(new Set([base, ...changed]).size).toBe(changed.length + 1);
  });
});

describe('a capture', () => {
  it('is the device at its own pixel ratio in Chromium, in even pixels', () => {
    expect(captureOf({ width: 390, height: 844, scale: 3, browser: 'CHROMIUM' })).toEqual({ width: 1170, height: 2532 });
    expect(captureOf({ width: 393, height: 851, scale: 1, browser: 'CHROMIUM' })).toEqual({ width: 392, height: 850 });
  });

  it('is CSS pixels in the browsers that paint no more', () => {
    expect(captureOf({ width: 390, height: 844, scale: 3, browser: 'WEBKIT' })).toEqual({ width: 390, height: 844 });
    expect(captureOf({ width: 390, height: 844, scale: 3, browser: 'FIREFOX' })).toEqual({ width: 390, height: 844 });
  });

  it('never passes the 4K ceiling', () => {
    expect(captureOf({ width: 2560, height: 1440, scale: 2, browser: 'CHROMIUM' })).toEqual({ width: 3840, height: 2160 });
    expect(captureOf({ width: 240, height: 3840, scale: 4, browser: 'CHROMIUM' })).toEqual({ width: 240, height: 3840 });
    expect(captureOf({ width: 1, height: 3840, scale: 4, browser: 'CHROMIUM' })).toEqual({ width: 2, height: 3840 });
  });
});

describe('the seeds', () => {
  it('register every surface once per environment, production as ready to open as staging', () => {
    const seeds = applicationSeeds();
    expect(seeds).toHaveLength(PORTAL_REGISTRY.length * 2);
    expect(new Set(seeds.map((seed) => `${seed.key}:${seed.environment}`)).size).toBe(seeds.length);
    expect(seeds.every((seed) => seed.enabled)).toBe(true);
    expect(seeds.find((seed) => seed.key === 'mweb' && seed.environment === 'PRODUCTION')).toMatchObject({ base_url: 'https://native.duncit.com', resource_hosts: ['server.duncit.com'] });
  });

  it('keep each environment on its own hosts', () => {
    for (const seed of applicationSeeds()) {
      const hosts = [new URL(seed.base_url).hostname, new URL(seed.graphql_url).hostname, ...seed.navigation_hosts, ...seed.resource_hosts];
      expect(hosts.every((host) => host.startsWith('staging.') === (seed.environment === 'STAGING'))).toBe(true);
    }
  });

  it('know how each kind of surface signs in', () => {
    const find = (key: string) => applicationSeeds().find((seed) => seed.key === key && seed.environment === 'STAGING');
    expect(find('mweb')).toMatchObject({ name: 'Duncit App (native.duncit.com)', base_url: 'https://staging.native.duncit.com', navigation_hosts: ['staging.native.duncit.com'], login_path: '/login/with-password', storage_key: 'duncit.auth.token', auth_types: ['GUEST', 'EMAIL_PASSWORD', 'PHONE_PASSWORD', 'HUMAN_ASSISTED'] });
    expect(find('partners')).toMatchObject({ login_path: '/login', storage_key: 'token', auth_types: ['EMAIL_PASSWORD', 'HUMAN_ASSISTED'] });
    expect(find('website-app')).toMatchObject({ storage_key: 'website_app_token', login_path: '/login' });
    const website = applicationSeeds().find((seed) => seed.kind === 'WEBSITE');
    expect(website).toMatchObject({ login_path: '', storage_key: '', auth_types: ['GUEST'] });
  });

  it('give every device its own key, and touch only to what is held in a hand', () => {
    const devices = deviceSeeds();
    expect(new Set(devices.map((device) => device.key)).size).toBe(devices.length);
    expect(devices.every((device) => device.is_system && device.touch === (device.category !== 'DESKTOP') && device.mobile === device.touch)).toBe(true);
    expect(devices.find((device) => device.key === 'iphone-se')).toMatchObject({ safe_area_top: 20, safe_area_bottom: 0 });
    expect(devices.find((device) => device.key === 'windows-laptop')).toMatchObject({ safe_area_top: 0, safe_area_bottom: 0, user_agent: '' });
  });
});

describe('settings on their own', () => {
  it('are the defaults when nothing is stored, and a copy of them', () => {
    const settings = plainSettings(null);
    expect(settings).toEqual(DEFAULT_SIMULATOR_SETTINGS);
    settings.resource_hosts.push('changed');
    settings.limits.max_sessions = 99;
    expect(DEFAULT_SIMULATOR_SETTINGS.resource_hosts).not.toContain('changed');
    expect(DEFAULT_SIMULATOR_SETTINGS.limits.max_sessions).toBe(2);
    expect(DEFAULT_SIMULATOR_SETTINGS.production.enabled).toBe(true);
  });

  it('take what is stored and fill in what an older row does not have', () => {
    const stored = { emergency_stop: true, production: { enabled: true }, resource_hosts: [], limits: { max_sessions: 5 } as never };
    expect(plainSettings(stored)).toEqual({
      ...DEFAULT_SIMULATOR_SETTINGS,
      emergency_stop: true,
      production: { enabled: true },
      resource_hosts: [],
      limits: { ...DEFAULT_SIMULATOR_SETTINGS.limits, max_sessions: 5 },
    });
  });
});

describe('an account at a glance', () => {
  const now = Date.parse('2026-12-01T00:00:00Z');
  const rotated = (daysAgo: number, every: number) => rotationStatus({ rotated_at: new Date(now - daysAgo * DAY_MS), rotate_every_days: every }, now);

  it('says how its password stands against its schedule', () => {
    expect(rotated(1000, 0)).toBe('NONE');
    expect(rotated(0, 30)).toBe('FRESH');
    expect(rotated(23, 30)).toBe('FRESH');
    expect(rotated(24, 30)).toBe('DUE_SOON');
    expect(rotated(30, 30)).toBe('DUE_SOON');
    expect(rotated(31, 30)).toBe('OVERDUE');
    expect(rotationStatus({ rotated_at: new Date(), rotate_every_days: 30 })).toBe('FRESH');
  });

  it('is expired from its last moment on', () => {
    expect(isExpired({ expires_at: null }, now)).toBe(false);
    expect(isExpired({ expires_at: new Date(now + 1) }, now)).toBe(false);
    expect(isExpired({ expires_at: new Date(now) }, now)).toBe(true);
    expect(isExpired({ expires_at: new Date(0) })).toBe(true);
  });

  it('hints at the identifier without giving it', () => {
    expect(hintOf('demo.host@duncit.com')).toBe('d•••@duncit.com');
    expect(hintOf('9876543210')).toBe('•••10');
    expect(hintOf('@handle')).toBe('•••le');
    expect(hintOf('')).toBe('');
  });
});

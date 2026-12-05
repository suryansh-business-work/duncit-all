import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { shortLinkService } from '@modules/crm/marketing/shortLink.service';
import { LiveLinkModel } from '../../liveUsers/liveLink.model';
import { liveUsersResolvers } from '../../liveUsers/liveUsers.resolver';
import { MAX_ATTEMPTS } from '../../liveUsers/liveLink.access';
import { liveUsersDashboard } from '../../liveUsers/liveUsers.dashboard';

/**
 * Share links to the Real-Time Users dashboard, end to end through the
 * resolvers against a real database: who may make which kind, what a screen
 * learns before it is let in, the password exchange and its attempt limit,
 * and that expiry and revoking close a link on every screen at once. The
 * reading itself is stubbed (liveUsers.dashboard.int.test.ts covers it); the
 * short link is Marketing's and is stubbed at its service.
 */

jest.mock('@modules/crm/marketing/shortLink.service', () => ({
  shortLinkService: { create: jest.fn() },
}));
jest.mock('../../liveUsers/liveUsers.dashboard', () => ({
  liveUsersDashboard: jest.fn(() => Promise.resolve({ reading: true })),
}));

const { Query, Mutation } = liveUsersResolvers;

const ctx = (roles: string[] | null, ip = '203.0.113.7') => {
  const context = makeContext(roles ? { id: new Types.ObjectId().toHexString(), roles: ['USER', ...roles] } : null);
  return { ...context, req: { ip } as never };
};
const superAdmin = () => ctx(['SUPER_ADMIN']);
const analyst = () => ctx(['ANALYTICS_MANAGER']);

const input = (overrides: Record<string, unknown> = {}) => ({
  label: 'Office TV',
  access: 'SIGNED_IN',
  expires_in_days: 30,
  filter: { range: 'LAST_7_DAYS', platform: 'ANDROID' },
  ...overrides,
});

const create = (context: ReturnType<typeof ctx>, overrides: Record<string, unknown> = {}) =>
  Mutation.createLiveDashboardLink(null, { input: input(overrides) }, context);

const tokenOf = async (id: string) => (await LiveLinkModel.findById(id).lean())?.token ?? '';

const code = (error: unknown) => (error as { extensions?: { code?: string } }).extensions?.code;
async function codeOf(run: () => unknown): Promise<string | undefined> {
  try {
    await run();
  } catch (error) {
    return code(error);
  }
  return undefined;
}

beforeAll(async () => {
  await LiveLinkModel.init();
}, 60_000);

beforeEach(() => {
  jest.mocked(shortLinkService.create).mockReset();
  jest.mocked(shortLinkService.create).mockResolvedValue({ code: 'Ab3dE5gH', short_url: 'https://duncit.com/Ab3dE5gH' } as never);
  jest.mocked(liveUsersDashboard).mockClear();
});

describe('making links', () => {
  it('makes a signed-in link with its filters, a short link and an admin URL', async () => {
    const link = await create(analyst());
    expect(link).toMatchObject({
      label: 'Office TV',
      access: 'SIGNED_IN',
      state: 'ACTIVE',
      short_url: 'https://duncit.com/Ab3dE5gH',
      filter: { range: 'LAST_7_DAYS', platform: 'ANDROID', country: null, state: null, location_id: null },
      view_count: 0,
    });
    expect(link.url).toMatch(/\/live\/[\w-]{32}$/);
    expect(shortLinkService.create).toHaveBeenCalledWith(
      expect.objectContaining({ destination_url: link.url, source: 'DIRECT_LINK_SHARE', medium: 'OTHER' }),
      expect.any(String)
    );
  });

  it('expires the link after the chosen number of days', async () => {
    const before = Date.now();
    const link = await create(analyst(), { expires_in_days: 7 });
    const ms = Date.parse(link.expires_at) - before;
    expect(ms).toBeGreaterThanOrEqual(7 * 86_400_000 - 1000);
    expect(ms).toBeLessThanOrEqual(7 * 86_400_000 + 5000);
  });

  it('still makes the link when the short link cannot be made, without a short URL', async () => {
    jest.mocked(shortLinkService.create).mockRejectedValue(new Error('blocked domain'));
    const link = await create(analyst());
    expect(link.short_url).toBeNull();
    expect(link.state).toBe('ACTIVE');
  });

  it('stores a password link with a hash, never the password, and never returns either', async () => {
    const link = await create(analyst(), { access: 'PASSWORD', password: 'tv-room-2026' });
    const stored = await LiveLinkModel.findById(link.id).select('+password_hash').lean();
    expect(stored?.password_hash).toMatch(/^\$2[aby]\$10\$/);
    expect(JSON.stringify(link)).not.toContain('tv-room-2026');
    expect(link).not.toHaveProperty('password_hash');
  });

  it('lets only a Super Admin make a link that opens without sign-in or password', async () => {
    expect(await codeOf(async () => create(analyst(), { access: 'PUBLIC' }))).toBe('FORBIDDEN');
    expect((await create(superAdmin(), { access: 'PUBLIC' })).access).toBe('PUBLIC');
  });

  it('refuses roles that cannot share, before reading the input', async () => {
    expect(await codeOf(async () => create(ctx(['CITY_ADMIN'], '1.1.1.1')))).toBe('FORBIDDEN');
    expect(await codeOf(async () => create(ctx(null)))).toBe('UNAUTHENTICATED');
    expect(await LiveLinkModel.countDocuments()).toBe(0);
  });

  it.each([
    [{ label: '' }, 'label'],
    [{ label: 'x'.repeat(81) }, 'label'],
    [{ access: 'PASSWORD', password: 'short' }, 'password'],
    [{ access: 'PASSWORD' }, 'password'],
    [{ access: 'SIGNED_IN', password: 'tv-room-2026' }, 'password'],
    [{ expires_in_days: 0 }, 'expires_in_days'],
    [{ expires_in_days: 91 }, 'expires_in_days'],
    [{ expires_in_days: 1.5 }, 'expires_in_days'],
    [{ filter: { platform: 'WINDOWS' } }, 'filter.platform'],
  ])('refuses %j naming the field %s, and saves nothing', async (overrides, field) => {
    let fields: Array<{ field: string }> = [];
    try {
      await create(analyst(), overrides);
    } catch (error) {
      expect(code(error)).toBe('BAD_USER_INPUT');
      fields = (error as { extensions: { fields: Array<{ field: string }> } }).extensions.fields;
    }
    expect(fields.map((f) => f.field)).toContain(field);
    expect(await LiveLinkModel.countDocuments()).toBe(0);
  });
});

describe('listing and revoking', () => {
  it('lists links newest first for sharers only', async () => {
    await create(analyst(), { label: 'First' });
    await create(analyst(), { label: 'Second' });
    const links = await Query.liveDashboardLinks(null, {}, analyst());
    expect(links.map((link) => link.label)).toEqual(['Second', 'First']);
    expect(() => Query.liveDashboardLinks(null, {}, ctx(['CITY_ADMIN']))).toThrow();
  });

  it('turns a link off for good, recording who did it, and closes it on every screen', async () => {
    const link = await create(superAdmin(), { access: 'PUBLIC' });
    const by = analyst();
    const revoked = await Mutation.revokeLiveDashboardLink(null, { id: link.id }, by);
    expect(revoked.state).toBe('REVOKED');
    expect(String((await LiveLinkModel.findById(link.id).lean())?.revoked_by)).toBe(by.user?.id);
    const token = await tokenOf(link.id);
    expect(await codeOf(async () => Query.sharedLiveUsersDashboard(null, { token }, ctx(null)))).toBe('LINK_REVOKED');
    expect((await Query.liveDashboardLinkInfo(null, { token })).state).toBe('REVOKED');
  });

  it('answers NOT_FOUND for an unknown or malformed link id', async () => {
    expect(await codeOf(async () => Mutation.revokeLiveDashboardLink(null, { id: new Types.ObjectId().toHexString() }, analyst()))).toBe('NOT_FOUND');
    expect(await codeOf(async () => Mutation.revokeLiveDashboardLink(null, { id: 'nope' }, analyst()))).toBe('NOT_FOUND');
  });
});

describe('opening a link', () => {
  it('tells a screen how a link opens and nothing else', async () => {
    const link = await create(analyst(), { access: 'PASSWORD', password: 'tv-room-2026' });
    const info = await Query.liveDashboardLinkInfo(null, { token: await tokenOf(link.id) });
    expect(Object.keys(info).sort()).toEqual(['access', 'expires_at', 'filter', 'label', 'state']);
    expect(info).toMatchObject({ access: 'PASSWORD', label: 'Office TV', state: 'ACTIVE' });
  });

  it('answers NOT_FOUND for a token that is not a link', async () => {
    expect(await codeOf(async () => Query.liveDashboardLinkInfo(null, { token: 'not-a-token' }))).toBe('NOT_FOUND');
    expect(await codeOf(async () => Query.liveDashboardLinkInfo(null, { token: 'x'.repeat(65) }))).toBe('NOT_FOUND');
  });

  it('opens a public link to anyone, with its own filters, platform-wide', async () => {
    const link = await create(superAdmin(), { access: 'PUBLIC' });
    const reading = await Query.sharedLiveUsersDashboard(null, { token: await tokenOf(link.id) }, ctx(null));
    expect(reading).toEqual({ reading: true });
    expect(liveUsersDashboard).toHaveBeenCalledWith(
      { range: 'LAST_7_DAYS', country: null, state: null, location_id: null, platform: 'ANDROID' },
      null
    );
  });

  it('lets the viewer change the filters, still checked like any filter', async () => {
    const link = await create(superAdmin(), { access: 'PUBLIC' });
    const token = await tokenOf(link.id);
    await Query.sharedLiveUsersDashboard(null, { token, filter: { range: 'TODAY' } }, ctx(null));
    expect(liveUsersDashboard).toHaveBeenLastCalledWith({ range: 'TODAY' }, null);
    expect(await codeOf(async () => Query.sharedLiveUsersDashboard(null, { token, filter: { location_id: '1' } }, ctx(null)))).toBe('BAD_USER_INPUT');
  });

  it('counts a screen refreshing all day as one view a minute', async () => {
    const link = await create(superAdmin(), { access: 'PUBLIC' });
    const token = await tokenOf(link.id);
    await Query.sharedLiveUsersDashboard(null, { token }, ctx(null));
    await Query.sharedLiveUsersDashboard(null, { token }, ctx(null));
    await new Promise((resolve) => setTimeout(resolve, 50));
    const stored = await LiveLinkModel.findById(link.id).lean();
    expect(stored?.view_count).toBe(1);
    expect(stored?.last_viewed_at).toBeInstanceOf(Date);
  });

  it('asks a signed-in link for a session with a dashboard-sharing role', async () => {
    const link = await create(analyst());
    const token = await tokenOf(link.id);
    expect(await codeOf(async () => Query.sharedLiveUsersDashboard(null, { token }, ctx(null)))).toBe('UNAUTHENTICATED');
    expect(await codeOf(async () => Query.sharedLiveUsersDashboard(null, { token }, ctx(['SUPPORT_USER'])))).toBe('FORBIDDEN');
    expect(await Query.sharedLiveUsersDashboard(null, { token }, analyst())).toEqual({ reading: true });
  });

  it('refuses an expired link', async () => {
    const link = await create(superAdmin(), { access: 'PUBLIC' });
    await LiveLinkModel.updateOne({ _id: link.id }, { $set: { expires_at: new Date(Date.now() - 1000) } });
    const token = await tokenOf(link.id);
    expect(await codeOf(async () => Query.sharedLiveUsersDashboard(null, { token }, ctx(null)))).toBe('LINK_EXPIRED');
    expect((await Query.liveDashboardLinkInfo(null, { token })).state).toBe('EXPIRED');
  });
});

describe('password links', () => {
  const makePasswordLink = async () => {
    const link = await create(analyst(), { access: 'PASSWORD', password: 'tv-room-2026' });
    return { id: link.id, token: await tokenOf(link.id) };
  };

  it('needs a pass, and the right password buys one that opens the link', async () => {
    const { token } = await makePasswordLink();
    expect(await codeOf(async () => Query.sharedLiveUsersDashboard(null, { token }, ctx(null)))).toBe('PASSWORD_REQUIRED');
    const unlocked = await Mutation.unlockLiveDashboard(null, { token, password: 'tv-room-2026' }, ctx(null));
    expect(unlocked.pass.split('.')).toHaveLength(3);
    expect(Date.parse(unlocked.expires_at)).toBeGreaterThan(Date.now());
    expect(await Query.sharedLiveUsersDashboard(null, { token, pass: unlocked.pass }, ctx(null))).toEqual({ reading: true });
  });

  it('does not let one link’s pass open another', async () => {
    const first = await makePasswordLink();
    const second = await makePasswordLink();
    const { pass } = await Mutation.unlockLiveDashboard(null, { token: first.token, password: 'tv-room-2026' }, ctx(null));
    expect(await codeOf(async () => Query.sharedLiveUsersDashboard(null, { token: second.token, pass }, ctx(null)))).toBe('PASSWORD_REQUIRED');
  });

  it('ends every pass when the password version moves', async () => {
    const { id, token } = await makePasswordLink();
    const { pass } = await Mutation.unlockLiveDashboard(null, { token, password: 'tv-room-2026' }, ctx(null));
    await LiveLinkModel.updateOne({ _id: id }, { $inc: { password_version: 1 } });
    expect(await codeOf(async () => Query.sharedLiveUsersDashboard(null, { token, pass }, ctx(null)))).toBe('PASSWORD_REQUIRED');
  });

  it('refuses a wrong password, then stops answering after too many from one address', async () => {
    const { token } = await makePasswordLink();
    const guess = (ip: string, password = 'wrong-guess') => Mutation.unlockLiveDashboard(null, { token, password }, ctx(null, ip));
    for (let i = 0; i < MAX_ATTEMPTS; i += 1) expect(await codeOf(async () => guess('198.51.100.1'))).toBe('WRONG_PASSWORD');
    expect(await codeOf(async () => guess('198.51.100.1', 'tv-room-2026'))).toBe('TOO_MANY_ATTEMPTS');
    // Another address is not locked out by the first one's guesses.
    expect((await guess('198.51.100.2', 'tv-room-2026')).pass).toBeTruthy();
  });

  it('refuses to unlock a link that has no password', async () => {
    const link = await create(analyst());
    expect(await codeOf(async () => Mutation.unlockLiveDashboard(null, { token: await tokenOf(link.id), password: 'anything' }, ctx(null)))).toBe('BAD_USER_INPUT');
  });
});

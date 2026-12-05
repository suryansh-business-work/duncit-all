import { beforeEach, describe, expect, it, vi } from 'vitest';
import { login, loginSchema, verifyIdentity, type LoginRequest } from '../../src/auth/login.ts';
import type { BrowserSession } from '../../src/browser/session.ts';
import type { FakePage } from '../helpers/browser.ts';
import { FakeLocator } from '../helpers/locator.ts';
import { runInPage } from '../helpers/page.ts';
import { openSession } from '../helpers/sessions.ts';

const SECRET = 'hunter2-Vault-Secret';
const IDENTIFIER = 'rahul@duncit.com';
const TOKEN = 'session-token-of-the-application';
const LOGIN_URL = 'https://app.duncit.test/login';
const GRAPHQL_URL = 'https://api.duncit.test/graphql';

const requestOf = (changes: Partial<LoginRequest> = {}): LoginRequest =>
  loginSchema.parse({
    adapter: 'PASSWORD_FORM',
    login_url: LOGIN_URL,
    identifier: IDENTIFIER,
    secret: SECRET,
    storage_key: 'duncit_token',
    graphql_url: GRAPHQL_URL,
    ...changes,
  });

/** The sign-in screen: one element per thing sign-in looks for, found by a piece of its selector. */
const SCREEN = {
  email: 'field-email',
  phoneTab: 'login-channel-PHONE',
  phoneCode: 'phoneExtension',
  phone: 'phoneNumber',
  password: 'field-password',
  submit: 'login-submit',
  challenge: 'one-time-code',
  refusal: 'login-error',
} as const;
type Part = keyof typeof SCREEN;

let session: BrowserSession;
let screen: Record<Part, FakeLocator>;
let page: FakePage;
let post: ReturnType<typeof vi.fn>;
/** What the application keeps in the page once somebody is signed in. */
let stored: Record<string, string>;
const waitForTimeout = vi.fn(async (_ms: number) => undefined);

const answer = (body: unknown, ok = true) => ({ ok: () => ok, json: async () => body });
const me = (user: unknown) => answer({ data: { me: user } });
const signsIn = (): void => {
  screen.submit.click.mockImplementation(async () => {
    stored.duncit_token = TOKEN;
  });
};

beforeEach(async () => {
  const opened = await openSession();
  ({ session } = opened);
  ({ page } = opened.browser);
  stored = {};
  screen = Object.fromEntries(Object.keys(SCREEN).map((part) => [part, new FakeLocator()])) as Record<Part, FakeLocator>;
  post = vi.fn(async () => me({ user_id: 'u1', roles: ['USER', 'HOST'] }));
  waitForTimeout.mockReset().mockResolvedValue(undefined);
  Object.assign(opened.browser.context, { request: { post } });
  Object.assign(page, {
    waitForTimeout,
    locator: (selector: string): FakeLocator => {
      const part = (Object.keys(SCREEN) as Part[]).find((name) => selector.includes(SCREEN[name]));
      if (!part) throw new Error(`Nothing is found by ${selector}`);
      return screen[part];
    },
    evaluate: vi.fn(async (run: (key: string) => unknown, key: string) => runInPage({ localStorage: { getItem: (name: string) => stored[name] ?? null } }, () => run(key))),
  });
});

/** Everything the session wrote down. */
const written = (): string => JSON.stringify(session.events.after(0, 1_000));

describe('signing in with a password', () => {
  it('fills the application’s own form, and says who it turned out to be', async () => {
    signsIn();
    expect(await login(session, requestOf())).toEqual({ status: 'AUTHENTICATED', code: '', identity: { user_id: 'u1', roles: ['USER', 'HOST'] } });
    expect(page.goto).toHaveBeenLastCalledWith(LOGIN_URL, expect.anything());
    expect(screen.email.fill).toHaveBeenCalledExactlyOnceWith(IDENTIFIER, { timeout: 15_000 });
    expect(screen.password.fill).toHaveBeenCalledExactlyOnceWith(SECRET, { timeout: 15_000 });
    expect(screen.submit.click).toHaveBeenCalledOnce();
    expect(screen.phoneTab.click).not.toHaveBeenCalled();
    expect(screen.email.filter).toHaveBeenCalledWith({ visible: true });
    expect(session.actor).toBe('SYSTEM');
  });

  it('fills a phone form, with its country code when it has one', async () => {
    signsIn();
    const request = requestOf({ adapter: 'PHONE_PASSWORD_FORM', identifier: '9876543210', phone_extension: '+91' });
    expect((await login(session, request)).status).toBe('AUTHENTICATED');
    expect(screen.phoneTab.click).toHaveBeenCalledOnce();
    expect(screen.phoneCode.fill).toHaveBeenCalledExactlyOnceWith('+91', { timeout: 15_000 });
    expect(screen.phone.fill).toHaveBeenCalledExactlyOnceWith('9876543210', { timeout: 15_000 });
    expect(screen.email.fill).not.toHaveBeenCalled();
  });

  it.each([
    ['the form has no country code', '+91', 0],
    ['the account has none', '', 1],
  ])('leaves the country code alone when %s', async (_why, phone_extension, present) => {
    signsIn();
    screen.phoneCode.present = present;
    const request = requestOf({ adapter: 'PHONE_PASSWORD_FORM', identifier: '9876543210', phone_extension });
    expect((await login(session, request)).status).toBe('AUTHENTICATED');
    expect(screen.phoneCode.fill).not.toHaveBeenCalled();
    expect(screen.phone.fill).toHaveBeenCalledOnce();
  });

  it('waits for the application to answer', async () => {
    waitForTimeout.mockImplementation(async () => {
      if (waitForTimeout.mock.calls.length === 3) stored.duncit_token = TOKEN;
    });
    expect((await login(session, requestOf())).status).toBe('AUTHENTICATED');
    expect(waitForTimeout.mock.calls).toEqual([[250], [250], [250]]);
  });
});

describe('when it takes a person', () => {
  it('opens the screen and leaves it to them', async () => {
    expect(await login(session, requestOf({ adapter: 'HUMAN', identifier: '', secret: '' }))).toEqual({ status: 'AUTHENTICATION_REQUIRED', code: 'HUMAN_SIGN_IN', identity: null });
    expect(page.goto).toHaveBeenLastCalledWith(LOGIN_URL, expect.anything());
    for (const element of Object.values(screen)) expect(element.fill).not.toHaveBeenCalled();
  });

  it('stops at a second factor', async () => {
    screen.challenge.shown = true;
    expect(await login(session, requestOf())).toEqual({ status: 'AUTHENTICATION_REQUIRED', code: 'SECOND_FACTOR', identity: null });
  });

  it('does not take a session nobody vouches for as signed in', async () => {
    signsIn();
    post.mockResolvedValue(me(null));
    expect(await login(session, requestOf())).toEqual({ status: 'AUTHENTICATION_REQUIRED', code: 'VERIFICATION_PENDING', identity: null });
  });
});

describe('when it does not work', () => {
  it('says the application refused', async () => {
    screen.refusal.shown = true;
    expect(await login(session, requestOf())).toEqual({ status: 'FAILED', code: 'REFUSED_BY_APPLICATION', identity: null });
  });

  it('gives up after 25 seconds without an answer', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const started = Date.now();
    waitForTimeout.mockImplementation(async (ms) => {
      vi.setSystemTime(Date.now() + ms);
    });
    expect(await login(session, requestOf())).toEqual({ status: 'FAILED', code: 'NO_ANSWER', identity: null });
    expect(Date.now() - started).toBe(25_000);
    vi.useRealTimers();
  });

  it('goes on looking while the page cannot be asked', async () => {
    screen.challenge.isVisible.mockRejectedValueOnce(new Error('Execution context was destroyed'));
    vi.mocked(page.evaluate).mockRejectedValueOnce(new Error('Execution context was destroyed'));
    waitForTimeout.mockImplementation(async () => {
      screen.refusal.shown = true;
    });
    expect((await login(session, requestOf())).code).toBe('REFUSED_BY_APPLICATION');
    expect(waitForTimeout).toHaveBeenCalledOnce();
  });

  it.each([{ identifier: '' }, { secret: '' }])('refuses an account without its details (%j)', async (missing) => {
    await expect(login(session, requestOf(missing))).rejects.toMatchObject({ code: 'INCOMPLETE_ACCOUNT', status: 422, message: 'This account has no sign-in details' });
    expect(screen.submit.click).not.toHaveBeenCalled();
  });

  it('never goes to a sign-in page that is not allowed', async () => {
    await expect(login(session, requestOf({ login_url: 'https://evil.test/login' }))).rejects.toMatchObject({ code: 'BLOCKED_NAVIGATION' });
    expect(screen.password.fill).not.toHaveBeenCalled();
  });
});

describe('the secret', () => {
  const quoting = (): Error => new Error(`locator.fill: Timeout 15000ms exceeded.\nCall log:\n  - fill("${SECRET}") as ${IDENTIFIER}`);

  it.each(['email', 'password', 'submit'] as const)('is not repeated when the %s step fails in words that quote it', async (part) => {
    screen[part].fill.mockRejectedValue(quoting());
    screen[part].click.mockRejectedValue(quoting());
    const answered = await login(session, requestOf());
    expect(answered).toEqual({ status: 'FAILED', code: 'LOGIN_FORM_NOT_FOUND', identity: null });
    expect(written()).not.toContain(SECRET);
    expect(written()).not.toContain(IDENTIFIER);
  });

  it('is not repeated when the page is lost while its answer is awaited', async () => {
    waitForTimeout.mockRejectedValue(quoting());
    const answered = await login(session, requestOf());
    expect(answered).toEqual({ status: 'FAILED', code: 'NO_ANSWER', identity: null });
    expect(written()).not.toContain(SECRET);
  });

  it('is not repeated when it is given without the rest of the account', async () => {
    const refused = await login(session, requestOf({ identifier: '' })).catch((error: unknown) => error);
    expect(String((refused as Error).message) + String((refused as Error).stack)).not.toContain(SECRET);
    expect(written()).not.toContain(SECRET);
  });

  it('is in nothing the session says, writes or keeps after it worked', async () => {
    signsIn();
    const answered = await login(session, requestOf());
    const kept = JSON.stringify([answered, await session.info()]);
    for (const words of [SECRET, IDENTIFIER, TOKEN]) {
      expect(kept).not.toContain(words);
      expect(written()).not.toContain(words);
    }
  });
});

describe('who a session belongs to', () => {
  beforeEach(() => {
    stored.duncit_token = TOKEN;
  });

  const identity = () => verifyIdentity(session, { storage_key: 'duncit_token', graphql_url: GRAPHQL_URL });

  it('is asked of the application’s own API, as that session', async () => {
    expect(await identity()).toEqual({ user_id: 'u1', roles: ['USER', 'HOST'] });
    expect(post).toHaveBeenCalledExactlyOnceWith(GRAPHQL_URL, {
      data: { query: 'query SimulatorIdentity { me { user_id roles } }' },
      headers: { authorization: `Bearer ${TOKEN}` },
      timeout: 15_000,
    });
  });

  it('keeps only roles that are words', async () => {
    post.mockResolvedValue(me({ user_id: 'u1', roles: ['USER', 7, null, 'HOST'] }));
    expect(await identity()).toEqual({ user_id: 'u1', roles: ['USER', 'HOST'] });
  });

  it('is nobody, and nothing is asked, when there is no session', async () => {
    stored = {};
    expect(await identity()).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });

  it.each([
    ['refuses', () => answer({ data: { me: { user_id: 'u1', roles: [] } } }, false)],
    ['answers what is not JSON', () => ({ ok: () => true, json: async () => Promise.reject(new SyntaxError('<')) })],
    ['answers nothing', () => answer(null)],
    ['answers errors', () => answer({ errors: [{ message: 'no' }] })],
    ['knows nobody', () => me(null)],
    ['names no user', () => me({ roles: ['USER'] })],
    ['names a user that is not text', () => me({ user_id: 7, roles: [] })],
    ['names no roles', () => me({ user_id: 'u1', roles: 'ADMIN' })],
  ])('is nobody when the API %s', async (_what, given) => {
    post.mockResolvedValue(given());
    expect(await identity()).toBeNull();
  });

  it('is nobody when the API cannot be reached', async () => {
    post.mockRejectedValue(new Error('net::ERR_NAME_NOT_RESOLVED'));
    expect(await identity()).toBeNull();
  });
});

describe('loginSchema', () => {
  it.each([
    ['an adapter nobody wrote', { adapter: 'MAGIC_LINK' }],
    ['a place to look that could be script', { storage_key: 'a"];alert(1)' }],
    ['an address that is not one', { login_url: '/login' }],
    ['a secret longer than any form takes', { secret: 'x'.repeat(201) }],
  ])('refuses %s', (_what, changes) => {
    expect(loginSchema.safeParse({ ...requestOf(), ...changes }).success).toBe(false);
  });

  it('takes the dotted name the native app keeps its session under', () => {
    expect(loginSchema.parse({ ...requestOf(), storage_key: 'duncit.auth.token' }).storage_key).toBe('duncit.auth.token');
  });
});

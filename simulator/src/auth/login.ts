import type { Locator, Page } from 'playwright-core';
import { z } from 'zod';
import { WorkerError } from '../errors.ts';
import type { BrowserSession } from '../browser/session.ts';

/**
 * Signing in with a credential the API server opened for this one call.
 *
 * The identifier and the password are function arguments and nothing else: they
 * are never stored on the session, written to a log, put in an event or echoed
 * in an error. The sign-in itself is the application's own screen, filled the
 * way a person fills it, so every check that screen makes (two-factor, a
 * security question, a lock) still happens — when one does, the answer is
 * AUTHENTICATION_REQUIRED and a person finishes it.
 */

export const loginSchema = z.object({
  adapter: z.enum(['PASSWORD_FORM', 'PHONE_PASSWORD_FORM', 'HUMAN']),
  login_url: z.url(),
  identifier: z.string().max(200).default(''),
  phone_extension: z.string().max(6).default(''),
  secret: z.string().max(200).default(''),
  /** Where the application keeps its session, and where it can be asked who it belongs to. */
  storage_key: z.string().regex(/^[A-Za-z0-9._-]{1,60}$/),
  graphql_url: z.url(),
});

export type LoginRequest = z.infer<typeof loginSchema>;

export interface LoginIdentity {
  user_id: string;
  roles: string[];
}

export interface LoginResult {
  status: 'AUTHENTICATED' | 'AUTHENTICATION_REQUIRED' | 'FAILED';
  code: string;
  identity: LoginIdentity | null;
}

const FIELD_TIMEOUT_MS = 15_000;
const SETTLE_TIMEOUT_MS = 25_000;
const POLL_MS = 250;

const EMAIL_FIELD = '[data-testid="field-email"], input[name="email"], input[type="email"], input[autocomplete="username"]';
const PHONE_FIELD = 'input[name="phoneNumber"], input[autocomplete="tel-national"], input[type="tel"]';
const PHONE_CODE_FIELD = 'input[name="phoneExtension"]';
const PHONE_TAB = '[data-testid="login-channel-PHONE"]';
const PASSWORD_FIELD = '[data-testid="field-password"], input[name="password"], input[type="password"]';
const SUBMIT = '[data-testid="login-submit"], button[type="submit"]';
/** What a screen shows when a password alone is not enough. */
const CHALLENGE = 'input[autocomplete="one-time-code"], [data-testid*="otp" i] input, [data-testid*="two-factor" i], [data-testid*="security-verification" i]';
const REFUSAL = '[data-testid="login-error"], [role="alert"]';

const visible = (page: Page, selector: string): Locator => page.locator(selector).filter({ visible: true }).first();

async function fillPassword(page: Page, request: LoginRequest): Promise<void> {
  if (request.adapter === 'PHONE_PASSWORD_FORM') {
    const tab = visible(page, PHONE_TAB);
    await tab.click({ timeout: FIELD_TIMEOUT_MS });
    const code = visible(page, PHONE_CODE_FIELD);
    if (request.phone_extension && (await code.count()) > 0) await code.fill(request.phone_extension, { timeout: FIELD_TIMEOUT_MS });
    await visible(page, PHONE_FIELD).fill(request.identifier, { timeout: FIELD_TIMEOUT_MS });
  } else {
    await visible(page, EMAIL_FIELD).fill(request.identifier, { timeout: FIELD_TIMEOUT_MS });
  }
  await visible(page, PASSWORD_FIELD).fill(request.secret, { timeout: FIELD_TIMEOUT_MS });
  await visible(page, SUBMIT).click({ timeout: FIELD_TIMEOUT_MS });
}

const sessionOf = (page: Page, key: string): Promise<string> =>
  page.evaluate((name) => globalThis.localStorage.getItem(name) ?? '', key).catch(() => '');

const ME = 'query SimulatorIdentity { me { user_id roles } }';

/**
 * Asks the application's own API who the new session belongs to. The answer —
 * not the profile's label — is the identity the audit log records.
 */
export async function verifyIdentity(session: BrowserSession, request: Pick<LoginRequest, 'storage_key' | 'graphql_url'>): Promise<LoginIdentity | null> {
  const held = await sessionOf(session.page, request.storage_key);
  if (!held) return null;
  const answer = await session.browserContext.request
    .post(request.graphql_url, { data: { query: ME }, headers: { authorization: `Bearer ${held}` }, timeout: FIELD_TIMEOUT_MS })
    .catch(() => null);
  if (!answer?.ok()) return null;
  const body = (await answer.json().catch(() => null)) as { data?: { me?: { user_id?: unknown; roles?: unknown } | null } } | null;
  const me = body?.data?.me;
  if (typeof me?.user_id !== 'string' || !Array.isArray(me.roles)) return null;
  return { user_id: me.user_id, roles: me.roles.filter((role): role is string => typeof role === 'string') };
}

const result = (status: LoginResult['status'], code: string, identity: LoginIdentity | null = null): LoginResult => ({ status, code, identity });

const shown = (page: Page, selector: string): Promise<boolean> =>
  visible(page, selector)
    .isVisible()
    .catch(() => false);

/** Waits for the first of: a session, a challenge only a person can answer, a refusal. */
async function settle(session: BrowserSession, request: LoginRequest): Promise<LoginResult> {
  const { page } = session;
  const deadline = Date.now() + SETTLE_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (await sessionOf(page, request.storage_key)) {
      const identity = await verifyIdentity(session, request);
      return identity ? result('AUTHENTICATED', '', identity) : result('AUTHENTICATION_REQUIRED', 'VERIFICATION_PENDING');
    }
    if (await shown(page, CHALLENGE)) return result('AUTHENTICATION_REQUIRED', 'SECOND_FACTOR');
    if (await shown(page, REFUSAL)) return result('FAILED', 'REFUSED_BY_APPLICATION');
    await page.waitForTimeout(POLL_MS);
  }
  return result('FAILED', 'NO_ANSWER');
}

export async function login(session: BrowserSession, request: LoginRequest): Promise<LoginResult> {
  session.touch('SYSTEM');
  await session.goto(request.login_url);
  if (request.adapter === 'HUMAN') return result('AUTHENTICATION_REQUIRED', 'HUMAN_SIGN_IN');
  if (!request.identifier || !request.secret) throw new WorkerError('INCOMPLETE_ACCOUNT', 'This account has no sign-in details', 422);
  try {
    await fillPassword(session.page, request);
  } catch {
    // Playwright's own message quotes the value it was filling; it stops here.
    return result('FAILED', 'LOGIN_FORM_NOT_FOUND');
  }
  // Nor may what it says of a page that is lost while the answer is awaited.
  return settle(session, request).catch(() => result('FAILED', 'NO_ANSWER'));
}

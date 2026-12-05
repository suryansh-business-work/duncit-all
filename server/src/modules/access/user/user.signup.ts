/**
 * Where an account was created: the platform it signed up on, recorded once
 * when the document is shaped and never changed afterwards.
 *
 * `activity.platforms` (user.activity.ts) lists every platform an account has
 * ever used, so one member can sit under Android and iOS at once. Counting
 * registrations per platform needs a single answer per account — this is it,
 * which is what lets the Real-Time Users dashboard split the total without
 * counting anybody twice.
 *
 * Read from the request in flight (observability/requestIdentity), never from
 * the request body: the surface and OS headers each Duncit client declares.
 *  - NATIVE + ANDROID / IOS        → that app
 *  - NATIVE build in a browser     → MWEB (the native web build is the member web)
 *  - MWEB                          → MWEB
 *  - a console, a website, an MCP or table-API call → OTHER (created by staff or a tool)
 *  - no request (a script, a seed) → nothing; reporting shows it as UNKNOWN
 *
 * Accounts from before this field are filled in by user.signup.backfill.ts
 * from their earliest app session or sign-in, marked INFERRED.
 */
import { requestIdentity, type RequestIdentity } from '@observability/requestIdentity';
import { nativePlatformFromAgent } from './user.activity';
import type { SignupPlatform, SignupSource } from './user.constants';

const STAFF_SURFACES: ReadonlySet<string> = new Set(['PORTAL', 'ADMIN_PORTAL', 'WEBSITE']);

/** The sign-up platform a request identity points to, or null when it names none. */
export function signupPlatformOf(identity: RequestIdentity | undefined): SignupPlatform | null {
  if (!identity) return null;
  const surface = (identity.surface ?? '').toUpperCase();
  if (surface === 'MWEB') return 'MWEB';
  if (surface === 'NATIVE') {
    const declared = (identity.platform ?? '').toUpperCase();
    if (declared === 'ANDROID' || declared === 'IOS') return declared;
    const fromAgent = nativePlatformFromAgent(identity.user_agent ?? '');
    if (fromAgent === 'WEB') return 'MWEB';
    return fromAgent;
  }
  if (STAFF_SURFACES.has(surface) || identity.client) return 'OTHER';
  return null;
}

/** The `signup` subdocument for an account being created now; empty outside a request. */
export function signupStamp(): { signup?: { platform: SignupPlatform; source: SignupSource } } {
  const platform = signupPlatformOf(requestIdentity.current());
  return platform ? { signup: { platform, source: 'RECORDED' } } : {};
}

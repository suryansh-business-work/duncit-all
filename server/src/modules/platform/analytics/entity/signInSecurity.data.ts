import { LoginActivityModel } from '@modules/access/auth/login-activity/loginActivity.model';
import { UserModel } from '@modules/access/user/user.model';
import { OtpChallengeModel } from '@modules/platform/otp/otp.model';
import {
  PortalSecurityExceptionModel,
  PortalSecurityVerificationModel,
} from '@modules/portals/portalSecurity/portalSecurity.model';
import { LIVE_USERS } from './users.data';
import { inRange, type AnalyticsWindow } from './window';
import { perDay, tallyOf, whenTrue, type CountRow, type PeriodDayKey, type Tally } from './aggregates';

/**
 * What the Sign-in Security analytics page reads: the sign-ins members and
 * staff made, the Security Verification every console asks for, and the codes
 * going out right now. Counts only: no address, number, place or person leaves
 * this file.
 */

/* -------------------------------- sign-ins ------------------------------- */

/** The declared client of a sign-in, in capitals; empty when none was declared. */
const SURFACE = { $toUpper: '$surface' };
/** Both names a console has gone by. */
export const CONSOLE_SURFACES: readonly string[] = ['PORTAL', 'ADMIN_PORTAL'];

export interface LoginDay {
  _id: PeriodDayKey;
  value: number;
  portal: number;
}

export const loadLogins = (window: AnalyticsWindow) =>
  LoginActivityModel.aggregate<LoginDay>(
    perDay('signed_in_at', window, {
      value: { $sum: 1 },
      portal: whenTrue({ $in: [SURFACE, CONSOLE_SURFACES] }),
    })
  );

/** How many different accounts signed in. */
export async function countAccounts(from: Date, to: Date): Promise<number> {
  const [row] = await LoginActivityModel.aggregate<{ count: number }>([
    { $match: { signed_in_at: inRange(from, to) } },
    { $group: { _id: '$user_id' } },
    { $count: 'count' },
  ]);
  return row?.count ?? 0;
}

/** The period's sign-ins by method and by where they were made. */
export async function loadLoginMix(from: Date, to: Date) {
  const [mix] = await LoginActivityModel.aggregate<{ method: Tally[]; surface: Tally[] }>([
    { $match: { signed_in_at: inRange(from, to) } },
    { $facet: { method: [tallyOf({ $ifNull: ['$provider', 'none'] })], surface: [tallyOf(SURFACE)] } },
  ]);
  return mix;
}

export interface AccountProtection {
  two_factor: number;
  locked: number;
}

/** Live accounts with an authenticator app, and those locked out by wrong codes right now. */
export async function loadProtection(now: Date): Promise<AccountProtection> {
  const lockedNow = { $gt: ['$security.locked_until', now] };
  const [row] = await UserModel.aggregate<AccountProtection>([
    {
      $match: {
        ...LIVE_USERS,
        $or: [{ 'security.two_factor_enabled': true }, { 'security.locked_until': { $gt: now } }],
      },
    },
    {
      $group: {
        _id: null,
        two_factor: whenTrue({ $eq: ['$security.two_factor_enabled', true] }),
        locked: whenTrue(lockedNow),
      },
    },
  ]);
  return row ?? { two_factor: 0, locked: 0 };
}

/* ------------------------- security verification ------------------------- */

interface CheckCounts {
  verified: number;
  exceptions: number;
  denied: number;
}

export interface CheckDay extends CheckCounts {
  _id: PeriodDayKey;
}

export interface CheckPortal extends CheckCounts {
  _id: string;
}

const CHECK_SUMS = {
  verified: whenTrue({ $eq: ['$result', 'VERIFIED'] }),
  exceptions: whenTrue({ $eq: ['$result', 'EXCEPTION_APPROVED'] }),
  denied: whenTrue({ $eq: ['$result', 'LOCATION_DENIED'] }),
};

export const loadChecks = (window: AnalyticsWindow) =>
  PortalSecurityVerificationModel.aggregate<CheckDay>(perDay('created_at', window, CHECK_SUMS));

/** The period's checks per console. */
export const loadCheckPortals = (from: Date, to: Date) =>
  PortalSecurityVerificationModel.aggregate<CheckPortal>([
    { $match: { created_at: inRange(from, to) } },
    { $group: { _id: '$portal_key', ...CHECK_SUMS } },
  ]);

export const loadRequests = (window: AnalyticsWindow) =>
  PortalSecurityExceptionModel.aggregate<CountRow>(perDay('created_at', window));

export interface DecisionDay {
  _id: PeriodDayKey;
  value: number;
  /** Time the decided requests had waited, summed, in milliseconds. */
  waited: number;
}

export const loadDecisions = (window: AnalyticsWindow) =>
  PortalSecurityExceptionModel.aggregate<DecisionDay>(
    perDay('decided_at', window, {
      value: { $sum: 1 },
      waited: { $sum: { $subtract: ['$decided_at', '$created_at'] } },
    })
  );

/** Where the requests made in the period stand, and why no location was shared. */
export async function loadRequestMix(from: Date, to: Date) {
  const [mix] = await PortalSecurityExceptionModel.aggregate<{ status: Tally[]; error: Tally[] }>([
    { $match: { created_at: inRange(from, to) } },
    { $facet: { status: [tallyOf('$status')], error: [tallyOf({ $ifNull: ['$location_error', 'none'] })] } },
  ]);
  return mix;
}

export const countRequestsWaiting = () => PortalSecurityExceptionModel.countDocuments({ status: 'PENDING' });

/* ----------------------------- one-time codes ---------------------------- */

const HOUR_MS = 60 * 60 * 1000;

export interface RecentCodes {
  sent: number;
  verified: number;
  channels: Tally[];
}

/**
 * Codes sent in the last hour. A code's row is removed an hour after it
 * expires, so this is all that is ever recorded. A number another service had
 * already proven was sent nothing and is not counted.
 */
export async function loadRecentCodes(now: Date): Promise<RecentCodes> {
  const [found] = await OtpChallengeModel.aggregate<{
    totals: Array<{ sent: number; verified: number }>;
    channels: Tally[];
  }>([
    { $match: { last_sent_at: { $gte: new Date(now.getTime() - HOUR_MS) }, 'mediums.0': { $exists: true } } },
    {
      $facet: {
        totals: [
          { $group: { _id: null, sent: { $sum: 1 }, verified: whenTrue({ $gt: ['$verified_at', null] }) } },
        ],
        channels: [{ $unwind: '$mediums' }, tallyOf('$mediums')],
      },
    },
  ]);
  const totals = found.totals.at(0) ?? { sent: 0, verified: 0 };
  return { ...totals, channels: found.channels };
}

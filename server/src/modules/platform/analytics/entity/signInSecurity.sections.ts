import { oneOf } from '@utils/one-of';
import { OTP_MEDIUMS } from '@modules/platform/otp/otp.model';
import { PORTAL_REGISTRY } from '@modules/platform/portalMode/portalMode.registry';
import {
  EXCEPTION_STATUSES,
  LOCATION_ERROR_CODES,
  VERIFICATION_RESULTS,
} from '@modules/portals/portalSecurity/portalSecurity.constants';
import type { Tally } from './aggregates';
import { consoleLink } from './links';
import { breakdown, countMap, fixedSlices, pct, type AnalyticsBreakdown, type AnalyticsLeaderboard } from './shapes';
import { CONSOLE_SURFACES, type CheckPortal } from './signInSecurity.data';

/** The Sign-in Security page's splits and its ranking of consoles. */

export const PAGE = consoleLink('tech', '/security/login-verifications');
export const REQUESTS = consoleLink('tech', '/security/verification-requests');
export const AUTHENTICATION = consoleLink('tech', '/authentication');
export const USERS = consoleLink('admin', '/users');

/** Every way an account can sign in, and `none` for a sign-in that named none. */
const METHODS = ['EMAIL', 'GOOGLE', 'APPLE', 'OTP', 'TRUECALLER', 'none'] as const;
const PLACES = ['NATIVE', 'MWEB', 'PORTAL', 'WEBSITE', 'OTHER'] as const;
const isPlace = oneOf(PLACES);
const PORTAL_NAMES = new Map(PORTAL_REGISTRY.map((portal) => [portal.key, portal.name]));

/** Which of the places a declared client belongs to. */
function placeOf(surface: string): string {
  if (CONSOLE_SURFACES.includes(surface)) return 'PORTAL';
  return isPlace(surface) ? surface : 'OTHER';
}

function placeCounts(rows: ReadonlyArray<{ _id: string; count: number }>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(placeOf(row._id), (counts.get(placeOf(row._id)) ?? 0) + row.count);
  return counts;
}

interface BreakdownInput {
  /** The period's checks by result. */
  results: ReadonlyMap<string, number>;
  logins: { method: Tally[]; surface: Tally[] };
  requests: { status: Tally[]; error: Tally[] };
  channels: Tally[];
}

export function securityBreakdowns({ results, logins, requests, channels }: BreakdownInput): AnalyticsBreakdown[] {
  return [
    breakdown('sec_by_method', fixedSlices(METHODS, countMap(logins.method)), { link: USERS }),
    breakdown('sec_by_surface', fixedSlices(PLACES, placeCounts(logins.surface)), { link: USERS }),
    breakdown('sec_check_result', fixedSlices(VERIFICATION_RESULTS, results), { ordered: true, link: PAGE }),
    breakdown('sec_request_status', fixedSlices(EXCEPTION_STATUSES, countMap(requests.status)), {
      ordered: true,
      link: REQUESTS,
    }),
    breakdown('sec_location_error', fixedSlices([...LOCATION_ERROR_CODES, 'none'], countMap(requests.error)), {
      link: REQUESTS,
    }),
    breakdown('sec_codes_by_channel', fixedSlices(OTP_MEDIUMS, countMap(channels)), {
      scope: 'ALL_TIME',
      link: AUTHENTICATION,
    }),
  ];
}

const checksOf = (row: CheckPortal) => row.verified + row.exceptions + row.denied;

/** The ten consoles that asked for the check most, and how it went. */
export function consoleLeaderboard(portals: readonly CheckPortal[]): AnalyticsLeaderboard {
  const ranked = [...portals].sort((a, b) => checksOf(b) - checksOf(a) || a._id.localeCompare(b._id)).slice(0, 10);
  return {
    key: 'sec_consoles',
    columns: [
      { key: 'sec_checks', format: 'COUNT' },
      { key: 'sec_verified', format: 'COUNT' },
      { key: 'sec_exceptions', format: 'COUNT' },
      { key: 'sec_denied', format: 'COUNT' },
      { key: 'sec_check_rate', format: 'PERCENT' },
    ],
    link: PAGE,
    rows: ranked.map((row) => ({
      id: row._id,
      name: PORTAL_NAMES.get(row._id) ?? row._id,
      caption: null,
      link: null,
      values: [
        checksOf(row),
        row.verified,
        row.exceptions,
        row.denied,
        pct(row.verified + row.exceptions, checksOf(row)),
      ],
    })),
  };
}

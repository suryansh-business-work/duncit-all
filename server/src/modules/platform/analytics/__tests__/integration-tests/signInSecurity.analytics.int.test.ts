/**
 * Analytics > Sign-in Security against a real database: sign-ins by method and
 * place, protected and locked accounts, the consoles' Security Verification and
 * its requests, and the codes sent in the last hour.
 */
import { Types } from 'mongoose';
import { LoginActivityModel } from '@modules/access/auth/login-activity/loginActivity.model';
import { UserModel } from '@modules/access/user/user.model';
import { OtpChallengeModel } from '@modules/platform/otp/otp.model';
import {
  PortalSecurityExceptionModel,
  PortalSecurityVerificationModel,
} from '@modules/portals/portalSecurity/portalSecurity.model';
import { signInSecurityAnalytics } from '../../entity/signInSecurity.analytics';
import { dayKeyIn, resolvePeriod, resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const MIN = 60_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * MIN);
const ahead = (minutes: number) => new Date(Date.now() + minutes * MIN);
const window = resolveWindow(30, NOW);

const id = () => new Types.ObjectId();
const [AMY, BEN, CAT] = [id(), id(), id()];

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((k) => k.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries((page.breakdowns.find((b) => b.key === key)?.slices ?? []).map((s) => [s.key, s.value]));
const series = (page: EntityAnalyticsSections, trend: string, key: string) =>
  page.trends.find((t) => t.key === trend)?.series.find((s) => s.key === key)?.values ?? [];
const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

const login = (user_id: Types.ObjectId, provider: string | null, surface: string | null, signed_in_at: Date) => ({
  user_id, provider, surface, signed_in_at, ip: '203.0.113.9', city: 'Lucknow',
});
const check = (portal_key: string, result: string, created_at: Date) => ({
  user_id: id(), user_name: 'Secret Name', user_email: 'secret@duncit.test', ip_masked: '203.0.x.x',
  portal_key, result, created_at,
});
const request = (status: string, created_at: Date, location_error: string | null, decided_at: Date | null = null) => ({
  user_id: id(), user_name: 'Secret Name', portal_key: 'finance', reason: 'secret reason', status, created_at,
  location_error, decided_at,
});
const code = (mediums: string[], last_sent_at: Date, verified_at: Date | null = null) => ({
  purpose: 'LOGIN', mediums, last_sent_at, verified_at, code_hash: 'h', phone_number: '9876543210',
  expires_at: ahead(10), created_at: last_sent_at,
});

async function seed() {
  await LoginActivityModel.collection.insertMany([
    login(AMY, 'EMAIL', 'NATIVE', ago(1)),
    login(AMY, 'OTP', 'mweb', ago(2)),
    login(BEN, 'GOOGLE', 'PORTAL', ago(3)),
    login(BEN, 'EMAIL', 'ADMIN_PORTAL', ago(4)),
    login(CAT, 'APPLE', 'WEBSITE', ago(5)),
    // Neither a method nor a client was recorded, and a client nobody knows.
    login(CAT, null, null, ago(6)),
    login(CAT, 'TRUECALLER', 'TOASTER', ago(6)),
    login(AMY, 'EMAIL', 'PORTAL', ago(40)),
    login(AMY, 'EMAIL', 'NATIVE', ago(45)),
    login(AMY, 'EMAIL', 'NATIVE', ago(70)),
  ] as never[]);
  await UserModel.collection.insertMany([
    { _id: AMY, metadata: { deleted_at: null }, security: { two_factor_enabled: true } },
    { _id: BEN, metadata: { deleted_at: null }, security: { two_factor_enabled: true, locked_until: ahead(20) } },
    { _id: CAT, metadata: { deleted_at: null }, security: { two_factor_enabled: false, locked_until: minutesAgo(20) } },
    { _id: id(), metadata: { deleted_at: ago(1) }, security: { two_factor_enabled: true, locked_until: ahead(20) } },
    { _id: id(), metadata: { deleted_at: null } },
  ] as never[]);
  await PortalSecurityVerificationModel.collection.insertMany([
    check('finance', 'VERIFIED', ago(1)),
    check('finance', 'VERIFIED', ago(2)),
    check('finance', 'LOCATION_DENIED', ago(2)),
    check('tech', 'EXCEPTION_APPROVED', ago(3)),
    // A console that has been taken out of the registry since.
    check('old-console', 'VERIFIED', ago(4)),
    check('tech', 'LOCATION_DENIED', ago(40)),
    check('tech', 'VERIFIED', ago(41)),
    check('tech', 'VERIFIED', ago(70)),
  ] as never[]);
  await PortalSecurityExceptionModel.collection.insertMany([
    request('PENDING', ago(1), 'PERMISSION_DENIED'),
    request('USED', ago(4), 'TIMEOUT', new Date(ago(4).getTime() + 30 * MIN)),
    request('REJECTED', ago(5), null, new Date(ago(5).getTime() + 90 * MIN)),
    request('EXPIRED', ago(40), 'TIMEOUT', new Date(ago(40).getTime() + 10 * MIN)),
    request('PENDING', ago(80), 'TIMEOUT'),
  ] as never[]);
  await OtpChallengeModel.collection.insertMany([
    code(['SMS', 'WHATSAPP'], minutesAgo(5), minutesAgo(4)),
    code(['EMAIL'], minutesAgo(30)),
    code(['EMAIL'], minutesAgo(50), minutesAgo(49)),
    // Sent more than an hour ago, and one proven elsewhere that was never sent.
    code(['EMAIL'], minutesAgo(65), minutesAgo(64)),
    code([], minutesAgo(5), minutesAgo(5)),
  ] as never[]);
}

describe('signInSecurityAnalytics', () => {
  it('counts sign-ins, accounts, checks and requests in both periods', async () => {
    await seed();
    const page = await signInSecurityAnalytics(window);

    expect(kpi(page, 'sec_logins')).toMatchObject({ value: 7, previous: 2 });
    expect(kpi(page, 'sec_accounts')).toMatchObject({ value: 3, previous: 1 });
    expect(kpi(page, 'sec_portal_logins')).toMatchObject({ value: 2, previous: 1 });
    expect(kpi(page, 'sec_checks')).toMatchObject({ value: 5, previous: 2 });
    // Four of five let in now; one of two before.
    expect(kpi(page, 'sec_check_rate')).toMatchObject({ value: 80, previous: 50, format: 'PERCENT' });
    expect(kpi(page, 'sec_requests')).toMatchObject({ value: 3, previous: 1, higher_is_better: false });
    expect(kpi(page, 'sec_requests_waiting')).toMatchObject({ value: 2, previous: null });
    expect(kpi(page, 'sec_request_wait')).toMatchObject({ value: 60 * MIN, previous: 10 * MIN, format: 'DURATION' });
  });

  it('reads protected and locked accounts and the last hour of codes as they are now', async () => {
    await seed();
    const page = await signInSecurityAnalytics(window);

    // Deleted accounts and locks that have run out are left out.
    expect(kpi(page, 'sec_two_factor')).toMatchObject({ value: 2, previous: null });
    expect(kpi(page, 'sec_locked')).toMatchObject({ value: 1, previous: null, higher_is_better: false });
    expect(kpi(page, 'sec_codes_sent')).toMatchObject({ value: 3, previous: null });
    expect(kpi(page, 'sec_code_rate')).toMatchObject({ value: 66.7, previous: null, format: 'PERCENT' });
    expect(slices(page, 'sec_codes_by_channel')).toEqual({ SMS: 1, WHATSAPP: 1, EMAIL: 2 });
    expect(page.breakdowns.find((b) => b.key === 'sec_codes_by_channel')?.scope).toBe('ALL_TIME');
  });

  it('splits sign-ins by method and place, and checks and requests by outcome', async () => {
    await seed();
    const page = await signInSecurityAnalytics(window);

    expect(slices(page, 'sec_by_method')).toEqual({ EMAIL: 2, GOOGLE: 1, APPLE: 1, OTP: 1, TRUECALLER: 1, none: 1 });
    // Both console names are one place; an unknown or missing client is the rest.
    expect(slices(page, 'sec_by_surface')).toEqual({ NATIVE: 1, MWEB: 1, PORTAL: 2, WEBSITE: 1, OTHER: 2 });
    expect(slices(page, 'sec_check_result')).toEqual({ VERIFIED: 3, EXCEPTION_APPROVED: 1, LOCATION_DENIED: 1 });
    expect(slices(page, 'sec_request_status')).toEqual({ PENDING: 1, APPROVED: 0, REJECTED: 1, USED: 1, EXPIRED: 0 });
    expect(slices(page, 'sec_location_error')).toEqual({
      PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 0, TIMEOUT: 1, UNSUPPORTED: 0, none: 1,
    });
  });

  it('draws each day of the period', async () => {
    await seed();
    const page = await signInSecurityAnalytics(window);
    const at = (days: number) => window.buckets.indexOf(dayKeyIn(ago(days), window.zone));

    expect(sum(series(page, 'sec_signins', 'sec_logins'))).toBe(7);
    expect(series(page, 'sec_signins', 'sec_portal_logins')[at(3)]).toBe(1);
    expect(sum(series(page, 'sec_check_results', 'sec_verified'))).toBe(3);
    expect(sum(series(page, 'sec_check_results', 'sec_exceptions'))).toBe(1);
    expect(series(page, 'sec_check_results', 'sec_denied')[at(2)]).toBe(1);
    expect(sum(series(page, 'sec_request_flow', 'sec_requests'))).toBe(3);
    expect(sum(series(page, 'sec_request_flow', 'sec_requests_decided'))).toBe(2);
  });

  it('ranks consoles by checks, named, with how they went', async () => {
    await seed();
    const rows = (await signInSecurityAnalytics(window)).leaderboard?.rows ?? [];

    expect(rows).toEqual([
      { id: 'finance', name: 'Finance', caption: null, link: null, values: [3, 2, 0, 1, 66.7] },
      { id: 'old-console', name: 'old-console', caption: null, link: null, values: [1, 1, 0, 0, 100] },
      { id: 'tech', name: 'Tech', caption: null, link: null, values: [1, 0, 1, 0, 100] },
    ]);
  });

  it('gives no comparison for a period whose rows have already been removed', async () => {
    await seed();
    const quarter = await signInSecurityAnalytics(resolveWindow(90, NOW));
    // Sign-ins are kept for 90 days, the checks for 180: the 90 before this quarter are only partly there.
    expect(kpi(quarter, 'sec_logins')).toMatchObject({ value: 10, previous: null });
    expect(kpi(quarter, 'sec_accounts')?.previous).toBeNull();
    const month = await signInSecurityAnalytics(resolveWindow(60, NOW));
    expect(kpi(month, 'sec_logins')?.previous).toBeNull();
    // 60 days before 60 days is inside the 180 the checks are kept for.
    expect(kpi(month, 'sec_checks')).toMatchObject({ value: 7, previous: 1 });
    const lastYear = await signInSecurityAnalytics(resolvePeriod({ days: 30, compare: 'YEAR' }, NOW));
    expect(kpi(lastYear, 'sec_checks')).toMatchObject({ value: 5, previous: null });
  });

  it('carries no address, number, name, place or reason', async () => {
    await seed();
    const text = JSON.stringify(await signInSecurityAnalytics(window));
    for (const hidden of ['203.0', '9876543210', 'secret@duncit.test', 'Secret Name', 'secret reason', 'Lucknow']) {
      expect(text).not.toContain(hidden);
    }
  });

  it('links every widget to the console it is worked on in', async () => {
    const page = await signInSecurityAnalytics(window);
    expect(page.link).toEqual({ surface: 'tech', path: '/security/login-verifications' });
    expect(kpi(page, 'sec_requests')?.link).toEqual({ surface: 'tech', path: '/security/verification-requests' });
    expect(kpi(page, 'sec_codes_sent')?.link).toEqual({ surface: 'tech', path: '/authentication' });
    const widgets = [...page.kpis, ...page.trends, ...page.breakdowns, page.leaderboard];
    expect(widgets.every((widget) => widget?.link)).toBe(true);
  });

  it('reads an empty database as zeros', async () => {
    const page = await signInSecurityAnalytics(window);
    expect(page.kpis).toHaveLength(12);
    expect(page.kpis.every((k) => k.value === 0)).toBe(true);
    expect(page.breakdowns.every((b) => b.slices.every((s) => s.value === 0))).toBe(true);
    expect(page.trends.every((t) => t.series.every((s) => sum(s.values) === 0))).toBe(true);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});

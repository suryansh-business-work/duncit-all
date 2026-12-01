/**
 * Analytics > Trust and Safety against a real database: deletion requests and
 * how they ended, account health deductions and appeals, blocks, verifications,
 * and the staff who decided.
 */
import { Types } from 'mongoose';
import { AccountDeletionRequestModel } from '@modules/access/accountDeletion/accountDeletion.model';
import { HealthAdjustmentModel } from '@modules/access/accountHealth/accountHealth.model';
import { HealthAppealModel } from '@modules/access/accountHealth/healthAppeal.model';
import { UserBlockModel } from '@modules/access/block/userBlock.model';
import { UserModel } from '@modules/access/user/user.model';
import { UserVerificationModel } from '@modules/access/verification/verification.model';
import { trustSafetyAnalytics } from '../../entity/trustSafety.analytics';
import { dayKeyIn, resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const ahead = (days: number) => new Date(NOW.getTime() + days * DAY);
const window = resolveWindow(30, NOW);

const id = () => new Types.ObjectId();
const [RIYA, SAM, REMOVED] = [id(), id(), id()];

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((k) => k.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries((page.breakdowns.find((b) => b.key === key)?.slices ?? []).map((s) => [s.key, s.value]));
const series = (page: EntityAnalyticsSections, trend: string, key: string) =>
  page.trends.find((t) => t.key === trend)?.series.find((s) => s.key === key)?.values ?? [];
const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

let nextNo = 0;
const deletion = (status: string, requested_at: Date, more: Record<string, unknown> = {}) => {
  nextNo += 1;
  return {
    request_id: `DUN-ADR-${nextNo}`, user_id: id(), status, requested_at, reason: '', surface: 'APP',
    scheduled_delete_at: ahead(20), reviewed_at: null, reviewed_by: null, created_at: requested_at, ...more,
  };
};
const adjustment = (delta: number, subject_type: string, created_at: Date, more: Record<string, unknown> = {}) => ({
  delta, subject_type, subject_id: id(), subject_user_id: id(), created_at, waived_at: null, ...more,
});
const appeal = (status: string, created_at: Date, more: Record<string, unknown> = {}) => {
  nextNo += 1;
  return {
    appeal_no: `APL-${nextNo}`, adjustment_id: id(), subject_type: 'USER', subject_id: id(), appellant_id: id(),
    status, created_at, decided_at: null, decided_by: null, ...more,
  };
};
const block = (blocked_at: Date, unblocked_at: Date | null = null) => ({
  blocker_id: id(), blocked_id: id(), blocked_at, unblocked_at,
});
const verification = (status: string, created_at: Date, more: Record<string, unknown> = {}) => ({
  user_id: id(), type: 'IDENTITY', status, created_at, reviewed_at: null, reviewed_by: null, ...more,
});

async function seed() {
  await UserModel.collection.insertMany([
    { _id: RIYA, profile: { first_name: 'Riya', last_name: 'Sen' } },
    { _id: SAM, profile: { first_name: 'Sam' } },
  ] as never[]);
  await AccountDeletionRequestModel.collection.insertMany([
    deletion('PENDING', ago(2), { reason: 'Moving away', scheduled_delete_at: ahead(3) }),
    deletion('PENDING', ago(3), { scheduled_delete_at: ahead(25) }),
    // Never stamped with a date, so it has been due since it was asked for.
    deletion('PENDING', ago(40), { scheduled_delete_at: null }),
    deletion('PENDING', ago(90), { scheduled_delete_at: ago(60) }),
    deletion('COMPLETED', ago(20), { reviewed_at: ago(5), reviewed_by: RIYA }),
    // The scheduled sweep carried this one out: nobody is named on it.
    deletion('COMPLETED', ago(100), { reviewed_at: ago(6) }),
    deletion('CANCELLED', ago(10), { reviewed_at: ago(9), reason: '' }),
    deletion('REJECTED', ago(12), { reviewed_at: ago(11), reviewed_by: RIYA, reason: 'Too many mails' }),
    deletion('COMPLETED', ago(80), { reviewed_at: ago(45), reviewed_by: SAM }),
  ] as never[]);
  await HealthAdjustmentModel.collection.insertMany([
    adjustment(-10, 'USER', ago(1)),
    adjustment(-5, 'VENUE', ago(2)),
    // Given back on appeal, still a deduction that was made.
    adjustment(-5, 'USER', ago(3), { waived_at: ago(1) }),
    // A bonus is not a deduction.
    adjustment(10, 'USER', ago(1)),
    adjustment(-5, 'USER', ago(35)),
    adjustment(-5, 'USER', ago(65)),
  ] as never[]);
  await HealthAppealModel.collection.insertMany([
    appeal('PENDING', ago(1)),
    appeal('ACCEPTED', ago(4), { decided_at: ago(2), decided_by: RIYA }),
    appeal('DENIED', ago(5), { decided_at: ago(3), decided_by: REMOVED }),
    appeal('DENIED', ago(50), { decided_at: ago(4), decided_by: RIYA }),
    appeal('ACCEPTED', ago(50), { decided_at: ago(48), decided_by: SAM }),
  ] as never[]);
  await UserBlockModel.collection.insertMany([
    block(ago(1)),
    block(ago(2), ago(1)),
    block(ago(40), ago(5)),
    block(ago(70)),
  ] as never[]);
  await UserVerificationModel.collection.insertMany([
    verification('PENDING', ago(1)),
    verification('APPROVED', ago(6), { reviewed_at: ago(5), reviewed_by: SAM }),
    verification('REJECTED', ago(7), { reviewed_at: ago(5), reviewed_by: SAM }),
    verification('APPROVED', ago(60), { reviewed_at: ago(6), reviewed_by: RIYA }),
    verification('APPROVED', ago(45), { reviewed_at: ago(44), reviewed_by: RIYA }),
    // Sent again after a rejection: its first date is all that is kept.
    verification('PENDING', ago(200)),
  ] as never[]);
}

describe('trustSafetyAnalytics', () => {
  it('counts deletion requests, appeals, blocks and verifications in both periods', async () => {
    await seed();
    const page = await trustSafetyAnalytics(window);

    expect(kpi(page, 'tns_deletions_requested')).toMatchObject({ value: 5, previous: 1, higher_is_better: false });
    expect(kpi(page, 'tns_deletions_completed')).toMatchObject({ value: 2, previous: 1 });
    expect(kpi(page, 'tns_deletions_called_off')).toMatchObject({ value: 2, previous: 0, higher_is_better: true });
    expect(kpi(page, 'tns_deletions_waiting')).toMatchObject({ value: 4, previous: null });
    expect(kpi(page, 'tns_deductions')).toMatchObject({ value: 3, previous: 1 });
    expect(kpi(page, 'tns_appeals')).toMatchObject({ value: 3, previous: 2 });
    // One accepted and two denied now; one accepted, none denied before.
    expect(kpi(page, 'tns_appeal_accept_rate')).toMatchObject({ value: 33.3, previous: 100, format: 'PERCENT' });
    expect(kpi(page, 'tns_appeals_waiting')).toMatchObject({ value: 1, previous: null });
    expect(kpi(page, 'tns_blocks')).toMatchObject({ value: 2, previous: 1 });
    expect(kpi(page, 'tns_verifications')).toMatchObject({ value: 3, previous: 1 });
    expect(kpi(page, 'tns_verification_rate')).toMatchObject({ value: 66.7, previous: 100 });
    expect(kpi(page, 'tns_verifications_waiting')).toMatchObject({ value: 2, previous: null });
  });

  it('splits the requests, the queue, the deductions, the appeals and the verifications', async () => {
    await seed();
    const page = await trustSafetyAnalytics(window);

    expect(slices(page, 'tns_deletion_status')).toEqual({ PENDING: 2, COMPLETED: 1, CANCELLED: 1, REJECTED: 1 });
    expect(slices(page, 'tns_deletion_reason')).toEqual({ GIVEN: 2, NOT_GIVEN: 3 });
    expect(slices(page, 'tns_deletion_queue')).toEqual({ OVERDUE: 2, THIS_WEEK: 1, LATER: 1 });
    expect(slices(page, 'tns_deduction_subject')).toEqual({ USER: 2, VENUE: 1 });
    expect(slices(page, 'tns_appeal_status')).toEqual({ PENDING: 1, ACCEPTED: 1, DENIED: 1 });
    expect(slices(page, 'tns_verification_status')).toEqual({ PENDING: 2, APPROVED: 3, REJECTED: 1 });
    expect(page.breakdowns.filter((b) => b.scope === 'ALL_TIME').map((b) => b.key)).toEqual([
      'tns_deletion_queue',
      'tns_verification_status',
    ]);
  });

  it('draws each day of the period', async () => {
    await seed();
    const page = await trustSafetyAnalytics(window);

    expect(sum(series(page, 'tns_deletions', 'tns_deletions_requested'))).toBe(5);
    expect(sum(series(page, 'tns_deletions', 'tns_deletions_called_off'))).toBe(2);
    expect(sum(series(page, 'tns_health', 'tns_appeals_accepted'))).toBe(1);
    expect(sum(series(page, 'tns_safety', 'tns_blocks'))).toBe(2);
    expect(sum(series(page, 'tns_safety', 'tns_unblocks'))).toBe(2);
    const yesterday = window.buckets.indexOf(dayKeyIn(ago(1), window.zone));
    expect(series(page, 'tns_health', 'tns_deductions')[yesterday]).toBe(1);
  });

  it('ranks the staff who decided, by name, and never the sweep', async () => {
    await seed();
    const rows = (await trustSafetyAnalytics(window)).leaderboard?.rows ?? [];

    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      id: RIYA.toHexString(),
      name: 'Riya Sen',
      values: [5, 2, 2, 1],
      link: { surface: 'admin', path: `/users/${RIYA.toHexString()}` },
    });
    expect(rows[1]).toMatchObject({ name: 'Sam', values: [2, 0, 0, 2] });
    // An account that is gone is listed by its id.
    expect(rows[2]).toMatchObject({ name: REMOVED.toHexString(), values: [1, 0, 1, 0] });
  });

  it('carries no contact detail, reason or message', async () => {
    await AccountDeletionRequestModel.collection.insertMany([
      deletion('PENDING', ago(1), {
        reason: 'secret reason', snapshot_email: 'who@left.test', snapshot_phone: '+919876543210',
      }),
    ] as never[]);
    const text = JSON.stringify(await trustSafetyAnalytics(window));
    for (const hidden of ['secret reason', 'who@left.test', '9876543210']) expect(text).not.toContain(hidden);
  });

  it('breaks a tie between reviewers by id, so the order never flips', async () => {
    const [a, b] = [id(), id()].sort((x, y) => x.toHexString().localeCompare(y.toHexString()));
    await HealthAppealModel.collection.insertMany([
      appeal('DENIED', ago(5), { decided_at: ago(3), decided_by: b }),
      appeal('DENIED', ago(5), { decided_at: ago(3), decided_by: a }),
    ] as never[]);
    const rows = (await trustSafetyAnalytics(window)).leaderboard?.rows ?? [];
    expect(rows.map((row) => row.id)).toEqual([a.toHexString(), b.toHexString()]);
  });

  it('links every widget to the console it is worked on in', async () => {
    const page = await trustSafetyAnalytics(window);
    expect(page.link).toEqual({ surface: 'legal', path: '/' });
    expect(kpi(page, 'tns_blocks')?.link).toEqual({ surface: 'legal', path: '/ugc-monitoring?tab=blocked' });
    expect(kpi(page, 'tns_appeals')?.link).toEqual({ surface: 'legal', path: '/account-health-appeals' });
    expect(kpi(page, 'tns_deletions_waiting')?.link).toEqual({ surface: 'tech', path: '/account-deletions' });
    const widgets = [...page.kpis, ...page.trends, ...page.breakdowns, page.leaderboard];
    expect(widgets.every((widget) => widget?.link)).toBe(true);
  });

  it('reads an empty database as zeros', async () => {
    const page = await trustSafetyAnalytics(window);
    expect(page.kpis).toHaveLength(12);
    expect(page.kpis.every((k) => k.value === 0)).toBe(true);
    expect(page.breakdowns.every((b) => b.slices.length > 0 && b.slices.every((s) => s.value === 0))).toBe(true);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});

/**
 * Analytics > HR against a real database: head counts, joiners and leavers by
 * calendar day, leave requests, decisions and days taken, and bank changes.
 */
import { Types } from 'mongoose';
import { HrEmployeeModel } from '@modules/hr/employee/employee.model';
import { HrLeaveRequestModel } from '@modules/hr/leave/leave.model';
import { HrBankChangeRequestModel } from '@modules/hr/bankRequest/bankRequest.model';
import { hrAnalytics } from '../../entity/hr.analytics';
import { dayKeyIn, resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const window = resolveWindow(30, NOW);
/** The calendar day it was this many days ago, in the admin's zone. */
const dayAgo = (days: number) => dayKeyIn(new Date(NOW.getTime() - days * DAY), window.zone);
const id = () => new Types.ObjectId();

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((item) => item.key === key);
const breakdownOf = (page: EntityAnalyticsSections, key: string) => page.breakdowns.find((item) => item.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries((breakdownOf(page, key)?.slices ?? []).map((slice) => [slice.key, slice.value]));
const seriesTotal = (page: EntityAnalyticsSections, trendKey: string, seriesKey: string) =>
  page.trends
    .find((item) => item.key === trendKey)
    ?.series.find((item) => item.key === seriesKey)
    ?.values.reduce((sum, value) => sum + value, 0);

interface Person {
  status?: string;
  department?: string | null;
  type?: string;
  joined: string;
  left?: string;
}

const seedPeople = (rows: Person[]) =>
  HrEmployeeModel.collection.insertMany(
    rows.map((row) => ({
      user_id: id(),
      employee_code: String(id()),
      status: row.status ?? 'ACTIVE',
      personal: { first_name: 'A', last_name: 'B' },
      job: {
        ...(row.department === undefined ? {} : { department: row.department }),
        employment_type: row.type ?? 'FULL_TIME',
        date_of_joining: row.joined,
      },
      exit: row.left ? { exit_type: 'RESIGNATION', last_working_day: row.left } : null,
    }))
  );

interface Leave {
  status: string;
  created: Date;
  decided?: Date;
  type?: string;
  days: Array<[string, number]>;
}

const seedLeave = (rows: Leave[]) =>
  HrLeaveRequestModel.collection.insertMany(
    rows.map((row) => {
      const dates = row.days.map(([date]) => date).sort((a, b) => a.localeCompare(b));
      return {
        employee_id: id(),
        user_id: id(),
        status: row.status,
        leave_type_name: row.type ?? 'Casual',
        start_date: dates[0],
        end_date: dates.at(-1),
        day_breakdown: row.days.map(([date, days]) => ({ date, days })),
        decision: row.decided ? { at: row.decided } : null,
        created_at: row.created,
      };
    })
  );

const seedBank = (rows: Array<{ status: string; at: Date }>) =>
  HrBankChangeRequestModel.collection.insertMany(
    rows.map((row) => ({ employee_id: id(), user_id: id(), status: row.status, created_at: row.at }))
  );

async function seed() {
  await seedPeople([
    { department: 'Tech', joined: dayAgo(0) },
    // The day the period began part-way through belongs to the one before.
    { department: 'Tech', joined: dayAgo(30) },
    { department: 'Tech', joined: dayAgo(29), status: 'ON_NOTICE' },
    { department: 'Sales', joined: dayAgo(400), type: 'CONTRACT' },
    { joined: dayAgo(3000), type: 'CONSULTANT' },
    { department: '', joined: dayAgo(900), type: 'INTERN' },
    // Not here yet: on record, but not a joiner of this period.
    { department: 'Sales', joined: dayAgo(-20) },
    { department: 'Sales', joined: dayAgo(500), status: 'EXITED', left: dayAgo(3) },
    { department: 'Design', joined: dayAgo(10), status: 'EXITED', left: dayAgo(1) },
    { department: 'Design', joined: dayAgo(700), status: 'EXITED', left: dayAgo(45) },
    { department: 'Design', joined: dayAgo(700), status: 'EXITED', left: dayAgo(80) },
  ]);
  await seedLeave([
    {
      status: 'APPROVED',
      created: ago(12),
      decided: new Date(ago(12).getTime() + 2 * DAY),
      days: [[dayAgo(10), 1], [dayAgo(9), 1], [dayAgo(8), 0.5]],
    },
    // Straddles the two periods: one day each.
    {
      status: 'APPROVED',
      created: ago(33),
      decided: new Date(ago(33).getTime() + DAY),
      type: 'Sick',
      days: [[dayAgo(31), 1], [dayAgo(29), 1]],
    },
    // Approved, and still to be taken.
    { status: 'APPROVED', created: ago(2), decided: ago(1), type: '', days: [[dayAgo(0), 1], [dayAgo(-5), 1]] },
    { status: 'REJECTED', created: ago(5), decided: ago(4), days: [[dayAgo(2), 1]] },
    { status: 'PENDING', created: ago(1), days: [[dayAgo(-2), 1]] },
    // Approved first and cancelled later: neither decision nor days.
    { status: 'CANCELLED', created: ago(20), decided: ago(19), days: [[dayAgo(15), 3]] },
    { status: 'PENDING', created: ago(200), days: [[dayAgo(190), 1]] },
  ]);
  await seedBank([
    { status: 'PENDING', at: ago(1) },
    { status: 'APPROVED', at: ago(2) },
    { status: 'REJECTED', at: ago(40) },
    { status: 'PENDING', at: ago(300) },
  ]);
}

describe('hrAnalytics', () => {
  it('counts the team as it is now, and joiners and leavers by the day they joined or left', async () => {
    await seed();
    const page = await hrAnalytics(window);

    expect(kpi(page, 'hr_headcount')).toMatchObject({ value: 7, previous: null });
    expect(kpi(page, 'hr_on_notice')).toMatchObject({ value: 1, previous: null, higher_is_better: false });
    // Today, 29 days ago and 10 days ago (who has left since). 30 days ago is the period before.
    expect(kpi(page, 'hr_joiners')).toMatchObject({ value: 3, previous: 1 });
    expect(kpi(page, 'hr_leavers')).toMatchObject({ value: 2, previous: 1, higher_is_better: false });
  });

  it('counts leave by the day it is taken on, splitting a request across two periods', async () => {
    await seed();
    const page = await hrAnalytics(window);

    // 2.5 days, the second day of the sick leave, and today's: rejected, cancelled and future days are not taken.
    expect(kpi(page, 'hr_leave_days')).toMatchObject({ value: 4.5, previous: 1, format: 'DAYS' });
    expect(seriesTotal(page, 'hr_days_off', 'hr_leave_days')).toBe(4.5);
    expect(breakdownOf(page, 'hr_leave_by_type')).toMatchObject({
      format: 'DAYS',
      slices: [
        { key: 'Casual', label: 'Casual', value: 2.5 },
        { key: 'none', label: null, value: 1 },
        { key: 'Sick', label: 'Sick', value: 1 },
      ],
    });
  });

  it('counts requests, how they were decided and how long that took', async () => {
    await seed();
    const page = await hrAnalytics(window);

    expect(kpi(page, 'hr_leave_requests')).toMatchObject({ value: 5, previous: 1 });
    expect(kpi(page, 'hr_leave_approval_rate')).toMatchObject({ value: 66.7, previous: 100, format: 'PERCENT' });
    // 2 days, 1 day and 1 day.
    expect(kpi(page, 'hr_leave_decision_days')).toMatchObject({
      value: 1.3,
      previous: 1,
      format: 'DAYS',
      higher_is_better: false,
    });
    expect(kpi(page, 'hr_leave_pending')).toMatchObject({ value: 2, previous: null });
    expect(slices(page, 'hr_leave_by_status')).toEqual({ PENDING: 1, APPROVED: 2, REJECTED: 1, CANCELLED: 1 });
  });

  it('counts bank changes without saying anything about one', async () => {
    await seed();
    const page = await hrAnalytics(window);

    expect(kpi(page, 'hr_bank_requests')).toMatchObject({ value: 2, previous: 1 });
    expect(kpi(page, 'hr_bank_pending')).toMatchObject({ value: 2, previous: null });
    expect(slices(page, 'hr_bank_by_status')).toEqual({ PENDING: 1, APPROVED: 1, REJECTED: 0, CANCELLED: 0 });
  });

  it('splits the current team by department, employment type and time here', async () => {
    await seed();
    const page = await hrAnalytics(window);

    // Design has nobody left; a blank department and a missing one are the same "not set".
    expect(breakdownOf(page, 'hr_by_department')?.slices).toEqual([
      { key: 'Tech', label: 'Tech', value: 3 },
      { key: 'none', label: null, value: 2 },
      { key: 'Sales', label: 'Sales', value: 2 },
    ]);
    expect(breakdownOf(page, 'hr_by_department')?.scope).toBe('ALL_TIME');
    expect(slices(page, 'hr_by_employment_type')).toEqual({
      FULL_TIME: 4,
      PART_TIME: 0,
      CONTRACT: 1,
      INTERN: 1,
      CONSULTANT: 1,
    });
    // Three new joiners and one still to come, then 13 months, 29 months and 8 years.
    expect(breakdownOf(page, 'hr_by_tenure')?.slices).toEqual([
      { key: 'm0', label: null, value: 4 },
      { key: 'm6', label: null, value: 0 },
      { key: 'm12', label: null, value: 1 },
      { key: 'm24', label: null, value: 1 },
      { key: 'm60', label: null, value: 1 },
    ]);
  });

  it('draws the period’s totals over its buckets', async () => {
    await seed();
    const page = await hrAnalytics(window);

    expect(seriesTotal(page, 'hr_movement', 'hr_joiners')).toBe(3);
    expect(seriesTotal(page, 'hr_movement', 'hr_leavers')).toBe(2);
    expect(seriesTotal(page, 'hr_requests', 'hr_leave_requests')).toBe(5);
    expect(seriesTotal(page, 'hr_requests', 'hr_bank_requests')).toBe(2);
    expect(page.trends.map((item) => item.format)).toEqual(['COUNT', 'DAYS', 'COUNT']);
  });

  it('ranks departments by size, with joiners and leavers but never a person or their leave', async () => {
    await seed();
    const page = await hrAnalytics(window);

    expect(page.leaderboard?.columns.map((column) => column.key)).toEqual(['hr_headcount', 'hr_joiners', 'hr_leavers']);
    expect(page.leaderboard?.rows).toMatchObject([
      { id: 'Tech', name: 'Tech', caption: null, values: [3, 2, 0] },
      { id: 'Sales', name: 'Sales', caption: null, values: [2, 0, 1] },
      { id: 'Design', name: 'Design', caption: null, values: [0, 1, 1] },
    ]);
  });

  it('orders departments of the same size by name', async () => {
    await seedPeople([
      { department: 'Zoo', joined: dayAgo(1) },
      { department: 'Art', joined: dayAgo(1) },
    ]);
    const page = await hrAnalytics(window);
    expect(page.leaderboard?.rows.map((row) => row.name)).toEqual(['Art', 'Zoo']);
  });

  it('links every widget to the HR console', async () => {
    await seed();
    const page = await hrAnalytics(window);

    expect(page.link).toEqual({ surface: 'hr', path: '/' });
    expect(kpi(page, 'hr_headcount')?.link).toEqual({ surface: 'hr', path: '/employees' });
    expect(kpi(page, 'hr_leave_days')?.link).toEqual({ surface: 'hr', path: '/leave' });
    expect(kpi(page, 'hr_bank_pending')?.link).toEqual({ surface: 'hr', path: '/bank-requests' });
    expect([...page.kpis, ...page.trends, ...page.breakdowns].filter((widget) => !widget.link)).toEqual([]);
  });

  it('reads zero everywhere on an empty database', async () => {
    const page = await hrAnalytics(window);

    expect(page.kpis).toHaveLength(11);
    expect(page.kpis.filter((item) => item.value !== 0)).toEqual([]);
    expect(page.breakdowns.flatMap((item) => item.slices).filter((slice) => slice.value !== 0)).toEqual([]);
    expect(page.trends.flatMap((item) => item.series.flatMap((line) => line.values)).filter((value) => value !== 0)).toEqual([]);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});

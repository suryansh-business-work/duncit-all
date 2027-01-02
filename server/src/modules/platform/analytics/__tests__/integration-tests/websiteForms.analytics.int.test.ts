/**
 * Analytics > Website Forms against a real database: newsletter sign-ups,
 * contact messages and job applications in each period, what became of them,
 * and the roles people applied for.
 */
import { Types } from 'mongoose';
import { NewsletterSubscriberModel } from '@modules/crm/newsletter/newsletter.model';
import { ContactSubmissionModel } from '@modules/crm/contact/contact.model';
import { JobApplicationModel } from '@modules/content/jobApplication/jobApplication.model';
import { websiteFormsAnalytics } from '../../entity/websiteForms.analytics';
import { resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const window = resolveWindow(30, NOW);

let serial = 0;
const person = () => {
  serial += 1;
  return { name: `Visitor ${serial}`, email: `visitor${serial}@example.com` };
};

const signup = (source: string, created_at: Date, unsubscribed_at: Date | null = null) =>
  NewsletterSubscriberModel.collection.insertOne({ email: person().email, source, unsubscribed_at, created_at });
const message = (status: string, created_at: Date, ticket_id: Types.ObjectId | null = null) =>
  ContactSubmissionModel.collection.insertOne({ ...person(), message: 'Hello', status, ticket_id, created_at });
const application = (role_title: string, status: string, created_at: Date) =>
  JobApplicationModel.collection.insertOne({ ...person(), role_title, status, created_at });

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((one) => one.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries((page.breakdowns.find((one) => one.key === key)?.slices ?? []).map((one) => [one.key, one.value]));
const series = (page: EntityAnalyticsSections, trendKey: string, key: string) =>
  page.trends.find((one) => one.key === trendKey)?.series.find((one) => one.key === key)?.values ?? [];
const sum = (values: readonly number[]) => values.reduce((all, value) => all + value, 0);

async function seed() {
  await signup('WEBSITE_FOOTER', ago(1));
  await signup('WEBSITE_FOOTER', ago(2), ago(1));
  await signup('MWEB', ago(5));
  await signup('WEBSITE_PAGE', ago(40));
  // Joined before both periods; one left in this period and one in the one before.
  await signup('ADMIN', ago(90), ago(10));
  await signup('OTHER', ago(90), ago(45));
  await signup('OTHER', ago(200), ago(100));
  await message('NEW', ago(1));
  await message('IN_PROGRESS', ago(2), new Types.ObjectId());
  await message('RESOLVED', ago(3), new Types.ObjectId());
  await message('ARCHIVED', ago(3), new Types.ObjectId());
  await message('RESOLVED', ago(40), new Types.ObjectId());
  await message('NEW', ago(41));
  await message('NEW', ago(90));
  await application('Community Manager', 'NEW', ago(1));
  await application('Community Manager', 'SHORTLISTED', ago(2));
  await application('Community Manager', 'REJECTED', ago(2));
  await application('Designer', 'HIRED', ago(4));
  await application('Accountant', 'NEW', ago(4));
  await application('Designer', 'NEW', ago(50));
  await application('Designer', 'NEW', ago(90));
}

describe('websiteFormsAnalytics', () => {
  it('counts each form in the period and in the one before', async () => {
    await seed();
    const page = await websiteFormsAnalytics(window);

    expect(kpi(page, 'web_forms')).toMatchObject({ value: 12, previous: 4, format: 'COUNT' });
    expect(kpi(page, 'web_signups')).toMatchObject({ value: 3, previous: 1 });
    expect(kpi(page, 'web_messages')).toMatchObject({ value: 4, previous: 2 });
    expect(kpi(page, 'web_applications')).toMatchObject({ value: 5, previous: 1 });
    // By the day they left, whenever they joined.
    expect(kpi(page, 'web_unsubscribes')).toMatchObject({ value: 2, previous: 1, higher_is_better: false });
  });

  it('says what is waiting now, whenever it came', async () => {
    await seed();
    const page = await websiteFormsAnalytics(window);

    expect(kpi(page, 'web_subscribers')).toMatchObject({ value: 3, previous: null });
    expect(kpi(page, 'web_messages_open')).toMatchObject({ value: 4, previous: null, higher_is_better: false });
    expect(kpi(page, 'web_applications_new')).toMatchObject({ value: 4, previous: null, higher_is_better: false });
  });

  it('rates the messages that were dealt with, and the ones Support got as a ticket', async () => {
    await seed();
    const page = await websiteFormsAnalytics(window);

    expect(kpi(page, 'web_closed_rate')).toMatchObject({ value: 50, previous: 50, format: 'PERCENT' });
    expect(kpi(page, 'web_ticket_rate')).toMatchObject({ value: 75, previous: 50, format: 'PERCENT' });
    expect(slices(page, 'web_messages_by_ticket')).toEqual({ TICKET: 3, NO_TICKET: 1 });
  });

  it('draws the three forms by the day, and the newsletter against the people who left it', async () => {
    await seed();
    const page = await websiteFormsAnalytics(window);

    expect(series(page, 'web_received', 'web_signups').filter((value) => value > 0)).toEqual([1, 1, 1]);
    expect(sum(series(page, 'web_received', 'web_messages'))).toBe(4);
    expect(sum(series(page, 'web_received', 'web_applications'))).toBe(5);
    expect(series(page, 'web_list', 'web_signups')).toEqual(series(page, 'web_received', 'web_signups'));
    expect(series(page, 'web_list', 'web_unsubscribes').filter((value) => value > 0)).toEqual([1, 1]);
  });

  it('splits what came in the period by form, source and status', async () => {
    await seed();
    const page = await websiteFormsAnalytics(window);

    expect(slices(page, 'web_by_form')).toEqual({ SIGNUP: 3, MESSAGE: 4, APPLICATION: 5 });
    expect(slices(page, 'web_signups_by_source')).toEqual({ WEBSITE_FOOTER: 2, WEBSITE_PAGE: 0, MWEB: 1, ECOMM_STORE: 0, ADMIN: 0, OTHER: 0 });
    expect(slices(page, 'web_messages_by_status')).toEqual({ NEW: 1, IN_PROGRESS: 1, RESOLVED: 1, ARCHIVED: 1 });
    expect(slices(page, 'web_applications_by_status')).toEqual({ NEW: 2, SHORTLISTED: 1, REJECTED: 1, HIRED: 1 });
  });

  it('ranks the roles people applied for, with where those applications stand', async () => {
    await seed();
    const { leaderboard } = await websiteFormsAnalytics(window);

    expect(leaderboard?.key).toBe('web_top_roles');
    expect(leaderboard?.rows.map((row) => [row.name, row.values])).toEqual([
      ['Community Manager', [3, 1, 0, 1]],
      ['Accountant', [1, 0, 0, 0]],
      ['Designer', [1, 0, 1, 0]],
    ]);
  });

  it('names no more than ten roles', async () => {
    await Promise.all([...'ABCDEFGHIJKL'].map((letter) => application(`Role ${letter}`, 'NEW', ago(1))));
    const { leaderboard } = await websiteFormsAnalytics(window);
    expect(leaderboard?.rows).toHaveLength(10);
    expect(leaderboard?.rows[0].name).toBe('Role A');
  });

  it('links every widget to the Website console', async () => {
    const page = await websiteFormsAnalytics(window);
    expect(page.link).toEqual({ surface: 'website-app', path: '/' });
    expect([...page.kpis, ...page.trends, ...page.breakdowns].every((one) => one.link)).toBe(true);
    expect(kpi(page, 'web_signups')?.link).toEqual({ surface: 'website-app', path: '/newsletter' });
    expect(kpi(page, 'web_messages')?.link).toEqual({ surface: 'website-app', path: '/contact-submissions' });
    expect(kpi(page, 'web_applications')?.link).toEqual({ surface: 'website-app', path: '/job-applications' });
    expect(page.leaderboard?.link).toEqual({ surface: 'website-app', path: '/job-applications' });
  });

  it('is all zeroes, not an error, with nothing received', async () => {
    const page = await websiteFormsAnalytics(window);
    expect(page.kpis.every((one) => one.value === 0 && !one.previous)).toBe(true);
    expect(page.trends.flatMap((one) => one.series.flatMap((line) => line.values)).every((value) => value === 0)).toBe(true);
    expect(page.breakdowns.flatMap((one) => one.slices).every((one) => one.value === 0)).toBe(true);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});

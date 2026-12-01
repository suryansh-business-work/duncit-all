/**
 * Analytics › Legal against a real database: every kind of content a member can
 * report, and policy acceptances told apart by where they were given — a brand
 * partner's signature is not a signup.
 */
import { Types } from 'mongoose';
import { ContentReportModel, REPORT_TARGET_TYPES } from '@modules/content/report/contentReport.model';
import { PolicyAcceptanceModel } from '@modules/content/policyAcceptance/policyAcceptance.model';
import { legalAnalytics } from '../../entity/legal.analytics';
import { resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const window = resolveWindow(30, NOW);
const ago = (days: number) => new Date(NOW.getTime() - days * DAY);

const report = (target_type: string, daysAgo: number) => ({
  report_no: `RPT-${new Types.ObjectId().toHexString()}`,
  target_type,
  target_id: new Types.ObjectId(),
  reporter_id: new Types.ObjectId(),
  reason: 'SPAM',
  status: 'RECEIVED',
  is_open: true,
  created_at: ago(daysAgo),
});

const acceptance = (method: string, daysAgo: number) => ({
  user_id: new Types.ObjectId(),
  policy_id: new Types.ObjectId(),
  content_hash: 'h',
  method,
  accepted_at: ago(daysAgo),
});

const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries(page.breakdowns.find((b) => b.key === key)?.slices.map((s) => [s.key, s.value]) ?? []);
const seriesTotals = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries(
    page.trends.find((t) => t.key === key)?.series.map((s) => [s.key, s.values.reduce((sum, value) => sum + value, 0)]) ?? []
  );

describe('legalAnalytics', () => {
  it('counts reports on every kind of content, chat messages and learning videos included', async () => {
    await ContentReportModel.collection.insertMany([
      report('MESSAGE', 1),
      report('MESSAGE', 2),
      report('TUTORIAL', 3),
      report('POST', 4),
      report('MESSAGE', 40),
    ]);
    const page = await legalAnalytics(window);

    expect(Object.keys(slices(page, 'leg_report_target'))).toEqual(REPORT_TARGET_TYPES);
    expect(slices(page, 'leg_report_target')).toMatchObject({ MESSAGE: 2, TUTORIAL: 1, POST: 1, STORY: 0 });
    expect(page.kpis.find((k) => k.key === 'leg_reports_filed')).toMatchObject({ value: 4, previous: 1 });
  });

  it('keeps a brand partner’s signature out of the signups', async () => {
    await PolicyAcceptanceModel.collection.insertMany([
      acceptance('SIGNUP_FORM', 1),
      acceptance('GOOGLE_SIGNUP', 2),
      acceptance('APPLE_SIGNUP', 2),
      acceptance('ACCOUNT', 3),
      acceptance('BRAND_CONSENT', 4),
      acceptance('BRAND_CONSENT', 5),
      acceptance('BRAND_CONSENT', 45),
    ]);
    const page = await legalAnalytics(window);

    expect(seriesTotals(page, 'leg_acceptances')).toEqual({
      leg_accepted_at_signup: 3,
      leg_accepted_in_account: 1,
      leg_accepted_by_brands: 2,
    });
  });

  it('reads zero with nothing reported or accepted', async () => {
    const page = await legalAnalytics(window);

    expect(seriesTotals(page, 'leg_acceptances')).toEqual({
      leg_accepted_at_signup: 0,
      leg_accepted_in_account: 0,
      leg_accepted_by_brands: 0,
    });
    expect(Object.values(slices(page, 'leg_report_target')).every((value) => value === 0)).toBe(true);
  });
});

import { Types } from 'mongoose';
import { CRM_LEAD_ENTITY_TYPES, type CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { LEAD_MODELS } from '@modules/crm/crm/leadModels';
import { leadStageService } from '@modules/crm/leadStage/leadStage.service';
import { UserModel } from '@modules/access/user/user.model';
import { WaUserLeadModel } from '@modules/crm/whatsapp/whatsapp.model';
import { countsWhatsapp, leadDashboardService } from '../../leadDashboard.service';

/**
 * The Leads Dashboard on a real database: every lead type added into one
 * total with the WhatsApp leads, each filter narrowing every figure, open /
 * won / lost read from each type's own stages, and bad input refused.
 */

const NOW = new Date('2026-12-05T06:00:00Z');
const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY);
const OWNER = new Types.ObjectId();

const insert = (type: CrmLeadEntityType, rows: Array<Record<string, unknown>>) =>
  LEAD_MODELS[type].collection.insertMany(rows.map((row) => ({ lead_status: 'New', priority: 'Medium', created_at: daysAgo(1), ...row })));

beforeEach(async () => {
  for (const type of CRM_LEAD_ENTITY_TYPES) leadStageService.forget(type);
  await UserModel.collection.insertOne({ _id: OWNER, email: 'asha@example.test', profile: { first_name: 'Asha', last_name: 'Rao' } });
  await insert('VENUE_LEAD', [
    {
      venue_name: 'Cafe One',
      city: 'Lucknow',
      lead_source: 'Instagram',
      priority: 'High',
      assigned_user_id: String(OWNER),
      assigned_to: 'Asha',
      next_follow_up_date: daysAgo(2),
      contacts: [{ name: 'A', mobile_number: '9876543210', email: '' }],
      instagram_link: 'https://instagram.com/cafeone',
      quality: { score: 85, qualification: 'QUALIFIED' },
    },
    { venue_name: 'Cafe Two', city: 'lucknow', lead_status: 'Won', created_at: daysAgo(3), contacts: [{ email: 'two@example.test' }], website: 'https://two.example' },
    { venue_name: 'Cafe Three', city: 'Delhi', lead_status: 'Lost', created_at: daysAgo(40), quality: { score: 10 } },
  ]);
  await insert('HOST_LEAD', [
    { host_name: 'Host One', city: 'Lucknow', lead_status: 'Qualified', assigned_to: 'Old Free Text', next_follow_up_date: new Date(NOW.getTime() + 3600_000) },
    { host_name: 'Host Two', city: '', lead_status: 'Retired status', priority: '', next_follow_up_date: daysAgo(-5), created_at: daysAgo(100) },
  ]);
  await insert('CREATOR_LEAD', [{ creator_name: 'Creator', city: 'Pune', lead_source: 'Referral', priority: 'Low' }]);
  await WaUserLeadModel.collection.insertMany([
    { connection_key: 'default', phone: '1', city: 'Lucknow', stage: 'CONVERTED', has_replied: true, created_at: daysAgo(1) },
    { connection_key: 'default', phone: '2', city: 'Delhi', stage: 'NOT_INTERESTED', created_at: daysAgo(1) },
    { connection_key: 'other', phone: '3', city: 'Lucknow', stage: 'NEW', created_at: daysAgo(1) },
  ]);
});

describe('every lead type at once', () => {
  it('adds every type and the WhatsApp leads into one total', async () => {
    const report = await leadDashboardService.dashboard({}, NOW);
    expect(report.entity_type).toBeNull();
    expect(report.totals).toEqual({
      total: 6,
      open: 4,
      won: 1,
      lost: 1,
      conversion_rate: 0.167,
      win_rate: 0.5,
      unassigned: 2,
      high_priority: 1,
      overdue_follow_ups: 1,
      scored: 2,
      qualified: 1,
      avg_quality_score: 47.5,
    });
    expect(report.whatsapp).toEqual({
      total: 2,
      replied: 1,
      converted: 1,
      not_interested: 1,
      by_stage: [
        { key: 'NEW', count: 0 },
        { key: 'CONTACTED', count: 0 },
        { key: 'REPLIED', count: 0 },
        { key: 'INTERESTED', count: 0 },
        { key: 'CONVERTED', count: 1 },
        { key: 'NOT_INTERESTED', count: 1 },
      ],
    });
    expect(report.grand_total).toBe(8);
    expect(report.by_type.map((row) => [row.entity_type, row.total])).toEqual([
      ['VENUE_LEAD', 3],
      ['HOST_LEAD', 2],
      ['ECOMM_LEAD', 0],
      ['CREATOR_LEAD', 1],
      ['COMMUNITY_LEAD', 0],
    ]);
    expect(report.generated_at).toBe(NOW.toISOString());
  });

  it('breaks the leads down by stage, priority, source, city, quality, follow-up, age, contact and owner', async () => {
    const report = await leadDashboardService.dashboard({}, NOW);
    const count = (slices: Array<{ name?: string; key?: string; count: number }>, key: string) =>
      slices.find((slice) => (slice.name ?? slice.key) === key)?.count;
    expect(count(report.stages, 'New')).toBe(2);
    expect(count(report.stages, 'Qualified')).toBe(1);
    expect(report.stages.find((slice) => slice.name === 'Won')).toMatchObject({ outcome: 'WON', count: 1 });
    expect(report.stages.at(-1)).toEqual({ name: 'Retired status', tone: 'NEUTRAL', outcome: 'OPEN', count: 1 });
    expect(report.priorities).toEqual([
      { key: 'High', count: 1 },
      { key: 'Medium', count: 3 },
      { key: 'Low', count: 1 },
      { key: '__none', count: 1 },
    ]);
    expect(report.sources).toEqual([
      { key: 'Instagram', count: 1 },
      { key: 'Referral', count: 1 },
      { key: '__none', count: 4 },
    ]);
    expect(report.cities).toEqual([
      { key: 'Lucknow', count: 3 },
      { key: 'Delhi', count: 1 },
      { key: 'Pune', count: 1 },
      { key: '__none', count: 1 },
    ]);
    expect(report.quality_bands.map((slice) => slice.count)).toEqual([1, 0, 0, 0, 1, 4]);
    expect(report.follow_ups).toEqual([
      { key: 'OVERDUE', count: 1 },
      { key: 'TODAY', count: 1 },
      { key: 'UPCOMING', count: 1 },
      { key: 'NONE', count: 1 },
    ]);
    expect(report.ages).toEqual([
      { key: 'D0_7', count: 3 },
      { key: 'D8_30', count: 0 },
      { key: 'D31_90', count: 0 },
      { key: 'D90_PLUS', count: 1 },
    ]);
    expect(report.contact).toEqual({ with_phone: 1, with_email: 1, with_instagram: 1, with_website: 1 });
    expect(report.owners).toEqual([
      { id: String(OWNER), name: 'Asha Rao', total: 1, open: 1, won: 0, overdue: 1 },
      { id: 'Old Free Text', name: 'Old Free Text', total: 1, open: 1, won: 0, overdue: 0 },
    ]);
  });

  it('draws the trend from the oldest lead, a point per week past two months', async () => {
    const report = await leadDashboardService.dashboard({}, NOW);
    expect(report.trend_bucket).toBe('WEEK');
    expect(report.trend.reduce((sum, point) => sum + point.total, 0)).toBe(6);
    expect(report.trend.at(-1)).toMatchObject({ period: '2026-11-30', total: 4, won: 1 });
  });
});

describe('filters', () => {
  it('reads one lead type, without the WhatsApp leads', async () => {
    const report = await leadDashboardService.dashboard({ entity_type: 'VENUE_LEAD' }, NOW);
    expect(report.entity_type).toBe('VENUE_LEAD');
    expect(report.totals.total).toBe(3);
    expect(report.whatsapp).toBeNull();
    expect(report.grand_total).toBe(3);
    expect(report.by_type.map((row) => row.entity_type)).toEqual(['VENUE_LEAD']);
  });

  it('narrows every figure to a day window and draws a point per day', async () => {
    const report = await leadDashboardService.dashboard({ from: '2026-12-01', to: '2026-12-05' }, NOW);
    expect(report.totals.total).toBe(4);
    expect(report.whatsapp?.total).toBe(2);
    expect(report.trend_bucket).toBe('DAY');
    expect(report.trend.map((point) => point.period)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
  });

  it('narrows to a city in any case, WhatsApp leads too', async () => {
    const report = await leadDashboardService.dashboard({ city: 'LUCKNOW' }, NOW);
    expect(report.totals.total).toBe(3);
    expect(report.whatsapp?.total).toBe(1);
    expect(report.grand_total).toBe(4);
  });

  it('narrows to a priority and leaves out the WhatsApp leads, which have none', async () => {
    const report = await leadDashboardService.dashboard({ priority: ' High ' }, NOW);
    expect(report.totals.total).toBe(1);
    expect(report.whatsapp).toBeNull();
  });

  it('narrows to an assignee and a source', async () => {
    expect((await leadDashboardService.dashboard({ assigned_user_id: String(OWNER) }, NOW)).totals.total).toBe(1);
    expect((await leadDashboardService.dashboard({ lead_source: 'Referral' }, NOW)).totals.total).toBe(1);
  });

  it('answers an empty dashboard when nothing matches', async () => {
    const report = await leadDashboardService.dashboard({ city: 'Nowhere' }, NOW);
    expect(report.totals).toMatchObject({ total: 0, conversion_rate: null, win_rate: null, avg_quality_score: null });
    expect(report.trend_bucket).toBe('DAY');
    expect(report.trend).toEqual([{ period: '2026-12-05', total: 0, won: 0, by_type: expect.any(Array) }]);
    expect(report.owners).toEqual([]);
  });

  it('reads as of the current time when none is given', async () => {
    const before = Date.now();
    const report = await leadDashboardService.dashboard({ city: 'Nowhere' });
    expect(Date.parse(report.generated_at)).toBeGreaterThanOrEqual(before);
    expect(report.grand_total).toBe(0);
  });

  it('refuses a priority that is not one', async () => {
    await expect(leadDashboardService.dashboard({ priority: 'Urgent' }, NOW)).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT', reason: 'BAD_PRIORITY', field: 'priority' },
    });
  });

  it('refuses a window that ends before it starts', async () => {
    await expect(leadDashboardService.dashboard({ from: '2026-12-05', to: '2026-12-01' }, NOW)).rejects.toMatchObject({
      extensions: { reason: 'BAD_DATE' },
    });
  });
});

describe('countsWhatsapp', () => {
  it('counts WhatsApp leads only with filters they carry', () => {
    expect(countsWhatsapp({ city: 'Lucknow', from: '2026-12-01' })).toBe(true);
    expect(countsWhatsapp({ lead_source: '  ' })).toBe(true);
    expect(countsWhatsapp({ entity_type: 'HOST_LEAD' })).toBe(false);
    expect(countsWhatsapp({ assigned_user_id: 'u' })).toBe(false);
    expect(countsWhatsapp({ lead_source: 'Instagram' })).toBe(false);
    expect(countsWhatsapp({ priority: 'Low' })).toBe(false);
  });
});

/**
 * Analytics > Campaigns against a real database: messages and posts counted
 * apart, the comparison period, the same figures the Campaigns dashboard
 * shows, what is left out of each chart, and the campaigns that did best.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn().mockResolvedValue('') }));

import { MarketingCampaignModel } from '@modules/crm/marketing/marketing.model';
import { WaCampaignModel } from '@modules/crm/marketing/waCampaign.model';
import { AppCampaignModel } from '@modules/crm/marketing/campaigns/app/appCampaign.model';
import { MarketingSocialCampaignModel } from '@modules/crm/marketing/campaigns/social/socialCampaign.model';
import { CampaignEventModel } from '@modules/crm/marketing/campaigns/campaignEvent.model';
import { campaignDashboard } from '@modules/crm/marketing/campaigns/campaignDashboard';
import { CAMPAIGN_ENGINE, type CampaignChannel } from '@modules/crm/marketing/campaigns/campaign.types';
import { campaignsAnalytics } from '../../entity/campaigns.analytics';
import { resolvePeriod, resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const window = resolveWindow(30, NOW);

type Over = Record<string, unknown>;
const common = (campaign_id: string, over: Over) => ({
  campaign_id,
  name: campaign_id,
  status: 'SENT',
  engine: CAMPAIGN_ENGINE,
  started_at: ago(3),
  ...over,
});
const email = (id: string, over: Over = {}) =>
  MarketingCampaignModel.create({ ...common(id, over), audience: 'ALL_USERS', subject: 'Hello', mjml: 'x' });
const whatsapp = (id: string, over: Over = {}) =>
  WaCampaignModel.create({ ...common(id, over), audience: 'ALL_USERS', wa_campaign_name: 'x' });
const inApp = (id: string, channel: 'NOTIFICATION' | 'POPUP' | 'STATUS', over: Over = {}) =>
  AppCampaignModel.create({ ...common(id, over), channel, audience: 'ALL_USERS' });
const post = (id: string, channel: 'INSTAGRAM' | 'LINKEDIN', over: Over = {}) =>
  MarketingSocialCampaignModel.create({ ...common(id, over), channel });
const did = (campaign_id: string, kind: string, at: Date, over: Over = {}) =>
  CampaignEventModel.create({ channel: 'EMAIL', campaign_id, kind, source: 'PIXEL', at, ...over });

const skips = (...rows: Array<{ reason: string; count: number }>) => ({ total: 50, reachable: 40, skips: rows, at: ago(3) });

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((one) => one.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries((page.breakdowns.find((one) => one.key === key)?.slices ?? []).map((one) => [one.key, one.value]));
const series = (page: EntityAnalyticsSections, trendKey: string, key: string) =>
  page.trends.find((one) => one.key === trendKey)?.series.find((one) => one.key === key)?.values ?? [];
const sum = (values: readonly number[]) => values.reduce((all, value) => all + value, 0);

async function seed() {
  await email('diwali-mail', {
    sent_count: 100,
    unique_open_count: 40,
    unique_click_count: 10,
    unsubscribe_count: 3,
    failed_count: 5,
    conversions: 2,
    revenue: 999.6,
    check: skips({ reason: 'OPTED_OUT', count: 6 }, { reason: 'NO_EMAIL', count: 2 }),
  });
  // Sent before the engine existed: the mail server's own answer and the totals are all it has.
  await email('old-mail', {
    engine: null,
    started_at: null,
    sent_at: ago(10),
    delivery: { accepted: 20, rejected: 1, rejected_addresses: [] },
    open_count: 4,
    click_count: 1,
  });
  await whatsapp('diwali-wa', {
    sent_count: 50,
    delivered_count: 40,
    read_count: 20,
    unique_click_count: 5,
    unsubscribe_count: 1,
    failed_count: 2,
    check: skips({ reason: 'OPTED_OUT', count: 1 }),
  });
  await inApp('push', 'NOTIFICATION', { status: 'SENDING', sent_count: 30, delivered_count: 10, opened_count: 5, unique_click_count: 5 });
  await inApp('story', 'STATUS', { status: 'LIVE', sent_count: 0 });
  await post('insta', 'INSTAGRAM', {
    status: 'PARTIAL',
    sent_count: 2,
    failed_count: 1,
    figures: { reach: 400, views: 700 },
    unique_click_count: 7,
    conversions: 1,
    revenue: 100,
  });
  await post('linked', 'LINKEDIN', { sent_count: 1, figures: {}, unique_click_count: 1 });
  // The previous period.
  await email('september', { started_at: ago(40), sent_count: 10, unique_open_count: 5, failed_count: 1, conversions: 1, revenue: 50 });
  // Never counted: before both periods, never sent, or called off.
  await email('ancient', { started_at: ago(90), sent_count: 999 });
  await email('draft', { status: 'DRAFT', started_at: null, sent_count: 999 });
  await whatsapp('planned', { status: 'SCHEDULED', started_at: null, scheduled_at: ago(-2), check: skips({ reason: 'NO_NAME', count: 9 }) });
  await email('called-off', { status: 'CANCELLED', sent_count: 999, check: skips({ reason: 'REMOVED', count: 9 }) });
  await did('diwali-mail', 'OPENED', ago(2));
  await did('diwali-mail', 'CLICKED', ago(2));
  await did('diwali-mail', 'OPENED', ago(1));
  await did('push', 'VIEWED', ago(1), { channel: 'NOTIFICATION', source: 'APP' });
  // A mail server, something done before the period, and somebody opening an old campaign.
  await did('diwali-mail', 'OPENED', ago(2), { machine: true });
  await did('september', 'OPENED', ago(39));
  await did('september', 'OPENED', ago(2));
}

describe('campaignsAnalytics', () => {
  it('counts messages and posts apart, with the previous period beside them', async () => {
    await seed();
    const page = await campaignsAnalytics(window);

    expect(kpi(page, 'cmp_campaigns')).toMatchObject({ value: 7, previous: 1, format: 'COUNT' });
    expect(kpi(page, 'cmp_sent')).toMatchObject({ value: 200, previous: 10 });
    expect(kpi(page, 'cmp_delivered')).toMatchObject({ value: 170, previous: 10 });
    expect(kpi(page, 'cmp_delivery_rate')).toMatchObject({ value: 85, previous: 100, format: 'PERCENT' });
    // 40 + 4 + 20 + 5 of the 170 delivered; the people a post reached opened nothing.
    expect(kpi(page, 'cmp_open_rate')).toMatchObject({ value: 40.6, previous: 50 });
    expect(kpi(page, 'cmp_click_rate')).toMatchObject({ value: 12.4, previous: 0 });
    expect(kpi(page, 'cmp_failed')).toMatchObject({ value: 8, previous: 1, higher_is_better: false });
    expect(kpi(page, 'cmp_unsubscribed')).toMatchObject({ value: 4, previous: 0, higher_is_better: false });
    expect(kpi(page, 'cmp_posts')).toMatchObject({ value: 3, previous: 0 });
    expect(kpi(page, 'cmp_post_reach')).toMatchObject({ value: 400, previous: 0 });
    expect(kpi(page, 'cmp_conversions')).toMatchObject({ value: 3, previous: 1 });
    expect(kpi(page, 'cmp_revenue')).toMatchObject({ value: 1100, previous: 50, format: 'CURRENCY' });
  });

  it('agrees with the Campaigns dashboard, channel by channel', async () => {
    await seed();
    const page = await campaignsAnalytics(window);
    const range = { from: window.from.toISOString(), to: window.to.toISOString() };
    const board = async (...channels: CampaignChannel[]) => (await campaignDashboard({ ...range, channels })).totals;

    const messages = await board('EMAIL', 'WHATSAPP', 'NOTIFICATION', 'POPUP', 'STATUS');
    expect(kpi(page, 'cmp_sent')?.value).toBe(messages.sent);
    expect(kpi(page, 'cmp_failed')?.value).toBe(messages.failed);
    expect(kpi(page, 'cmp_unsubscribed')?.value).toBe(messages.unsubscribed);
    expect(kpi(page, 'cmp_delivery_rate')?.value).toBeCloseTo(messages.delivery_rate * 100, 1);
    expect(kpi(page, 'cmp_open_rate')?.value).toBeCloseTo(messages.open_rate * 100, 1);
    const posts = await board('INSTAGRAM', 'LINKEDIN');
    expect(kpi(page, 'cmp_posts')?.value).toBe(posts.sent);
    expect(kpi(page, 'cmp_post_reach')?.value).toBe(posts.opened);
  });

  it('draws what went out on the day each campaign started, and what people did on the day they did it', async () => {
    await seed();
    const page = await campaignsAnalytics(window);

    expect(sum(series(page, 'cmp_messages', 'cmp_sent'))).toBe(200);
    expect(sum(series(page, 'cmp_messages', 'cmp_delivered'))).toBe(170);
    expect(sum(series(page, 'cmp_messages', 'cmp_failed'))).toBe(8);
    expect(series(page, 'cmp_launches', 'cmp_campaigns').filter((value) => value > 0)).toEqual([1, 6]);
    expect(sum(series(page, 'cmp_launches', 'cmp_posts'))).toBe(3);
    expect(series(page, 'cmp_engagement', 'cmp_opened').filter((value) => value > 0)).toEqual([1, 2]);
    expect(series(page, 'cmp_engagement', 'cmp_clicked').filter((value) => value > 0)).toEqual([1]);
  });

  it('splits the period by channel, and the campaigns there are by where each stands now', async () => {
    await seed();
    const page = await campaignsAnalytics(window);

    expect(slices(page, 'cmp_by_channel')).toMatchObject({ EMAIL: 2, WHATSAPP: 1, NOTIFICATION: 1, POPUP: 0, STATUS: 1, INSTAGRAM: 1, LINKEDIN: 1, X: 0 });
    expect(slices(page, 'cmp_sent_by_channel')).toEqual({ EMAIL: 120, WHATSAPP: 50, NOTIFICATION: 30, POPUP: 0, STATUS: 0 });
    expect(page.breakdowns.find((one) => one.key === 'cmp_by_status')).toMatchObject({ scope: 'ALL_TIME', ordered: true });
    expect(slices(page, 'cmp_by_status')).toEqual({ DRAFT: 1, SCHEDULED: 1, SENDING: 1, PAUSED: 0, SENT: 6, PARTIAL: 1, FAILED: 0, CANCELLED: 1, LIVE: 1, ENDED: 0 });
  });

  it('leaves a channel out where nothing was delivered, and a network that reported nothing', async () => {
    await seed();
    const page = await campaignsAnalytics(window);

    expect(page.breakdowns.find((one) => one.key === 'cmp_open_rate_by_channel')?.slices.map((one) => [one.key, one.value])).toEqual([
      ['NOTIFICATION', 50],
      ['WHATSAPP', 50],
      ['EMAIL', 36.7],
    ]);
    expect(slices(page, 'cmp_reach_by_network')).toEqual({ INSTAGRAM: 400 });
    // A campaign that was called off or has not gone out leaves nobody out yet.
    expect(slices(page, 'cmp_left_out')).toEqual({ OPTED_OUT: 7, NO_EMAIL: 2 });
  });

  it('ranks campaigns by what they led to, and leaves a post’s unknown figures empty', async () => {
    await seed();
    const { leaderboard } = await campaignsAnalytics(window);

    expect(leaderboard?.key).toBe('cmp_top_campaigns');
    expect(leaderboard?.rows.map((row) => [row.id, row.values])).toEqual([
      ['diwali-mail', [100, 40, 10, 2, 1000]],
      ['insta', [null, 400, 7, 1, 100]],
      ['diwali-wa', [40, 20, 5, 0, 0]],
      ['push', [10, 5, 5, 0, 0]],
      ['old-mail', [20, 4, 1, 0, 0]],
      ['linked', [null, null, 1, 0, 0]],
    ]);
    expect(leaderboard?.rows[0]).toMatchObject({ name: 'diwali-mail', caption: 'Email', link: { surface: 'marketing', path: '/campaigns/email/diwali-mail' } });
    expect(leaderboard?.rows[1].link).toEqual({ surface: 'marketing', path: '/campaigns/social/instagram/insta' });
  });

  it('names two campaigns that did the same in the order of their names', async () => {
    await email('b-mail', { sent_count: 5, unique_open_count: 2 });
    await email('a-mail', { sent_count: 5, unique_open_count: 2 });
    const { leaderboard } = await campaignsAnalytics(window);
    expect(leaderboard?.rows.map((row) => row.name)).toEqual(['a-mail', 'b-mail']);
  });

  it('compares with the same dates a year earlier when asked to', async () => {
    await email('this-year', { sent_count: 8 });
    await email('last-year', { started_at: ago(368), sent_count: 3 });
    await email('between', { started_at: ago(40), sent_count: 100 });
    const page = await campaignsAnalytics(resolvePeriod({ days: 30, compare: 'YEAR' }, NOW));
    expect(kpi(page, 'cmp_sent')).toMatchObject({ value: 8, previous: 3 });
  });

  it('links every widget to the Marketing console', async () => {
    const page = await campaignsAnalytics(window);
    const link = { surface: 'marketing', path: '/campaigns' };
    expect(page.link).toEqual(link);
    expect([...page.kpis, ...page.trends, ...page.breakdowns].every((one) => one.link)).toBe(true);
    expect(page.leaderboard?.link).toEqual(link);
  });

  it('is all zeroes, not an error, with no campaigns', async () => {
    const page = await campaignsAnalytics(window);
    expect(page.kpis.map((one) => [one.value, one.previous])).toEqual(page.kpis.map(() => [0, 0]));
    expect(page.trends.flatMap((one) => one.series.flatMap((line) => line.values)).every((value) => value === 0)).toBe(true);
    expect(page.breakdowns.flatMap((one) => one.slices).every((one) => one.value === 0)).toBe(true);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});

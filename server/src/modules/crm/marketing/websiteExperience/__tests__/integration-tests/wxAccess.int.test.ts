import type { GraphQLContext } from '@context';
import { websiteCampaignResolvers } from '../../campaigns/wxCampaign.resolver';
import { websiteOccasionResolvers } from '../../occasions/wxOccasion.resolver';
import { WX_PERMISSIONS } from '../../shared/wx.access';
import { websiteExperienceResolvers } from '../../shared/wx.resolver';
import type { CampaignInput } from '../../campaigns/wxCampaign.content';
import { DAY, as, bar, campaignInput, draftCampaign, draftOccasion, forgetAll, gone, indexesReady, later, liveCampaign, liveOccasion, nobody, occasionInput, refusal, viaMcp } from '../fixtures';

/** Every operation asks who is calling before it does anything. */

beforeAll(indexesReady, 60_000);
beforeEach(forgetAll);

type Resolver = (parent: unknown, args: Record<string, unknown>, ctx: GraphQLContext) => unknown;
const operations = Object.assign(
  {},
  websiteExperienceResolvers.Query,
  websiteExperienceResolvers.Mutation,
  websiteCampaignResolvers.Query,
  websiteCampaignResolvers.Mutation,
  websiteOccasionResolvers.Query,
  websiteOccasionResolvers.Mutation
) as unknown as Record<string, Resolver>;

/** The two calls a website makes for a visitor; their own tests say what guards them. */
const PUBLIC = new Set(['recordWebsiteExperienceEvents', 'submitWebsiteCampaignLead']);
const PRIVATE = Object.keys(operations).filter((name) => !PUBLIC.has(name));

const id = gone();
const days = { from: '2026-12-01', to: '2026-12-31' };
const ARGS: Record<string, Record<string, unknown>> = {
  websiteExperienceComponents: { kind: 'CAMPAIGN' },
  websiteExperienceActive: { site: 'MAIN' },
  websiteExperiencePreview: { input: { site: 'MAIN', campaign_ids: [id], occasion_ids: [id] } },
  websiteExperienceDraft: { input: { site: 'MAIN', campaign: {}, occasion: {} } },
  setWebsiteExperienceSwitch: { kind: 'CAMPAIGN', enabled: true, reason: 'A test' },
  updateWebsiteExperienceSafeguards: { input: { cooldown_seconds: 30, max_intrusive: 2 } },
  websiteCampaignCalendar: days,
  websiteOccasionCalendar: days,
  createWebsiteCampaign: { input: campaignInput() },
  createWebsiteOccasion: { input: occasionInput() },
};
const argsOf = (name: string) => ARGS[name] ?? { id, expected_version: 1, input: {} };
const call = (name: string, ctx: GraphQLContext) => refusal(() => operations[name]({}, argsOf(name), ctx));

const PUBLISHES = new Set([
  'publishWebsiteCampaign',
  'scheduleWebsiteCampaign',
  'pauseWebsiteCampaign',
  'resumeWebsiteCampaign',
  'archiveWebsiteCampaign',
  'rollbackWebsiteCampaign',
  'setWebsiteCampaignWinner',
  'publishWebsiteOccasion',
  'scheduleWebsiteOccasion',
  'setWebsiteOccasionEnabled',
  'pauseWebsiteOccasion',
  'resumeWebsiteOccasion',
  'archiveWebsiteOccasion',
  'rollbackWebsiteOccasion',
]);
const SWITCHES = new Set(['setWebsiteExperienceSwitch', 'updateWebsiteExperienceSafeguards']);
const DOOR = ['UNAUTHENTICATED', 'FORBIDDEN'];

it('knows every operation of both systems', () => {
  expect(Object.keys(websiteExperienceResolvers.Query)).toHaveLength(9);
  expect(Object.keys(websiteExperienceResolvers.Mutation)).toHaveLength(3);
  expect(Object.keys(websiteCampaignResolvers.Query)).toHaveLength(10);
  expect(Object.keys(websiteCampaignResolvers.Mutation)).toHaveLength(12);
  expect(Object.keys(websiteOccasionResolvers.Query)).toHaveLength(10);
  expect(Object.keys(websiteOccasionResolvers.Mutation)).toHaveLength(11);
});

describe.each(PRIVATE)('%s', (name) => {
  it('is for nobody who is not signed in', async () => {
    expect(await call(name, nobody)).toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it.each(['USER', 'HOST', 'FINANCE_MANAGER', 'CRM_MANAGER', 'TECH_MANAGER', 'COMMUNICATIONS_MANAGER'])('is not for %s', async (role) => {
    if (name === 'websiteExperiencePermissions') expect(await operations[name]({}, {}, as(role))).toEqual([]);
    else expect(await call(name, as(role))).toMatchObject({ code: 'FORBIDDEN' });
  });

  it('opens for a marketing manager', async () => {
    const refused = await call(name, as('MARKETING_MANAGER'));
    expect(DOOR).not.toContain(refused?.code);
  });

  it('a marketing editor reads and writes, and never decides what visitors see', async () => {
    const refused = await call(name, as('MARKETING_EDITOR'));
    const closed = PUBLISHES.has(name) || SWITCHES.has(name);
    expect(refused?.code === 'FORBIDDEN').toBe(closed);
  });

  it('a city admin publishes, and does not hold the emergency switch', async () => {
    const refused = await call(name, as('CITY_ADMIN'));
    expect(refused?.code === 'FORBIDDEN').toBe(SWITCHES.has(name));
  });
});

describe('permissions', () => {
  const of = (...roles: string[]) => websiteExperienceResolvers.Query.websiteExperiencePermissions(null, null, as(...roles));

  it('are what each seat may do', () => {
    expect(of('SUPER_ADMIN')).toEqual([...WX_PERMISSIONS]);
    expect(of('MARKETING_EDITOR')).toEqual(['CAMPAIGN_VIEW', 'CAMPAIGN_CREATE', 'CAMPAIGN_EDIT', 'CAMPAIGN_ANALYTICS', 'OCCASION_VIEW', 'OCCASION_CREATE', 'OCCASION_EDIT', 'OCCASION_ANALYTICS']);
    expect(of('CITY_ADMIN')).not.toContain('EMERGENCY_SWITCH');
    expect(of('USER')).toEqual([]);
  });
});

describe('through the API', () => {
  const manager = as('MARKETING_MANAGER');
  const run = <T>(name: string, args: Record<string, unknown>, ctx = manager) => operations[name]({}, args, ctx) as Promise<T>;
  type Shown = { id: string; version: number; status: string; name: string; has_history: () => Promise<boolean>; created_by: () => Promise<string>; updated_by: () => Promise<string> };

  it('a campaign goes from draft to archive', async () => {
    const draft = await run<Shown>('createWebsiteCampaign', { input: campaignInput(), client_key: 'k-1' });
    const at = { id: draft.id };
    expect(await draft.has_history()).toBe(false);
    expect([await draft.created_by(), await draft.updated_by()]).toEqual(['', '']);
    const saved = await run<Shown>('updateWebsiteCampaign', { ...at, expected_version: 1, input: { name: 'Second name' } satisfies CampaignInput });
    expect(await run('validateWebsiteCampaign', { ...at })).toMatchObject({ ok: true });
    const scheduled = await run<Shown>('scheduleWebsiteCampaign', { ...at, expected_version: saved.version, starts_at: later(DAY), accept_conflicts: true });
    expect(scheduled).toMatchObject({ status: 'SCHEDULED', name: 'Second name' });
    const live = await run<Shown>('updateWebsiteCampaign', { ...at, expected_version: scheduled.version, input: { starts_at: null } });
    expect((await run<Shown>('publishWebsiteCampaign', { ...at, expected_version: live.version })).status).toBe('ACTIVE');
    expect((await run<Shown>('pauseWebsiteCampaign', { ...at, expected_version: live.version })).status).toBe('PAUSED');
    expect((await run<Shown>('resumeWebsiteCampaign', { ...at, expected_version: live.version })).status).toBe('ACTIVE');
    const back = await run<Shown>('rollbackWebsiteCampaign', { ...at, expected_version: live.version, to_version: 1 });
    expect(back.name).toBe('Pods this week');
    const won = await run<Shown>('setWebsiteCampaignWinner', { ...at, expected_version: back.version });
    expect((await run<Shown>('archiveWebsiteCampaign', { ...at, expected_version: won.version })).status).toBe('ARCHIVED');
    expect((await run<Shown>('duplicateWebsiteCampaign', at)).status).toBe('DRAFT');
    expect((await run<Shown>('websiteCampaign', at)).status).toBe('ARCHIVED');
    expect(await run<object[]>('websiteCampaignVersions', at)).toEqual(expect.arrayContaining([expect.objectContaining({ version: 1, note: 'CREATED', saved_by: '' })]));
    expect(await run('websiteCampaignsTable', {})).toMatchObject({ total: 2, page: 1 });
    expect(await run('websiteCampaignLogsTable', {})).toMatchObject({ total: expect.any(Number) });
    expect(await run('websiteCampaignOverview', {})).toMatchObject({ archived: 1, draft: 1, impressions_30d: 0 });
    expect(await run('websiteCampaignCalendar', days)).toEqual(expect.any(Array));
    expect(await run<object[]>('websiteCampaignTemplates', { site: 'ADS' })).toHaveLength(5);
    expect(await run('websiteCampaignAnalytics', {})).toMatchObject({ totals: { impressions: 0 } });
    expect(await run('websiteCampaignLeadsTable', {})).toMatchObject({ rows: [] });
  });

  it('an occasion does too', async () => {
    const draft = await run<Shown>('createWebsiteOccasion', { input: occasionInput() });
    const at = { id: draft.id };
    expect(await draft.has_history()).toBe(false);
    expect([await draft.created_by(), await draft.updated_by()]).toEqual(['', '']);
    const saved = await run<Shown>('updateWebsiteOccasion', { ...at, expected_version: 1, input: { name: 'Second name' } });
    expect((await run<Shown>('publishWebsiteOccasion', { ...at, expected_version: saved.version })).status).toBe('ACTIVE');
    expect((await run<Shown>('setWebsiteOccasionEnabled', { ...at, expected_version: 2, enabled: false })).status).toBe('PAUSED');
    await run('setWebsiteOccasionEnabled', { ...at, expected_version: 2, enabled: true });
    expect((await run<Shown>('pauseWebsiteOccasion', { ...at, expected_version: 2 })).status).toBe('PAUSED');
    expect((await run<Shown>('resumeWebsiteOccasion', { ...at, expected_version: 2 })).status).toBe('ACTIVE');
    const scheduled = await run<Shown>('scheduleWebsiteOccasion', { ...at, expected_version: 2, starts_at: later(DAY), ends_at: later(2 * DAY), accept_conflicts: true });
    expect(scheduled.status).toBe('SCHEDULED');
    expect((await run<Shown>('rollbackWebsiteOccasion', { ...at, expected_version: scheduled.version, to_version: 1 })).name).toBe('Diwali 2027');
    expect((await run<Shown>('archiveWebsiteOccasion', { ...at, expected_version: scheduled.version + 1 })).status).toBe('ARCHIVED');
    const copy = await run<Shown>('duplicateWebsiteOccasion', at);
    expect(await run('deleteWebsiteOccasionDraft', { id: copy.id })).toBe(true);
    expect((await run<Shown>('websiteOccasion', at)).status).toBe('ARCHIVED');
    expect(await run('websiteOccasionsTable', {})).toMatchObject({ total: 1 });
    expect(await run('websiteOccasionOverview', {})).toMatchObject({ archived: 1 });
    expect(await run('websiteOccasionCalendar', days)).toEqual([]);
    expect(await run<object[]>('websiteOccasionTypes', {})).toHaveLength(15);
    expect(await run<object[]>('websiteOccasionTemplates', {})).toHaveLength(14);
    expect(await run('validateWebsiteOccasion', {})).toMatchObject({ ok: false });
    expect(await run('websiteOccasionAnalytics', {})).toMatchObject({ totals: { impressions: 0 } });
    expect((await run<object[]>('websiteOccasionVersions', at)).length).toBeGreaterThan(2);
    expect(await run('websiteOccasionLogsTable', {})).toMatchObject({ total: expect.any(Number) });
  });

  it('a draft is deleted', async () => {
    expect(await run('deleteWebsiteCampaignDraft', { id: String((await draftCampaign())._id) })).toBe(true);
  });

  it('what an AI did is written down as that', async () => {
    const draft = await run<Shown>('createWebsiteCampaign', { input: campaignInput() }, viaMcp('MARKETING_MANAGER'));
    expect(await run('websiteCampaignLogsTable', { query: { filters: [{ field: 'entity_id', op: 'eq', value: draft.id }] } })).toMatchObject({ rows: [{ source: 'MCP', action: 'CREATED' }] });
  });

  it('the websites, what is live there, the preview, the switches and the health', async () => {
    const live = await liveCampaign();
    expect(await run<object[]>('websiteExperienceSites', {})).toHaveLength(4);
    expect(await run<object[]>('websiteExperienceComponents', { kind: 'OCCASION' })).toHaveLength(23);
    expect(JSON.parse(await run<string>('websiteExperienceActive', { site: 'MAIN' }))).toMatchObject({ path: '/', items: [{ entity_id: String(live._id) }] });
    expect(await run('websiteExperiencePreview', { input: { site: 'MAIN' } })).toMatchObject({ site: 'MAIN', path: '/' });
    expect(JSON.parse(await run<string>('websiteExperienceDraft', { input: { site: 'MAIN', campaign: { components: [bar()] } } }))).toMatchObject({ items: [{ type: 'ANNOUNCEMENT_BAR' }] });
    expect(await run<object[]>('websiteExperienceHealth', {})).toHaveLength(4);
    expect(await run('setWebsiteExperienceSwitch', { kind: 'CAMPAIGN', enabled: false, reason: 'Off for now' })).toMatchObject({ campaigns: { enabled: false } });
    expect(JSON.parse(await run<string>('websiteExperienceActive', { site: 'MAIN', path: '/' }))).toMatchObject({ items: [] });
    expect(await run('updateWebsiteExperienceSafeguards', { input: { cooldown_seconds: 5, max_intrusive: 1 } })).toMatchObject({ cooldown_seconds: 5, max_intrusive: 1 });
    expect(await run('websiteExperienceSettings', {})).toMatchObject({ campaigns: { enabled: false }, max_intrusive: 1 });
  });

  it('everything that meets, drafts too when asked', async () => {
    await liveCampaign({ name: 'One one' });
    await liveOccasion();
    await draftCampaign({ name: 'Draft one', starts_at: later(DAY) });
    await draftOccasion({ name: 'Second occasion' });
    await draftCampaign({ name: 'Undated draft' });
    const count = async (args: object) => (await run<object[]>('websiteExperienceConflicts', { ...args })).length;
    expect(await count({})).toBe(1);
    expect(await count({ site: 'ADS' })).toBe(0);
    expect(await count({ include_drafts: true })).toBe(10);
  });
});

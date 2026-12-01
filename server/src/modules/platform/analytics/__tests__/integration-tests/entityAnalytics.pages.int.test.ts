/**
 * Every dashboard that reads Duncit's own records, through the same service the
 * Analytics console calls, on an empty database: each one answers, reads zero
 * rather than failing, opens a real console page from every widget, and has
 * words in the console for every slice it can send.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { entityAnalyticsService } from '../../entity/entityAnalytics.service';
import type { AnalyticsEntity } from '../../entity/shapes';

const COPY_DIR = join(__dirname, '../../../../../../../portals/analytics/src/pages/entity-analytics');
const SOURCES = [
  readFileSync(join(COPY_DIR, 'slice-copy.ts'), 'utf8'),
  ...readdirSync(join(COPY_DIR, 'platform-copy')).map((file) => readFileSync(join(COPY_DIR, 'platform-copy', file), 'utf8')),
];

/** The console names these by the reader's own language, not by a word per key. */
const NAMED_BY_THE_READER = new Set(['spc_by_language']);

const PAGES: AnalyticsEntity[] = [
  'VENUE_SERVICES', 'INCENTIVES', 'CHALLENGES', 'GIG_JOBS', 'ADS', 'CRM_LEADS', 'CRM_OUTREACH', 'ONBOARDING',
  'PAYOUTS', 'EXPENSES', 'PAYMENT_HEALTH', 'CAMPAIGNS', 'SOCIAL', 'CONTENT_STUDIO', 'WEBSITE_FORMS', 'LEARNINGS',
  'TRUST_SAFETY', 'HR', 'STAFF_TARGETS', 'AI_LIMITS', 'ASK_DUNCIT', 'MCP_USAGE', 'INTEL', 'SPEECH', 'UPLOADS',
  'BACKGROUND_JOBS', 'SIGN_IN_SECURITY', 'UNIT_TESTS', 'MANUAL_TESTS',
];

/** The first dashboards: the same promises, except that some always list something (a policy, a service, a source). */
const FIRST_PAGES: AnalyticsEntity[] = [
  'USERS', 'PODS', 'CLUBS', 'CLUB_ADMINS', 'HOSTS', 'VENUES', 'REVENUE', 'REWARDS', 'SHOP', 'PET_STORE', 'PRODUCT',
  'FUNNEL', 'MARKETING', 'CONTACTS', 'COMMUNICATIONS', 'EMAIL_VALIDATIONS', 'SUPPORT', 'LEGAL', 'ENV_KEYS',
  'API_PERFORMANCE', 'SERVER', 'AI_USAGE', 'APP_RELEASES', 'LOGS', 'WHATSAPP_COSTS', 'OPENAI_COSTS', 'STRESS_TESTS',
  'E2E_TESTS',
];
const EVERY_PAGE = [...PAGES, ...FIRST_PAGES];

const hasWords = (breakdown: string, slice: string) => {
  const own = SOURCES.find((source) => source.includes(` ${breakdown}: {`)) ?? '';
  return own.includes(` ${slice}:`) || own.includes(` '${slice}':`);
};

const load = (entity: AnalyticsEntity) => entityAnalyticsService.load(entity, { days: 30 }, 'PRODUCTION');

describe('every dashboard on an empty database', () => {
  it.each(PAGES)('%s answers with zeroes', async (entity) => {
    const page = await load(entity);

    expect(page.entity).toBe(entity);
    expect(page.kpis.length).toBeGreaterThanOrEqual(8);
    expect(page.trends.length).toBeGreaterThanOrEqual(2);
    expect(page.breakdowns.length).toBeGreaterThanOrEqual(4);
    for (const kpi of page.kpis) expect(Number.isFinite(kpi.value)).toBe(true);
    for (const trend of page.trends) {
      for (const series of trend.series) expect(series.values).toEqual(trend.buckets.map(() => 0));
    }
    expect(page.leaderboard?.rows ?? []).toEqual([]);
  });

  it.each(EVERY_PAGE)('%s leads to a console page from every widget', async (entity) => {
    const page = await load(entity);

    const widgets = [...page.kpis, ...page.trends, ...page.breakdowns, ...(page.leaderboard ? [page.leaderboard] : [])];
    expect(widgets.filter((widget) => !widget.url?.startsWith('https://')).map((widget) => widget.key)).toEqual([]);
    expect(page.details_url).toMatch(/^https:\/\//);
  });

  it.each(EVERY_PAGE)('%s keeps its keys apart from each other', async (entity) => {
    const page = await load(entity);

    for (const list of [page.kpis, page.trends, page.breakdowns]) {
      const keys = list.map((item) => item.key);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it.each(PAGES)('%s sends no slice the console has no words for', async (entity) => {
    const page = await load(entity);

    const unworded = page.breakdowns
      .filter((breakdown) => !NAMED_BY_THE_READER.has(breakdown.key))
      .flatMap((breakdown) =>
        breakdown.slices
          .filter((slice) => slice.label === null && slice.key !== 'none' && !hasWords(breakdown.key, slice.key))
          .map((slice) => `${breakdown.key}.${slice.key}`)
      );
    expect(unworded).toEqual([]);
  });
});

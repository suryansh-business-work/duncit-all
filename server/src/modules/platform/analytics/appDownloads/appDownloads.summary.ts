import { AppInsightDayModel } from '../appInsights/appInsights.model';
import { PLAY_METRICS } from '../appInsights/appInsights.metrics';
import { loadCoverage, type DownloadPlatform, type StoreCoverage } from './appDownloads.coverage';
import { addDays, appZone, summaryPeriods, today, type DayRange } from './appDownloads.days';
import { emptyObserved, observedFigures, observedLifetime, OBSERVED_TOTAL, type ObservedFigures } from './appDownloads.observed';
import { combinedDownloads, loadStoreDays, storeFigure, type StoreFigure } from './appDownloads.store';

/**
 * Today, yesterday, the last 7 / 30 / 90 days and lifetime, each with the
 * stores' official figures (and their state) beside Duncit's own. A period's
 * store figure reads the stores' days of the same dates; today's is almost
 * always NOT_YET_REPORTED — the stores publish a day one to three days later.
 */

export interface DownloadPeriod {
  key: string;
  from: string;
  to: string;
  stores: StoreFigure[];
  /** Both stores' downloads together, only when both are fully reported; else null. */
  store_total: number | null;
  observed: ObservedFigures;
}

type StoreRows = Awaited<ReturnType<typeof loadStoreDays>>;

const figuresFor = (coverage: readonly StoreCoverage[], rows: StoreRows, range: DayRange) =>
  coverage.map((cov) => storeFigure(cov, rows.get(cov.platform) ?? [], range));

export async function periodOf(
  key: string,
  range: DayRange,
  platforms: readonly DownloadPlatform[],
  context: { coverage: readonly StoreCoverage[]; rows: StoreRows; zone: string }
): Promise<DownloadPeriod> {
  const coverage = context.coverage.filter((cov) => platforms.includes(cov.platform));
  const stores = figuresFor(coverage, context.rows, range);
  const observed = (await observedFigures(range, platforms, context.zone)).get(OBSERVED_TOTAL) ?? emptyObserved();
  return { key, from: range.from, to: range.to, stores, store_total: combinedDownloads(stores), observed };
}

/** Google's own lifetime count (Total User Installs) on the newest day that has it; null before any. */
async function playLifetimeUsers(): Promise<number | null> {
  const doc = await AppInsightDayModel.findOne({
    store: 'GOOGLE_PLAY',
    dimension: 'TOTAL',
    [`m.${PLAY_METRICS.totalInstalls}`]: { $exists: true },
  })
    .sort({ day: -1 })
    .select('m')
    .lean<{ m: Record<string, number> }>();
  return doc?.m?.[PLAY_METRICS.totalInstalls] ?? null;
}

/** Lifetime: every day the history holds, so each store's figure covers its first day to its last published one. */
async function lifetimeOf(platforms: readonly DownloadPlatform[], coverage: readonly StoreCoverage[], zone: string, now: Date) {
  const wanted = coverage.filter((cov) => platforms.includes(cov.platform));
  const firsts = wanted.map((cov) => cov.firstDay).filter((day): day is string => Boolean(day));
  const last = today(now, zone);
  const from = firsts.length > 0 ? firsts.reduce((a, b) => (a < b ? a : b)) : last;
  const range = { from, to: last };
  const rows = await loadStoreDays(platforms, range);
  const stores = figuresFor(wanted, rows, range);
  return {
    key: 'LIFETIME',
    from: range.from,
    to: range.to,
    stores,
    store_total: combinedDownloads(stores),
    observed: await observedLifetime(platforms, zone),
  };
}

export async function downloadSummary(platforms: readonly DownloadPlatform[], now = new Date()) {
  const zone = appZone();
  const presets = summaryPeriods(now);
  const coverage = await loadCoverage();
  const last = today(now, zone);
  const rows = await loadStoreDays(platforms, { from: addDays(last, -89), to: last });
  const context = { coverage, rows, zone };
  const [periods, lifetime, playUsers] = await Promise.all([
    Promise.all(presets.map((preset) => periodOf(preset.key, preset, platforms, context))),
    lifetimeOf(platforms, coverage, zone, now),
    platforms.includes('ANDROID') ? playLifetimeUsers() : Promise.resolve(null),
  ]);
  return { zone, generated_at: now.toISOString(), periods, lifetime, play_total_user_installs: playUsers };
}

/**
 * Just today, for "how many downloaded Duncit today?" — plus, per store, its
 * newest published day, so the honest answer ("today is not reported yet;
 * the latest day Google has published is the 3rd, with 41 downloads") is one
 * read away.
 */
export async function todayDownloads(platforms: readonly DownloadPlatform[], now = new Date()) {
  const zone = appZone();
  const day = today(now, zone);
  const coverage = (await loadCoverage()).filter((cov) => platforms.includes(cov.platform));
  const latestDays = coverage.map((cov) => cov.reportedThrough).filter((d): d is string => Boolean(d));
  const oldest = latestDays.reduce((a, b) => (a < b ? a : b), day);
  const rows = await loadStoreDays(platforms, { from: oldest, to: day });
  const period = await periodOf('TODAY', { from: day, to: day }, platforms, { coverage, rows, zone });
  const latest = coverage.flatMap((cov) => {
    const last = cov.reportedThrough;
    return last ? [storeFigure(cov, rows.get(cov.platform) ?? [], { from: last, to: last })] : [];
  });
  return { zone, today: period, latest_reported: latest };
}

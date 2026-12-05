import { AppInstallModel } from './appInstall.model';
import { loadCoverage, rangeState, type DownloadPlatform, type StoreCoverage } from './appDownloads.coverage';
import { appZone, instantsOf, type DayRange } from './appDownloads.days';
import { emptyObserved, observedFigures, OBSERVED_TOTAL } from './appDownloads.observed';
import { loadStoreDays, storeFigure } from './appDownloads.store';

/**
 * Where downloads came from over a range: each platform's share (official
 * downloads and, separately, Duncit's first opens), and the stores' country
 * and device splits on their published days. Duncit's own device split —
 * the device type of first opens — is listed apart, as source OBSERVED.
 */

const TOP = 25;

/** The TOP largest slices of each platform, largest first — one platform's many keys never push the other out. */
function topPerPlatform(slices: readonly DownloadSlice[]): DownloadSlice[] {
  const counted = new Map<DownloadPlatform, number>();
  return [...slices]
    .sort((a, b) => b.value - a.value || a.key.localeCompare(b.key))
    .filter((slice) => {
      const seen = counted.get(slice.platform) ?? 0;
      counted.set(slice.platform, seen + 1);
      return seen < TOP;
    });
}

export interface DownloadSlice {
  platform: DownloadPlatform;
  source: 'STORE' | 'OBSERVED';
  key: string;
  value: number;
}

/** A store slice dimension summed per key over the platform's published days, largest first. */
async function storeSlices(
  coverage: readonly StoreCoverage[],
  range: DayRange,
  dimension: 'COUNTRY' | 'DEVICE'
): Promise<DownloadSlice[]> {
  const platforms = coverage.map((cov) => cov.platform);
  const rows = await loadStoreDays(platforms, range, dimension);
  const out: DownloadSlice[] = [];
  for (const cov of coverage) {
    const covered = rangeState(cov, range).covered;
    if (!covered) continue;
    const totals = new Map<string, number>();
    for (const row of rows.get(cov.platform) ?? []) {
      if (!row.key || row.day < covered.from || row.day > covered.to) continue;
      totals.set(row.key, (totals.get(row.key) ?? 0) + row.counts.downloads);
    }
    for (const [key, value] of totals) if (value > 0) out.push({ platform: cov.platform, source: 'STORE', key, value });
  }
  return topPerPlatform(out);
}

/** First opens per device type, from app_installs. */
async function observedDevices(range: DayRange, platforms: readonly DownloadPlatform[], zone: string): Promise<DownloadSlice[]> {
  const { start, end } = instantsOf(range, zone);
  const rows = await AppInstallModel.aggregate<{ _id: { p: string; d: string }; n: number }>([
    { $match: { first_seen_at: { $gte: start, $lt: end }, platform: { $in: platforms.map((p) => p.toLowerCase()) } } },
    { $group: { _id: { p: '$platform', d: { $ifNull: ['$device_type', ''] } }, n: { $sum: 1 } } },
  ]);
  return topPerPlatform(
    rows.map((row): DownloadSlice => ({
      platform: row._id.p === 'ios' ? 'IOS' : 'ANDROID',
      source: 'OBSERVED',
      key: row._id.d || 'unknown',
      value: row.n,
    }))
  );
}

export async function platformBreakdown(range: DayRange, platforms: readonly DownloadPlatform[]) {
  const zone = appZone();
  const coverage = (await loadCoverage()).filter((cov) => platforms.includes(cov.platform));
  const [totals, observed, countries, storeDevices, seenDevices] = await Promise.all([
    loadStoreDays(platforms, range),
    observedFigures(range, platforms, zone),
    storeSlices(coverage, range, 'COUNTRY'),
    storeSlices(coverage, range, 'DEVICE'),
    observedDevices(range, platforms, zone),
  ]);
  const seen = observed.get(OBSERVED_TOTAL) ?? emptyObserved();
  const platformRows = coverage.map((cov) => ({
    platform: cov.platform,
    store: storeFigure(cov, totals.get(cov.platform) ?? [], range),
    first_opens: cov.platform === 'IOS' ? seen.first_opens_ios : seen.first_opens_android,
    registrations: cov.platform === 'IOS' ? seen.registrations_ios : seen.registrations_android,
  }));
  return { from: range.from, to: range.to, zone, platforms: platformRows, countries, devices: [...storeDevices, ...seenDevices] };
}

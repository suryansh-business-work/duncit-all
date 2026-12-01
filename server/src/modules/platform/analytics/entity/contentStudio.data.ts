import { ReelProjectModel } from '@modules/ai/reel/reel.model';
import { ReelExportModel, type ReelExportEngine, type ReelExportStatus } from '@modules/ai/reel/reel.export.model';
import { PodBannerModel } from '@modules/crm/marketing/podBanner/podBanner.model';
import { MediaAssetModel } from '@modules/crm/marketing/mediaAsset/mediaAsset.model';
import { OccasionThemeModel } from '@modules/crm/marketing/occasions/occasion.model';
import { PodPromoModel } from '@modules/crm/marketing/podPromo/podPromo.model';
import { reelFigures } from '@modules/crm/marketing/analytics/marketingAnalytics.content';
import { inRange, type AnalyticsWindow } from './window';
import { perDay, tallyOf, type CountRow, type PeriodDayKey, type Tally } from './aggregates';
import { countMap } from './shapes';

/**
 * What the Content Studio analytics page reads: the reels, banners, images,
 * occasion looks and pod promotions Marketing made. A posted reel's numbers are
 * the ones Marketing › Analytics › Content & Reels shows.
 */

/** Reels posted between two moments and what the networks reported for them, as the Marketing console adds them up. */
export const loadReelFigures = (start: Date, end: Date, zone: string) =>
  reelFigures({ from: '', to: '', start, end, days: [], zone, platforms: [] });

export const reelDays = (window: AnalyticsWindow) =>
  ReelProjectModel.aggregate<CountRow>(perDay('created_at', window));

export const bannerDays = (window: AnalyticsWindow) => PodBannerModel.aggregate<CountRow>(perDay('created_at', window));

/** Archived images have left the library. */
const IN_LIBRARY = { $match: { archived_at: null } };

export const mediaDays = (window: AnalyticsWindow) =>
  MediaAssetModel.aggregate<CountRow>([IN_LIBRARY, ...perDay('created_at', window)]);

/** Every image in the library now, by what it is. */
export const mediaByKind = async () =>
  countMap(await MediaAssetModel.aggregate<Tally>([IN_LIBRARY, tallyOf('$kind')]));

export interface ExportDay {
  _id: PeriodDayKey;
  exports: number;
  ready: number;
  failed: number;
}

const isStatus = (status: ReelExportStatus) => ({ $sum: { $cond: [{ $eq: ['$status', status] }, 1, 0] } });

/** Exports on the day they were started, and how they ended. */
export const exportDays = (window: AnalyticsWindow) =>
  ReelExportModel.aggregate<ExportDay>(
    perDay('created_at', window, { exports: { $sum: 1 }, ready: isStatus('READY'), failed: isStatus('FAILED') })
  );

export interface ExportMix {
  _id: { status: ReelExportStatus; engine: ReelExportEngine };
  count: number;
}

export const exportMix = (from: Date, to: Date) =>
  ReelExportModel.aggregate<ExportMix>([
    { $match: { created_at: inRange(from, to) } },
    { $group: { _id: { status: '$status', engine: '$engine' }, count: { $sum: 1 } } },
  ]);

/** How long each export of the period that gave a file took, from its start to the file being stored. */
export async function loadExportTimes(from: Date, to: Date): Promise<number[]> {
  const rows = await ReelExportModel.aggregate<{ ms: number }>([
    { $match: { created_at: inRange(from, to), status: 'READY', completed_at: { $ne: null } } },
    { $project: { _id: 0, ms: { $subtract: ['$completed_at', '$created_at'] } } },
  ]);
  return rows.map((row) => row.ms);
}

export const bannersBySize = async (from: Date, to: Date) =>
  countMap(await PodBannerModel.aggregate<Tally>([{ $match: { created_at: inRange(from, to) } }, tallyOf('$size')]));

export interface PromoDay {
  _id: PeriodDayKey;
  promos: number;
  bookings: number;
  revenue: number;
}

/** Pod promotions on the day they were published, with what their links had brought in when last read. */
export const promoDays = (window: AnalyticsWindow) =>
  PodPromoModel.aggregate<PromoDay>([
    { $match: { status: 'PUBLISHED' } },
    ...perDay('published_at', window, {
      promos: { $sum: 1 },
      bookings: { $sum: '$figures.bookings' },
      revenue: { $sum: '$figures.revenue' },
    }),
  ]);

/** Every pod promotion, by where it stands now. */
export const promosByStatus = async () => countMap(await PodPromoModel.aggregate<Tally>([tallyOf('$status')]));

/** Looks in the library now, by where the occasion is kept. */
export const looksByRegion = async () =>
  countMap(await OccasionThemeModel.aggregate<Tally>([{ $match: { is_archived: false } }, tallyOf('$region')]));

/** Looks that will go live by themselves, or are live by themselves now. */
export const countScheduledLooks = (now: Date) =>
  OccasionThemeModel.countDocuments({ schedule_enabled: true, is_archived: false, ends_at: { $gt: now } });

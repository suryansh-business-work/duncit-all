import { MediaRelocationModel } from '@modules/platform/upload/mediaRelocation.model';
import type { MediaKindName } from '@modules/platform/upload/mediaKind';
import type { MediaStoreName } from '@modules/platform/upload/mediaStore';
import { UploadSessionModel } from '@modules/platform/uploadedFile/uploadSession.model';
import { MediaFileModel, type MediaFileSource } from '@modules/platform/uploadedFile/uploadedFile.model';
import { inRange, type AnalyticsWindow } from './window';
import { perDay, tallyOf, type CountRow, type PeriodDayKey, type Tally } from './aggregates';

/**
 * What the Uploads analytics page reads: the file records the Uploads console
 * lists, counted the way its dashboard counts them, so a figure here and the
 * files behind it agree.
 */

const sumWhen = (condition: object) => ({ $sum: { $cond: [condition, 1, 0] } });
const SIZE = { $sum: '$size_bytes' };
const FILES = { $sum: 1 };

/** Files stored right now that share a store, a kind, a surface and a source. */
export interface StoredRow {
  _id: { store: MediaStoreName; kind: MediaKindName; surface: string; source: MediaFileSource };
  files: number;
  bytes: number;
}

/** One pass over what is stored; every live figure and split is summed from these few rows. */
export const loadStored = () =>
  MediaFileModel.aggregate<StoredRow>([
    { $match: { status: 'ACTIVE' } },
    {
      $group: {
        // A record with no known surface is one group, whether the field is empty or missing.
        _id: { store: '$store', kind: '$kind', surface: { $ifNull: ['$surface', ''] }, source: '$source' },
        files: FILES,
        bytes: SIZE,
      },
    },
  ]);

export interface UploadDay {
  _id: PeriodDayKey;
  files: number;
  bytes: number;
  imagekit: number;
  vps: number;
}

/** Files uploaded per day, the ones deleted since included, as the console counts them. */
export const loadUploadDays = (window: AnalyticsWindow) =>
  MediaFileModel.aggregate<UploadDay>(
    perDay('created_at', window, {
      files: FILES,
      bytes: SIZE,
      imagekit: sumWhen({ $eq: ['$store', 'IMAGEKIT'] }),
      vps: sumWhen({ $eq: ['$store', 'VPS'] }),
    })
  );

export const loadDeleteDays = (window: AnalyticsWindow) =>
  MediaFileModel.aggregate<CountRow>([{ $match: { status: 'DELETED' } }, ...perDay('deleted_at', window)]);

/** How many different people uploaded something. */
export async function countUploaders(from: Date, to: Date): Promise<number> {
  const [row] = await MediaFileModel.aggregate<{ count: number }>([
    { $match: { created_at: inRange(from, to), uploaded_by_id: { $nin: [null, ''] } } },
    { $group: { _id: '$uploaded_by_id' } },
    { $count: 'count' },
  ]);
  return row?.count ?? 0;
}

export interface OriginRow {
  _id: string;
  files: number;
  bytes: number;
  images: number;
  videos: number;
  deleted: number;
}

/** The ten apps and consoles that uploaded the most. A file with no recorded origin has nowhere to be filed. */
export const loadOrigins = (from: Date, to: Date) =>
  MediaFileModel.aggregate<OriginRow>([
    { $match: { created_at: inRange(from, to), origin: { $nin: [null, ''] } } },
    {
      $group: {
        _id: '$origin',
        files: FILES,
        bytes: SIZE,
        images: sumWhen({ $eq: ['$kind', 'IMAGE'] }),
        videos: sumWhen({ $eq: ['$kind', 'VIDEO'] }),
        deleted: sumWhen({ $eq: ['$status', 'DELETED'] }),
      },
    },
    { $sort: { files: -1, bytes: -1, _id: 1 } },
    { $limit: 10 },
  ]);

/**
 * Links and chunked uploads still on record, by how they ended. A session is
 * removed a day after it expires, so this is the recent state and never a
 * period. One past its time that nobody finished has failed, which is what the
 * sweep is about to write.
 */
export const loadSessions = (now: Date) =>
  UploadSessionModel.aggregate<Tally>([
    tallyOf({
      $cond: [
        { $and: [{ $in: ['$status', ['OPEN', 'PROCESSING']] }, { $lte: ['$expires_at', now] }] },
        'FAILED',
        '$status',
      ],
    }),
  ]);

/** What the latest Media Organizer run did with each file it found. */
export async function loadLatestRelocations(): Promise<Tally[]> {
  const latest = await MediaRelocationModel.findOne()
    .sort({ _id: -1 })
    .select('run_id')
    .lean<{ run_id: string } | null>();
  if (!latest) return [];
  return MediaRelocationModel.aggregate<Tally>([{ $match: { run_id: latest.run_id } }, tallyOf('$status')]);
}

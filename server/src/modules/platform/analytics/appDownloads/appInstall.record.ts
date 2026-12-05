import type { Types } from 'mongoose';
import { AppSessionModel } from '../appSession.model';
import { AppInstallModel, OBSERVED_PLATFORMS, type ObservedPlatform } from './appInstall.model';

/**
 * Keeping app_installs current. The session rollup hands over each batch's
 * sessions; a device seen for the first time on iOS or Android gets its row,
 * and a row only ever moves its first open earlier and fills a first member
 * it did not have — so batches arriving late, twice or out of order leave
 * the same row.
 */

export interface InstallSighting {
  device_id: string;
  platform: string;
  first: Date;
  app_version: string;
  device_type: string;
  user_id: Types.ObjectId | null;
}

const lit = (value: unknown) => ({ $literal: value });
const BATCH = 500;

export const isObservedPlatform = (platform: string): platform is ObservedPlatform =>
  (OBSERVED_PLATFORMS as readonly string[]).includes(platform);

/** The update pipeline for one sighting: an upsert that keeps the earliest open and the first member. */
export function installUpdate(sighting: InstallSighting) {
  const earlier = { $lt: [lit(sighting.first), { $ifNull: ['$first_seen_at', lit(sighting.first)] }] };
  const isNew = { $eq: [{ $ifNull: ['$first_seen_at', null] }, null] };
  const takes = { $or: [isNew, earlier] };
  return [
    {
      $set: {
        device_id: { $ifNull: ['$device_id', lit(sighting.device_id)] },
        platform: { $ifNull: ['$platform', lit(sighting.platform)] },
        first_app_version: { $cond: [takes, lit(sighting.app_version), '$first_app_version'] },
        device_type: { $cond: [takes, lit(sighting.device_type), '$device_type'] },
        first_seen_at: { $cond: [takes, lit(sighting.first), '$first_seen_at'] },
        user_id: { $ifNull: ['$user_id', lit(sighting.user_id)] },
        created_at: { $ifNull: ['$created_at', '$$NOW'] },
        updated_at: '$$NOW',
      },
    },
  ];
}

/** Records the sightings that are of the member app on a phone; web, mWeb and the CRM app are left out. */
export async function recordInstalls(sightings: readonly InstallSighting[]): Promise<number> {
  const ops = sightings
    .filter((sighting) => sighting.device_id && isObservedPlatform(sighting.platform))
    .map((sighting) => ({
      updateOne: { filter: { device_id: sighting.device_id }, update: installUpdate(sighting), upsert: true, timestamps: false },
    }));
  for (let start = 0; start < ops.length; start += BATCH) {
    await AppInstallModel.bulkWrite(ops.slice(start, start + BATCH), { ordered: false });
  }
  return ops.length;
}

interface FirstSession {
  _id: string;
  platform: string;
  first: Date;
  app_version: string;
  device_type: string;
  user_id: Types.ObjectId | null;
}

/**
 * Seeds app_installs from the sessions already stored — every iOS and Android
 * device's earliest session — so installs from before the table existed are
 * not counted as new the next time they open. Safe to run again: each row
 * keeps the earliest open either way. Answers the devices written.
 */
export async function seedInstallsFromSessions(): Promise<number> {
  const firsts = await AppSessionModel.aggregate<FirstSession>(
    [
      { $match: { platform: { $in: [...OBSERVED_PLATFORMS] } } },
      { $sort: { started_at: 1 } },
      {
        $group: {
          _id: '$device_id',
          platform: { $first: '$platform' },
          first: { $first: '$started_at' },
          app_version: { $first: '$app_version' },
          device_type: { $first: '$device_type' },
          // $min skips nulls: the device's earliest account, or null when only a visitor used it.
          user_id: { $min: '$user_id' },
        },
      },
    ],
    { allowDiskUse: true }
  );
  return recordInstalls(
    firsts.map((row) => ({
      device_id: row._id,
      platform: row.platform,
      first: row.first,
      app_version: row.app_version ?? '',
      device_type: row.device_type ?? '',
      user_id: row.user_id ?? null,
    }))
  );
}

import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { AppSessionModel } from '../appSession.model';
import type { LivePlatformFilter } from './liveUsers.place';

/**
 * Who is using Duncit right now: app and member-web sessions with activity in
 * the last ACTIVE_WINDOW_MINUTES (app_sessions, kept current as events arrive).
 *
 * A PERSON is counted once however many devices or platforms they are on: a
 * signed-in member by their account, a signed-out visitor by their device.
 * Per platform a member on two platforms shows on both, which is why the
 * platform split of active users is not added up to the total.
 *
 * Only clients with analytics consent send sessions, so this is a floor. When
 * the reading is narrowed to a place, visitors (who have no place) drop out
 * and members are matched to it like everywhere else on the dashboard.
 */

export const ACTIVE_WINDOW_MINUTES = 5;
/** Sessions are cut after 30 idle minutes; one longer than a day is not "now". */
const SESSION_LOOKBACK_MS = 24 * 3_600_000;

/** Session platforms the member app reports; the CRM app is staff, not members. */
const SESSION_PLATFORM: Readonly<Record<string, LivePlatformFilter>> = {
  android: 'ANDROID',
  ios: 'IOS',
  mweb: 'MWEB',
  web: 'MWEB',
};

export interface ActiveNow {
  people: number;
  devices: number;
  by_platform: Record<LivePlatformFilter, number>;
  /** Signed-in members active now, per Location id ('' = no city). */
  by_place: Map<string, number>;
  window_minutes: number;
  visitors_included: boolean;
}

interface SessionRow {
  _id: { device: string; user: Types.ObjectId | null; platform: string };
}

export async function activeNow(options: {
  now: Date;
  platform?: LivePlatformFilter | null;
  /** Member filter (place, scope); null when the reading is not narrowed to a place. */
  members: Record<string, unknown> | null;
}): Promise<ActiveNow> {
  const { now, platform, members } = options;
  const platforms = Object.keys(SESSION_PLATFORM).filter((key) => !platform || SESSION_PLATFORM[key] === platform);
  const rows = await AppSessionModel.aggregate<SessionRow>([
    {
      $match: {
        started_at: { $gte: new Date(now.getTime() - SESSION_LOOKBACK_MS) },
        ended_at: { $gte: new Date(now.getTime() - ACTIVE_WINDOW_MINUTES * 60_000) },
        platform: { $in: platforms },
      },
    },
    { $group: { _id: { device: '$device_id', user: '$user_id', platform: '$platform' } } },
  ]);

  const places = await memberPlaces(rows, members);
  const people = new Set<string>();
  const devices = new Set<string>();
  const perPlatform: Record<LivePlatformFilter, Set<string>> = { ANDROID: new Set(), IOS: new Set(), MWEB: new Set() };
  const perPlace = new Map<string, Set<string>>();

  for (const row of rows) {
    const user = row._id.user ? row._id.user.toHexString() : null;
    if (members && (!user || !places.has(user))) continue;
    const person = user ?? `device:${row._id.device}`;
    people.add(person);
    devices.add(row._id.device);
    perPlatform[SESSION_PLATFORM[row._id.platform]].add(person);
    if (user) {
      const place = places.get(user) ?? '';
      const set = perPlace.get(place) ?? new Set<string>();
      set.add(user);
      perPlace.set(place, set);
    }
  }

  return {
    people: people.size,
    devices: devices.size,
    by_platform: { ANDROID: perPlatform.ANDROID.size, IOS: perPlatform.IOS.size, MWEB: perPlatform.MWEB.size },
    by_place: new Map([...perPlace].map(([place, set]) => [place, set.size])),
    window_minutes: ACTIVE_WINDOW_MINUTES,
    visitors_included: members === null,
  };
}

/**
 * The selected city of every signed-in member in the rows ('' when none).
 * With a member filter, only members inside it are returned.
 */
async function memberPlaces(rows: readonly SessionRow[], members: Record<string, unknown> | null): Promise<Map<string, string>> {
  const ids = [...new Set(rows.map((row) => row._id.user?.toHexString()).filter((id): id is string => Boolean(id)))];
  if (ids.length === 0) return new Map();
  const docs = await UserModel.find({ ...(members ?? {}), _id: { $in: ids.map((id) => new Types.ObjectId(id)) } })
    .select('profile.selected_location_id')
    .lean<Array<{ _id: Types.ObjectId; profile?: { selected_location_id?: Types.ObjectId | null } }>>();
  return new Map(docs.map((doc) => [doc._id.toHexString(), doc.profile?.selected_location_id ? String(doc.profile.selected_location_id) : '']));
}

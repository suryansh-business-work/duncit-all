import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { ACCOUNT_CONDITIONS, type Condition } from './audience.account';
import { BOOKING_FIELDS, bookingCondition } from './audience.booking';
import { EVERYTHING, allOf, type Filter } from './crmAudience/crmAudience.types';
import { UserInterestModel } from '@modules/access/user/relations/userInterest.model';
import { CategoryModel } from '@modules/pods/category/category.model';
import { inSequence } from '@utils/in-sequence';
import {
  ExpoPushTokenModel,
  PushSubscriptionModel,
} from '@modules/engagement/notification/notification.model';
import {
  buildTableFilter,
  combineFilters,
  runTableQuery,
  type TableEntityConfig,
  type TableFilterInput,
  type TableQueryInput,
} from '@utils/table-query';

/**
 * The marketing Target Audience list.
 *
 * Deliberately NOT usersTable: that one is the admin user directory. It hands
 * back the payout percentages, the postal address, the WhatsApp number and the
 * raw birthdate, none of which a campaign tool needs, and it does not exclude
 * soft-deleted accounts — which must never end up in a send list. This query
 * returns a slim row and hard-excludes deleted users.
 *
 * Some of the filters cannot be expressed as a plain field comparison, so the
 * service translates them before the shared table engine runs:
 *   - age            -> a date range on profile.dob
 *   - whatsapp       -> presence of a verification timestamp
 *   - push_platform  -> a user-id set resolved from the push-token collections
 *   - bookings       -> audience.booking.ts
 *   - reach, consent, last use, partners, campaigns -> audience.account.ts
 */

/** Field-comparison filters, handled entirely by the shared engine. */
const AUDIENCE_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['profile.first_name', 'profile.last_name', 'auth.email', 'auth.phone.number'],
  sortFields: {
    first_name: 'profile.first_name',
    last_name: 'profile.last_name',
    email: 'auth.email',
    phone: 'auth.phone.number',
    city: 'profile.city',
    state: 'profile.state',
    zone: 'profile.zone',
    pincode: 'profile.pincode',
    country: 'profile.country',
    status: 'metadata.status',
    role: 'metadata.role_keys',
    dob: 'profile.dob',
    locale: 'profile.locale',
    email_verified: 'auth.is_email_verified',
    phone_verified: 'auth.phone.is_verified',
    // Set once the number is verified, so ordering on it groups reachable from unreachable.
    whatsapp: 'communication.whatsapp.verified_at',
    last_login_provider: 'auth.last_login_provider',
    last_login_at: 'auth.last_login_at',
    created_at: 'metadata.created_at',
  },
  filterFields: {
    first_name: { path: 'profile.first_name', type: 'string' },
    phone: { path: 'auth.phone.number', type: 'string' },
    status: { path: 'metadata.status', type: 'enum' },
    role: { path: 'metadata.role_keys', type: 'enum' },
    country: { path: 'profile.country', type: 'string' },
    state: { path: 'profile.state', type: 'string' },
    city: { path: 'profile.city', type: 'string' },
    zone: { path: 'profile.zone', type: 'string' },
    pincode: { path: 'profile.pincode', type: 'string' },
    locale: { path: 'profile.locale', type: 'string' },
    email_verified: { path: 'auth.is_email_verified', type: 'boolean' },
    phone_verified: { path: 'auth.phone.is_verified', type: 'boolean' },
    last_login_provider: { path: 'auth.last_login_provider', type: 'enum' },
    last_login_at: { path: 'auth.last_login_at', type: 'date' },
    created_at: { path: 'metadata.created_at', type: 'date' },
    survey_completed: { path: 'metadata.onboarding_survey_completed', type: 'boolean' },
    first_time_user: { path: 'metadata.is_first_time_user', type: 'boolean' },
    profile_visibility: { path: 'metadata.profile_visibility', type: 'enum' },
    gender: { path: 'profile.gender', type: 'enum' },
    // Every platform the account was ever used on, whichever of them still takes a push.
    platform_used: { path: 'activity.platforms', type: 'enum' },
  },
  defaultSort: { 'metadata.created_at': -1 },
};

/** The birthdate of somebody turning exactly `years` old today. */
function dobForAge(years: number): Date {
  const d = new Date();
  d.setFullYear(d.getFullYear() - years);
  return d;
}

/**
 * An age range as a birthdate range. Someone aged >= min was born on or before
 * the min boundary; someone aged <= max was born strictly AFTER the (max + 1)
 * boundary, because a person born exactly max+1 years ago today has already had
 * that birthday.
 */
function dobRange(min?: number, max?: number): Record<string, Date> | undefined {
  const range: Record<string, Date> = {};
  if (min !== undefined) range.$lte = dobForAge(min);
  if (max !== undefined) range.$gt = dobForAge(max + 1);
  return Object.keys(range).length > 0 ? range : undefined;
}

const num = (raw?: string | null) => {
  if (raw == null || raw.trim() === '') return undefined;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : undefined;
};

/** Pull [min, max] out of whichever range op the table filter used. */
function ageBounds(f: TableFilterInput): { min?: number; max?: number } {
  if (f.op === 'between') {
    const [lo, hi] = f.values ?? [];
    return { min: num(lo), max: num(hi) };
  }
  if (f.op === 'gte') return { min: num(f.value) };
  if (f.op === 'lte') return { max: num(f.value) };
  if (f.op === 'eq') {
    const exact = num(f.value);
    return { min: exact, max: exact };
  }
  return {};
}

/** Ids of users reachable on a push platform. ANDROID/IOS come from the native
 * token rows, WEB from the browser subscriptions. A user with a phone and a
 * tablet has several token rows, so the ids are deduped by the $in itself. */
async function pushReachableIds(platform: string): Promise<Types.ObjectId[]> {
  if (platform === 'WEB') return PushSubscriptionModel.distinct('user_id');
  return ExpoPushTokenModel.distinct('user_id', { platform: platform.toLowerCase() });
}

/** Every user with at least one push token on any platform. */
async function anyPushReachableIds(): Promise<Types.ObjectId[]> {
  const [native, web] = await Promise.all([
    ExpoPushTokenModel.distinct('user_id'),
    PushSubscriptionModel.distinct('user_id'),
  ]);
  return [...native, ...web];
}

const PUSH_PLATFORMS = new Set(['WEB', 'ANDROID', 'IOS']);

/** Ids reachable on any of the named platforms — ANY is every platform. */
async function reachableOn(platforms: string[]): Promise<Types.ObjectId[]> {
  if (platforms.includes('ANY')) return anyPushReachableIds();
  const sets = await Promise.all(platforms.filter((p) => PUSH_PLATFORMS.has(p)).map(pushReachableIds));
  return sets.flat();
}

/**
 * One or more push choices (the sidebar sends one with `eq`, a column filter
 * several with `in`), OR-ed. NONE is the unreachable, so with other platforms
 * it keeps everybody except those reachable only elsewhere.
 */
async function pushCondition(values: string[]): Promise<IdCondition | undefined> {
  const platforms = values.filter((v) => v !== 'NONE');
  if (platforms.length === values.length) {
    if (!platforms.some((p) => p === 'ANY' || PUSH_PLATFORMS.has(p))) return undefined;
    return { $in: await reachableOn(platforms) };
  }
  const keep = new Set((await reachableOn(platforms)).map((id) => id.toHexString()));
  const reachable = await anyPushReachableIds();
  return { $nin: reachable.filter((id) => !keep.has(id.toHexString())) };
}

async function interestCondition(f: TableFilterInput): Promise<IdCondition | undefined> {
  const raw = f.op === 'in' ? (f.values ?? []) : [f.value];
  const ids = raw.filter((v): v is string => !!v && Types.ObjectId.isValid(v));
  if (ids.length === 0) return undefined;
  // The cast corrects a wrong library inference, not a real type change:
  // InferSchemaType resolves distinct()'s element type from the timestamps
  // rather than the ref, so it claims Date[] for what is always ObjectId[].
  const users = (await UserInterestModel.distinct('user_id', {
    interest_category_id: { $in: ids.map((id) => new Types.ObjectId(id)) },
  })) as unknown as Types.ObjectId[];
  return { $in: users };
}

type IdCondition = { $in?: Types.ObjectId[]; $nin?: Types.ObjectId[] };

const byId = (ids: IdCondition | undefined): Filter | undefined => ids && { _id: ids };

const ageFilter: Condition = (f) => {
  const { min, max } = ageBounds(f);
  const range = dobRange(min, max);
  return range && { 'profile.dob': range };
};

const whatsappFilter: Condition = (f) => {
  if (f.op === 'is_true') return { 'communication.whatsapp.verified_at': { $ne: null } };
  return f.op === 'is_false' ? { 'communication.whatsapp.verified_at': null } : undefined;
};

const pushFilter: Condition = async (f) => {
  const raw = f.op === 'in' ? (f.values ?? []) : [f.value];
  const values = raw.filter((v): v is string => !!v);
  return values.length > 0 ? byId(await pushCondition(values)) : undefined;
};

const interestFilter: Condition = async (f) => byId(await interestCondition(f));
const bookingFilter: Condition = async (f) => byId(await bookingCondition(f));

/** Fields this service resolves itself; stripped before the engine sees them. */
const TRANSLATED: Readonly<Record<string, Condition>> = {
  age: ageFilter,
  whatsapp: whatsappFilter,
  push_platform: pushFilter,
  interest_category: interestFilter,
  ...Object.fromEntries([...BOOKING_FIELDS].map((field) => [field, bookingFilter])),
  ...ACCOUNT_CONDITIONS,
};
const isTranslated = (f: TableFilterInput): boolean => Object.hasOwn(TRANSLATED, f.field);

/**
 * Turn the translated filters into one fragment and return the remaining
 * filters for the shared engine.
 *
 * The fragments stand beside each other under one `$and`, never merged into one
 * object: several of them name ids, and a second `_id` would silently replace
 * the first and widen a two-axis segment back to one axis.
 */
async function translate(input?: TableQueryInput | null) {
  const all = input?.filters ?? [];
  const found = await inSequence(all.filter(isTranslated), async (f) => await TRANSLATED[f.field](f));
  const parts = found.filter((part) => part !== undefined);
  const base = parts.length > 0 ? allOf(parts) : EVERYTHING;
  const passthrough = all.filter((f) => !isTranslated(f));
  return { base, query: { ...input, ...ageSort(input), filters: passthrough } };
}

/** Age is not stored — it orders as the birthdate, reversed: the youngest have the latest dob. */
function ageSort(input?: TableQueryInput | null): Pick<TableQueryInput, 'sort_by' | 'sort_dir'> {
  if (input?.sort_by !== 'age') return {};
  return { sort_by: 'dob', sort_dir: input.sort_dir === 'asc' ? 'desc' : 'asc' };
}

/** Whole years between a birthdate and today, or null when unknown. Exported
 * so the row mapping is unit-testable without shaping Mongo documents. */
export const yearsSince = (dob?: Date | null): number | null => {
  if (!dob) return null;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const monthDelta = now.getMonth() - dob.getMonth();
  if (monthDelta < 0 || (monthDelta === 0 && now.getDate() < dob.getDate())) age -= 1;
  return age >= 0 ? age : null;
};

const iso = (d?: Date | null) => (d ? d.toISOString() : null);

/** The slim audience row — no payout config, no postal address, no birthdate.
 * The optional chaining is not paranoia: accounts predating the communication
 * subdoc, and Google signups with no phone, really do arrive without them. */
export const toAudienceRow = (u: any) => ({
  id: String(u._id),
  full_name: [u.profile?.first_name, u.profile?.last_name].filter(Boolean).join(' '),
  email: u.auth?.email ?? null,
  phone: u.auth?.phone?.number ?? null,
  age: yearsSince(u.profile?.dob),
  city: u.profile?.city ?? null,
  state: u.profile?.state ?? null,
  zone: u.profile?.zone ?? null,
  pincode: u.profile?.pincode ?? null,
  country: u.profile?.country ?? null,
  locale: u.profile?.locale ?? null,
  status: u.metadata?.status ?? null,
  roles: u.metadata?.role_keys ?? [],
  email_verified: !!u.auth?.is_email_verified,
  phone_verified: !!u.auth?.phone?.is_verified,
  whatsapp_reachable: !!u.communication?.whatsapp?.verified_at,
  last_login_provider: u.auth?.last_login_provider ?? null,
  last_login_at: iso(u.auth?.last_login_at),
  created_at: iso(u.metadata?.created_at),
});

/** Push platforms per user id, for the rows on the current page only. */
async function pushPlatformsFor(ids: string[]): Promise<Map<string, string[]>> {
  const objectIds = ids.map((id) => new Types.ObjectId(id));
  const [native, web] = await Promise.all([
    ExpoPushTokenModel.find({ user_id: { $in: objectIds } }).select('user_id platform'),
    PushSubscriptionModel.find({ user_id: { $in: objectIds } }).select('user_id'),
  ]);
  const byUser = new Map<string, Set<string>>();
  const add = (userId: Types.ObjectId, platform: string) => {
    const key = userId.toHexString();
    const set = byUser.get(key) ?? new Set<string>();
    set.add(platform);
    byUser.set(key, set);
  };
  for (const t of native) add(t.user_id, (t.platform ?? 'unknown').toUpperCase());
  for (const s of web) add(s.user_id, 'WEB');
  return new Map([...byUser].map(([k, v]) => [k, [...v].sort((a, b) => a.localeCompare(b))]));
}

/**
 * Soft-deleted accounts are never an audience — a campaign must not reach a
 * closed account. usersTable does not do this; here it is not optional. It is
 * held apart from the criteria so it can stay an AND across the union below:
 * adding somebody by hand must never put a closed account back in a send list.
 */
const NOT_DELETED: Filter = { 'metadata.deleted_at': null };

/** The removed-by-hand people as a filter fragment, or nothing when a list has
 * removed nobody — an empty `$nin` is a clause every read would carry for no
 * reason. */
const exclusion = (excludedIds?: Types.ObjectId[] | null): Filter =>
  excludedIds?.length ? { _id: { $nin: excludedIds } } : {};

/**
 * The Mongo filter a saved list describes right now.
 *
 * `manualIds` are the people a marketer added to the list by hand. They are
 * UNIONed with the criteria, never intersected — somebody added by hand is in
 * the list whether or not they match the filters, which is the entire reason
 * for adding them. With no criteria at all the list is already everybody, so
 * the union is skipped rather than written as a redundant `$or`.
 *
 * `excludedIds` are the people taken out by hand. They are subtracted from the
 * WHOLE union rather than from either half, so a removal holds whether the
 * person was hand-picked or matched the criteria — and keeps holding as the
 * criteria re-run. It sits beside NOT_DELETED for the same reason: both are
 * "who is eligible at all", and both must survive the `$or`.
 */
export async function audienceFilter(
  input?: TableQueryInput | null,
  manualIds?: Types.ObjectId[] | null,
  excludedIds?: Types.ObjectId[] | null
): Promise<Filter> {
  const { base, query } = await translate(input);
  const criteria = combineFilters(base, buildTableFilter(query, AUDIENCE_TABLE_CONFIG));
  const eligible = combineFilters(NOT_DELETED, exclusion(excludedIds));
  if (!manualIds?.length || Object.keys(criteria).length === 0) {
    return combineFilters(eligible, criteria);
  }
  return combineFilters(eligible, { $or: [criteria, { _id: { $in: manualIds } }] });
}

/** Exactly these accounts, minus anybody removed by hand or since closed — what a
 * list that stores its members holds. */
export function storedAudienceFilter(ids: Types.ObjectId[], excludedIds?: Types.ObjectId[] | null): Filter {
  return combineFilters(combineFilters(NOT_DELETED, exclusion(excludedIds)), { _id: { $in: ids } });
}

/** How many accounts a membership filter holds. */
export const countMembers = (membership: Filter): Promise<number> => UserModel.countDocuments(membership).exec();

/** The accounts a membership filter holds. */
export async function memberIdsOf(membership: Filter): Promise<Types.ObjectId[]> {
  const users = await UserModel.find(membership).select('_id').lean<{ _id: Types.ObjectId }[]>();
  return users.map((user) => user._id);
}

/**
 * Whether ONE person matches a saved list's criteria right now.
 *
 * The app-open popup asks this on every launch. Expanding the segment and
 * testing membership in memory would read every matching user to answer a
 * question about one of them, so the user's own id is pushed into the same
 * filter and Mongo answers it from the index.
 */
export async function audienceMatchesUser(
  input: TableQueryInput | null | undefined,
  userId: string,
  manualIds?: Types.ObjectId[] | null,
  excludedIds?: Types.ObjectId[] | null
): Promise<boolean> {
  if (!Types.ObjectId.isValid(userId)) return false;
  const filter = await audienceFilter(input, manualIds, excludedIds);
  const match = await UserModel.exists({ $and: [filter, { _id: new Types.ObjectId(userId) }] });
  return !!match;
}

/**
 * The complement of a list's membership: everybody the list does NOT hold.
 *
 * This is what the Add-user picker offers, and it is derived from the very
 * filter that decides membership rather than re-stated — a second definition of
 * "already in the list" is how a picker starts offering people it should not.
 * `$nor` negates the whole membership filter, including its NOT_DELETED half,
 * so closed accounts come back out as "not members"; the AND puts them back.
 */
export function notInAudience(membership: Filter): Filter {
  return combineFilters(NOT_DELETED, { $nor: [membership] });
}

/**
 * One page of audience rows. `membership` is who is eligible at all — the whole
 * audience, or one saved list's members; `input` is the table's own search,
 * sort and paging. Both the directory and a list's detail page render through
 * here, so the row shape and the push-platform lookup exist once.
 */
export async function audienceTablePage(membership: Filter, input?: TableQueryInput | null) {
  const { base, query } = await translate(input);
  const { docs, total, page, page_size } = await runTableQuery<any>(
    UserModel,
    combineFilters(membership, base),
    query,
    AUDIENCE_TABLE_CONFIG
  );
  const rows = docs.map(toAudienceRow);
  const platforms = await pushPlatformsFor(rows.map((r) => r.id));
  return {
    rows: rows.map((r) => ({ ...r, push_platforms: platforms.get(r.id) ?? [] })),
    total,
    page,
    page_size,
  };
}

export const audienceService = {
  /** Dropdown values for the filters whose options are data, not a fixed list.
   * Both are derived from what the audience actually contains — an option that
   * can only ever return zero rows is noise in a segment builder. */
  async filterOptions() {
    const [interestIds, roles] = await Promise.all([
      UserInterestModel.distinct('interest_category_id'),
      UserModel.distinct('metadata.role_keys', { 'metadata.deleted_at': null }),
    ]);
    const cats =
      interestIds.length > 0
        ? await CategoryModel.find({ _id: { $in: interestIds } })
            .select('name')
            .sort({ name: 1 })
        : [];
    return {
      interests: cats.map((c: any) => ({ id: String(c._id), name: c.name })),
      // Same wrong distinct() inference as above — role_keys is always string[].
      roles: (roles as unknown as string[]).slice().sort((a, b) => a.localeCompare(b)),
    };
  },

  async table(input?: TableQueryInput | null) {
    return audienceTablePage(NOT_DELETED, input);
  },
};

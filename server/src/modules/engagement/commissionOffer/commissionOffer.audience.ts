/**
 * Who a campaign can be given to: approved hosts and approved venues, found by
 * name, by group, or through one of Marketing's saved audience lists.
 *
 * Every id a console sends is resolved here against the hosts and venues that
 * really exist — a person who is no host, or a venue that is not approved, is
 * never added whatever was sent.
 */
import { Types } from 'mongoose';
import { HostModel } from '@modules/venues/host/host.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { UserModel } from '@modules/access/user/user.model';
import { audienceListService } from '@modules/crm/marketing/audienceList.service';
import { escapedSearchRegex } from '@utils/table-query';
import { USER_SEARCH_MIN_LENGTH, userSearchFilter } from '@utils/user-search';
import { badOffer } from './commissionOffer.validator';
import { CommissionOfferMemberModel } from './commissionOffer.model';
import type { BeneficiaryKind } from './commissionOffer.rules';

export const OFFER_GROUPS = ['ALL_HOSTS', 'NEW_HOSTS', 'EXISTING_HOSTS', 'ALL_VENUES'] as const;
export type OfferGroup = (typeof OFFER_GROUPS)[number];

/** Candidates a search answers with. */
const SEARCH_LIMIT = 20;

/** One host or venue as a member of a campaign. */
export interface OfferTarget {
  kind: BeneficiaryKind;
  user_id: Types.ObjectId;
  venue_id: Types.ObjectId | null;
}

export interface AddMembersInput {
  host_user_ids?: readonly string[] | null;
  venue_ids?: readonly string[] | null;
  groups?: readonly string[] | null;
  audience_list_ids?: readonly string[] | null;
}

const NOT_DELETED = { 'metadata.deleted_at': null };
const VENUE_OPEN = { status: 'APPROVED', is_active: true };

const toIds = (ids: readonly unknown[] | null | undefined): Types.ObjectId[] =>
  [...new Set((ids ?? []).map(String))].filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id));

/** The accounts that may host: the HOST role, less the hosts switched off. Null `among` = everybody. */
async function hostUserIds(among: readonly Types.ObjectId[] | null): Promise<Types.ObjectId[]> {
  const off = await HostModel.find({ is_active: false }).distinct('user_id');
  const users = await UserModel.find({
    ...NOT_DELETED,
    'metadata.role_keys': 'HOST',
    _id: { ...(among ? { $in: among } : {}), $nin: off },
  })
    .select('_id')
    .lean();
  return users.map((user) => user._id as Types.ObjectId);
}

/** Accounts that have hosted at least one pod, cancelled ones included. */
const everHosted = (): Promise<unknown[]> => PodModel.distinct('pod_hosts_id').setOptions({ includeDeleted: true }).exec();

const hostTarget = (user_id: Types.ObjectId): OfferTarget => ({ kind: 'HOST', user_id, venue_id: null });

/** The approved venues matching a filter, each with the owner it is told through. */
async function venueTargets(filter: Record<string, unknown>): Promise<OfferTarget[]> {
  const venues = await VenueModel.find({ ...VENUE_OPEN, ...filter }).select('_id owner_user_id').lean();
  return venues.map((venue) => ({
    kind: 'VENUE' as const,
    user_id: venue.owner_user_id as Types.ObjectId,
    venue_id: venue._id as Types.ObjectId,
  }));
}

async function groupTargets(group: OfferGroup): Promise<OfferTarget[]> {
  if (group === 'ALL_VENUES') return venueTargets({});
  const hosts = await hostUserIds(null);
  if (group === 'ALL_HOSTS') return hosts.map(hostTarget);
  const hosted = new Set((await everHosted()).map(String));
  const wanted = group === 'EXISTING_HOSTS';
  return hosts.filter((id) => hosted.has(String(id)) === wanted).map(hostTarget);
}

/** A saved Marketing list: its hosts, and the venues its members own. */
async function listTargets(listId: string): Promise<OfferTarget[]> {
  const members = (await audienceListService.memberIds(listId)) as Types.ObjectId[];
  if (members.length === 0) return [];
  const [hosts, venues] = await Promise.all([hostUserIds(members), venueTargets({ owner_user_id: { $in: members } })]);
  return [...hosts.map(hostTarget), ...venues];
}

function assertGroups(groups: readonly string[]): asserts groups is OfferGroup[] {
  for (const group of groups) {
    if (!(OFFER_GROUPS as readonly string[]).includes(group)) badOffer('Unknown group', 'groups');
  }
}

/** One beneficiary: a host, or one venue of an owner. */
export const targetKey = (target: Pick<OfferTarget, 'kind' | 'user_id' | 'venue_id'>) => `${target.kind}:${String(target.user_id)}:${String(target.venue_id ?? '')}`;

/** Everybody an add names, each once. */
export async function resolveTargets(input: AddMembersInput): Promise<OfferTarget[]> {
  const groups = [...new Set(input.groups ?? [])];
  assertGroups(groups);
  const lists = [...new Set(input.audience_list_ids ?? [])];
  const hostIds = toIds(input.host_user_ids);
  const venueIds = toIds(input.venue_ids);
  if (groups.length + lists.length + hostIds.length + venueIds.length === 0) {
    badOffer('Choose the hosts, venues or groups to add');
  }
  const found = await Promise.all([
    hostIds.length > 0 ? hostUserIds(hostIds).then((ids) => ids.map(hostTarget)) : [],
    venueIds.length > 0 ? venueTargets({ _id: { $in: venueIds } }) : [],
    ...groups.map(groupTargets),
    ...lists.map(listTargets),
  ]);
  const unique = new Map<string, OfferTarget>();
  for (const target of found.flat()) unique.set(targetKey(target), target);
  return [...unique.values()];
}

/** What each ready-made group holds right now, and Marketing's saved lists. */
export async function offerGroups() {
  const [allHosts, hosted, venues, lists] = await Promise.all([
    hostUserIds(null),
    everHosted(),
    VenueModel.countDocuments(VENUE_OPEN),
    audienceListService.list(),
  ]);
  const hostedIds = new Set(hosted.map(String));
  const existing = allHosts.filter((id) => hostedIds.has(String(id))).length;
  return {
    groups: [
      { group: 'ALL_HOSTS', count: allHosts.length },
      { group: 'NEW_HOSTS', count: allHosts.length - existing },
      { group: 'EXISTING_HOSTS', count: existing },
      { group: 'ALL_VENUES', count: venues },
    ],
    audience_lists: lists.map((list: { id: string; name: string; member_count: number }) => ({
      id: list.id,
      name: list.name,
      count: list.member_count,
    })),
  };
}

/** Members of this campaign already, so a picker can say so. */
async function addedKeys(offerId: string | null | undefined, kind: BeneficiaryKind): Promise<Set<string>> {
  if (!offerId || !Types.ObjectId.isValid(offerId)) return new Set();
  const rows = await CommissionOfferMemberModel.find({ offer_id: offerId, kind, status: 'ACTIVE' }).select('user_id venue_id').lean();
  return new Set(rows.map((row) => String(kind === 'HOST' ? row.user_id : row.venue_id)));
}

/** Hosts an admin may add, by name, email or phone. Nothing for a term too short to mean anybody. */
export async function searchHosts(term: string, offerId?: string | null) {
  const filter = userSearchFilter(term);
  if (!filter) return [];
  const off = await HostModel.find({ is_active: false }).distinct('user_id');
  const [users, added] = await Promise.all([
    UserModel.find({ $and: [filter, { ...NOT_DELETED, 'metadata.role_keys': 'HOST', _id: { $nin: off } }] })
      .select('profile.first_name profile.last_name auth.email')
      .limit(SEARCH_LIMIT)
      .lean(),
    addedKeys(offerId, 'HOST'),
  ]);
  return users.map((user) => ({
    id: String(user._id),
    kind: 'HOST' as const,
    name: [user.profile?.first_name, user.profile?.last_name].filter(Boolean).join(' '),
    detail: user.auth?.email ?? '',
    already_added: added.has(String(user._id)),
  }));
}

/** Approved venues an admin may add, by name, id, owner or city. */
export async function searchVenues(term: string, offerId?: string | null) {
  const needle = term.trim();
  if (needle.length < USER_SEARCH_MIN_LENGTH) return [];
  const rx = escapedSearchRegex(needle);
  const [venues, added] = await Promise.all([
    VenueModel.find({ ...VENUE_OPEN, $or: [{ venue_name: rx }, { venue_no: rx }, { owner_name: rx }, { city: rx }] })
      .select('venue_name city owner_name')
      .limit(SEARCH_LIMIT)
      .lean(),
    addedKeys(offerId, 'VENUE'),
  ]);
  return venues.map((venue) => ({
    id: String(venue._id),
    kind: 'VENUE' as const,
    name: venue.venue_name,
    detail: [venue.city, venue.owner_name].filter(Boolean).join(' · '),
    already_added: added.has(String(venue._id)),
  }));
}

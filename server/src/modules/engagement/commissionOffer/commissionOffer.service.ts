/**
 * Loyalty > Commission Offers: the campaigns, who they were given to and which
 * pods used them.
 */
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { escapedSearchRegex, runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { loadUserMap, userNameOrDeleted } from '@utils/admin-ledger';
import { userSearchFilter } from '@utils/user-search';
import { UserModel } from '@modules/access/user/user.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { logs } from '@observability/log';
import {
  CommissionOfferMemberModel,
  CommissionOfferModel,
  CommissionOfferUsageModel,
  type ICommissionOffer,
  type ICommissionOfferMember,
  type ICommissionOfferUsage,
} from './commissionOffer.model';
import { offerState, type CommissionOfferStatus } from './commissionOffer.rules';
import { assertEditable, assertStatusMove, badOffer, cleanOffer, type CommissionOfferInput } from './commissionOffer.validator';
import { resolveTargets, type AddMembersInput, type OfferTarget } from './commissionOffer.audience';
import { dispatchInBackground } from './commissionOffer.notify';
import { toLiveOffer } from './commissionOffer.live';

const OFFER_TABLE: TableEntityConfig = {
  searchFields: ['name', 'description'],
  sortFields: {
    name: 'name',
    status: 'status',
    discount_pct: 'discount_pct',
    pods_per_member: 'pods_per_member',
    starts_at: 'starts_at',
    ends_at: 'ends_at',
    created_at: 'created_at',
  },
  filterFields: {
    name: { type: 'string' },
    status: { type: 'enum' },
    discount_pct: { type: 'number' },
    pods_per_member: { type: 'number' },
    starts_at: { type: 'date' },
    ends_at: { type: 'date' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

const MEMBER_TABLE: TableEntityConfig = {
  searchFields: [],
  sortFields: { kind: 'kind', pods_used: 'pods_used', added_at: 'added_at', status: 'status' },
  filterFields: {
    kind: { type: 'enum' },
    status: { type: 'enum' },
    pods_used: { type: 'number' },
    email_state: { type: 'enum' },
    whatsapp_state: { type: 'enum' },
    added_at: { type: 'date' },
  },
  defaultSort: { added_at: -1 },
};

const USAGE_TABLE: TableEntityConfig = {
  searchFields: ['pod_title'],
  sortFields: {
    pod_title: 'pod_title',
    status: 'status',
    discount_pct: 'discount_pct',
    reserved_at: 'reserved_at',
    settled_at: 'settled_at',
    pod_revenue: 'pod_revenue',
    waived_duncit: 'waived_duncit',
  },
  filterFields: {
    pod_title: { type: 'string' },
    kind: { type: 'enum' },
    status: { type: 'enum' },
    discount_pct: { type: 'number' },
    reserved_at: { type: 'date' },
    settled_at: { type: 'date' },
    pod_revenue: { type: 'number' },
    waived_duncit: { type: 'number' },
  },
  defaultSort: { reserved_at: -1 },
};

/** People or venues one search term may stand for. */
const NAMED_LIMIT = 200;

const iso = (date: Date | null | undefined): string | null => date?.toISOString() ?? null;

function notFound(): never {
  throw new GraphQLError('Commission offer not found', { extensions: { code: 'NOT_FOUND' } });
}

async function loadOffer(id: string): Promise<ICommissionOffer> {
  if (!Types.ObjectId.isValid(id)) badOffer('Choose a commission offer');
  return (await CommissionOfferModel.findById(id)) ?? notFound();
}

interface OfferCounts {
  members: number;
  members_used: number;
  pods: number;
  waived: number;
}

/** Members, and the pods they used it on, per campaign. */
async function countsFor(ids: readonly Types.ObjectId[]): Promise<Map<string, OfferCounts>> {
  const [members, usage] = await Promise.all([
    CommissionOfferMemberModel.aggregate<{ _id: Types.ObjectId; members: number; used: number }>([
      { $match: { offer_id: { $in: ids }, status: 'ACTIVE' } },
      { $group: { _id: '$offer_id', members: { $sum: 1 }, used: { $sum: { $cond: [{ $gt: ['$pods_used', 0] }, 1, 0] } } } },
    ]),
    CommissionOfferUsageModel.aggregate<{ _id: Types.ObjectId; pods: number; waived: number }>([
      { $match: { offer_id: { $in: ids }, live: true } },
      { $group: { _id: '$offer_id', pods: { $sum: 1 }, waived: { $sum: '$waived_duncit' } } },
    ]),
  ]);
  const usageOf = new Map(usage.map((row) => [String(row._id), row]));
  const memberOf = new Map(members.map((row) => [String(row._id), row]));
  return new Map(
    ids.map((id) => {
      const key = String(id);
      return [
        key,
        {
          members: memberOf.get(key)?.members ?? 0,
          members_used: memberOf.get(key)?.used ?? 0,
          pods: usageOf.get(key)?.pods ?? 0,
          waived: Math.round((usageOf.get(key)?.waived ?? 0) * 100) / 100,
        },
      ];
    })
  );
}

const NO_COUNTS: OfferCounts = { members: 0, members_used: 0, pods: 0, waived: 0 };

function offerPub(doc: ICommissionOffer, counts: OfferCounts = NO_COUNTS) {
  return {
    id: String(doc._id),
    name: doc.name,
    description: doc.description ?? '',
    status: doc.status,
    state: offerState(doc),
    discount_pct: doc.discount_pct,
    components: [...doc.components],
    pods_per_member: doc.pods_per_member,
    starts_at: doc.starts_at.toISOString(),
    ends_at: doc.ends_at.toISOString(),
    notify_email: doc.notify_email,
    notify_whatsapp: doc.notify_whatsapp,
    published_at: iso(doc.published_at),
    members_count: counts.members,
    members_used_count: counts.members_used,
    pods_count: counts.pods,
    waived_total: counts.waived,
    created_at: doc.created_at.toISOString(),
    updated_at: doc.updated_at.toISOString(),
  };
}

async function offerWithCounts(doc: ICommissionOffer) {
  const counts = await countsFor([doc._id as Types.ObjectId]);
  return offerPub(doc, counts.get(String(doc._id)));
}

async function venueNameMap(ids: readonly (Types.ObjectId | null | undefined)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter(Boolean).map(String))];
  if (unique.length === 0) return new Map();
  const venues = await VenueModel.find({ _id: { $in: unique } }).select('venue_name').lean();
  return new Map(venues.map((venue) => [String(venue._id), venue.venue_name ?? '']));
}

/** What a search term names: people and venues, as filters on a row that only holds their ids. */
async function namedBy(search: string | null | undefined): Promise<Record<string, unknown>[] | null> {
  const people = userSearchFilter(search);
  if (!people || !search) return null;
  const [users, venues] = await Promise.all([
    UserModel.find(people).limit(NAMED_LIMIT).distinct('_id'),
    VenueModel.find({ venue_name: escapedSearchRegex(search) }).limit(NAMED_LIMIT).distinct('_id'),
  ]);
  return [{ user_id: { $in: users } }, { venue_id: { $in: venues } }];
}

/** Add or reopen members, in batches a campaign for every host fits in. */
const ADD_BATCH = 500;

async function upsertMembers(offerId: Types.ObjectId, targets: readonly OfferTarget[], actorId: string): Promise<number> {
  let added = 0;
  const now = new Date();
  for (let i = 0; i < targets.length; i += ADD_BATCH) {
    const batch = targets.slice(i, i + ADD_BATCH);
    // eslint-disable-next-line no-await-in-loop -- one bounded write at a time
    const result = await CommissionOfferMemberModel.bulkWrite(
      batch.flatMap((target) => {
        const key = { offer_id: offerId, kind: target.kind, user_id: target.user_id, venue_id: target.venue_id };
        return [
          // Somebody taken off earlier comes back with what they had already used.
          { updateOne: { filter: { ...key, status: 'REMOVED' }, update: { $set: { status: 'ACTIVE', removed_at: null } } } },
          {
            updateOne: {
              filter: key,
              update: { $setOnInsert: { added_by: new Types.ObjectId(actorId), added_at: now, created_at: now, updated_at: now } },
              upsert: true,
              // A row that is already there must not count as changed by this.
              timestamps: false,
            },
          },
        ];
      }),
      { ordered: true }
    );
    added += (result.upsertedCount ?? 0) + (result.modifiedCount ?? 0);
  }
  return added;
}

export const commissionOfferService = {
  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<ICommissionOffer>(CommissionOfferModel, {}, input, OFFER_TABLE);
    const counts = await countsFor(docs.map((doc) => doc._id as Types.ObjectId));
    return { rows: docs.map((doc) => offerPub(doc, counts.get(String(doc._id)))), total, page, page_size };
  },

  async byId(id: string) {
    return offerWithCounts(await loadOffer(id));
  },

  async create(input: CommissionOfferInput, actorId: string) {
    const doc = await CommissionOfferModel.create({
      ...cleanOffer(input),
      status: 'DRAFT',
      created_by: new Types.ObjectId(actorId),
      updated_by: new Types.ObjectId(actorId),
    });
    return offerPub(doc);
  },

  async update(id: string, input: CommissionOfferInput, actorId: string) {
    const doc = await loadOffer(id);
    const next = cleanOffer(input);
    assertEditable(doc, next);
    doc.set({ ...next, updated_by: new Types.ObjectId(actorId) });
    await doc.save();
    return offerWithCounts(doc);
  },

  /** Publish, pause, resume or end. Publishing tells every member on the list. */
  async setStatus(id: string, status: CommissionOfferStatus, actorId: string) {
    const doc = await loadOffer(id);
    assertStatusMove(doc.status, status, doc.ends_at);
    const moved = await CommissionOfferModel.findOneAndUpdate(
      { _id: doc._id, status: doc.status },
      {
        $set: {
          status,
          updated_by: new Types.ObjectId(actorId),
          ...(status === 'ACTIVE' && !doc.published_at ? { published_at: new Date() } : {}),
        },
      },
      { new: true }
    );
    if (!moved) {
      throw new GraphQLError('Somebody else just changed this offer. Reload it and try again.', { extensions: { code: 'CONFLICT' } });
    }
    logs.server.info('commissionOffer', 'setStatus', { offer_id: id, from: doc.status, to: status, actor_id: actorId });
    if (status === 'ACTIVE') dispatchInBackground(moved._id as Types.ObjectId);
    return offerWithCounts(moved);
  },

  /** A draft nobody was told about goes, with the list of who it was for. */
  async remove(id: string) {
    const doc = await loadOffer(id);
    if (doc.status !== 'DRAFT') badOffer('Only a draft can be deleted. End this offer instead.');
    const gone = await CommissionOfferModel.deleteOne({ _id: doc._id, status: 'DRAFT' });
    if (gone.deletedCount !== 1) badOffer('Only a draft can be deleted. End this offer instead.');
    await CommissionOfferMemberModel.deleteMany({ offer_id: doc._id });
    return true;
  },

  /** Give the campaign to more hosts and venues — at any time until it ends. */
  async addMembers(id: string, input: AddMembersInput, actorId: string) {
    const doc = await loadOffer(id);
    if (offerState(doc) === 'ENDED') badOffer('This offer has ended. Nobody can be added to it.');
    const targets = await resolveTargets(input);
    const added = await upsertMembers(doc._id as Types.ObjectId, targets, actorId);
    logs.server.info('commissionOffer', 'addMembers', { offer_id: id, matched: targets.length, added, actor_id: actorId });
    if (doc.status === 'ACTIVE' && added > 0) dispatchInBackground(doc._id as Types.ObjectId);
    return { offer: await offerWithCounts(doc), matched: targets.length, added };
  },

  /** Take a member off. Pods they already created with it keep it. */
  async removeMember(memberId: string) {
    const member = await loadMember(memberId);
    await CommissionOfferMemberModel.updateOne({ _id: member._id }, { $set: { status: 'REMOVED', removed_at: new Date() } });
    return true;
  },

  /** Send a member whatever did not reach them, once more. */
  async resendMessages(memberId: string) {
    const member = await loadMember(memberId);
    const offer = await loadOffer(String(member.offer_id));
    if (offer.status !== 'ACTIVE' || member.status !== 'ACTIVE') badOffer('Publish the offer before messaging its members');
    const retry = (state: string) => (state === 'SENT' ? state : 'PENDING');
    await CommissionOfferMemberModel.updateOne(
      { _id: member._id },
      {
        $set: {
          email_state: retry(member.email_state),
          whatsapp_state: retry(member.whatsapp_state),
          in_app_state: retry(member.in_app_state),
          message_claimed_at: null,
          messaged_at: null,
          message_attempts: 0,
          message_error: '',
        },
      }
    );
    dispatchInBackground(offer._id as Types.ObjectId);
    return true;
  },

  async membersTable(offerId: string, input?: TableQueryInput | null) {
    const offer = await loadOffer(offerId);
    const named = await namedBy(input?.search);
    const { docs, total, page, page_size } = await runTableQuery<ICommissionOfferMember>(
      CommissionOfferMemberModel,
      { offer_id: offer._id, ...(named ? { $or: named } : {}) },
      input,
      MEMBER_TABLE
    );
    const [users, venues] = await Promise.all([
      loadUserMap(docs.map((d) => String(d.user_id))),
      venueNameMap(docs.map((d) => d.venue_id)),
    ]);
    const rows = docs.map((d) => {
      const user = users.get(String(d.user_id));
      return {
        id: String(d._id),
        kind: d.kind,
        user_id: String(d.user_id),
        name: userNameOrDeleted(user, d.user_id),
        email: user?.email ?? '',
        venue_id: d.venue_id ? String(d.venue_id) : null,
        venue_name: d.venue_id ? (venues.get(String(d.venue_id)) ?? '') : '',
        status: d.status,
        pods_used: d.pods_used,
        pods_limit: offer.pods_per_member,
        email_state: d.email_state,
        whatsapp_state: d.whatsapp_state,
        in_app_state: d.in_app_state,
        message_error: d.message_error ?? '',
        messaged_at: iso(d.messaged_at),
        added_at: d.added_at.toISOString(),
      };
    });
    return { rows, total, page, page_size };
  },

  async usagesTable(offerId: string | null | undefined, input?: TableQueryInput | null) {
    const base = offerId ? { offer_id: (await loadOffer(offerId))._id } : {};
    const { docs, total, page, page_size } = await runTableQuery<ICommissionOfferUsage>(CommissionOfferUsageModel, base, input, USAGE_TABLE, {
      searchAlso: (await namedBy(input?.search)) ?? [],
    });
    const [users, venues, offers] = await Promise.all([
      loadUserMap(docs.map((d) => String(d.user_id))),
      venueNameMap(docs.map((d) => d.venue_id)),
      CommissionOfferModel.find({ _id: { $in: docs.map((d) => d.offer_id) } }).select('name').lean(),
    ]);
    const nameOf = new Map(offers.map((offer) => [String(offer._id), offer.name]));
    const rows = docs.map((d) => ({
      id: String(d._id),
      offer_id: String(d.offer_id),
      offer_name: nameOf.get(String(d.offer_id)) ?? '',
      kind: d.kind,
      user_id: String(d.user_id),
      name: userNameOrDeleted(users.get(String(d.user_id)), d.user_id),
      venue_name: d.venue_id ? (venues.get(String(d.venue_id)) ?? '') : '',
      pod_id: String(d.pod_id),
      pod_title: d.pod_title,
      discount_pct: d.discount_pct,
      components: [...d.components],
      status: d.status,
      reserved_at: d.reserved_at.toISOString(),
      settled_at: iso(d.settled_at),
      release_reason: d.release_reason ?? '',
      pod_revenue: d.pod_revenue,
      host_receives: d.host_receives,
      venue_receives: d.venue_receives,
      waived_platform_fee: d.waived_platform_fee,
      waived_host_commission: d.waived_host_commission,
      waived_venue_commission: d.waived_venue_commission,
      waived_club_admin: d.waived_club_admin,
      waived_duncit: d.waived_duncit,
    }));
    return { rows, total, page, page_size };
  },

  /** The offers the signed-in host or venue owner holds, running or about to, with a pod left. */
  async mine(userId: string) {
    if (!Types.ObjectId.isValid(userId)) return [];
    const members = await CommissionOfferMemberModel.find({ user_id: userId, status: 'ACTIVE' }).lean<ICommissionOfferMember[]>();
    if (members.length === 0) return [];
    const [offers, venues] = await Promise.all([
      CommissionOfferModel.find({
        _id: { $in: members.map((m) => m.offer_id) },
        status: 'ACTIVE',
        ends_at: { $gte: new Date() },
      }).lean<ICommissionOffer[]>(),
      venueNameMap(members.map((m) => m.venue_id)),
    ]);
    const offerOf = new Map(offers.map((offer) => [String(offer._id), offer]));
    return members.flatMap((member) => {
      const offer = offerOf.get(String(member.offer_id));
      if (!offer || member.pods_used >= offer.pods_per_member) return [];
      const live = toLiveOffer(offer, member);
      return [
        {
          ...live,
          id: live.member_id,
          state: offerState(offer),
          venue_name: live.venue_id ? (venues.get(live.venue_id) ?? '') : '',
          pods_left: Math.max(0, live.pods_limit - live.pods_used),
          starts_at: offer.starts_at.toISOString(),
          ends_at: offer.ends_at.toISOString(),
        },
      ];
    });
  },
};

async function loadMember(id: string): Promise<ICommissionOfferMember> {
  if (!Types.ObjectId.isValid(id)) badOffer('Choose a member of this offer');
  const member = await CommissionOfferMemberModel.findById(id);
  if (!member) throw new GraphQLError('Member not found', { extensions: { code: 'NOT_FOUND' } });
  return member;
}

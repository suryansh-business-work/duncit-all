import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { requireAuth } from '@middleware/rbac';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { PodModel } from '@modules/pods/pod/pod.model';
import { TicketModel } from '@modules/pods/ticket/ticket.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { isDuplicateKey, iso, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { venueFoodRating } from '@modules/venues/venueFood/venueFood.rating';
import { logs } from '@observability/log';
import { FEEDBACK_WINDOW_DAYS, REPUTATION_LOG, REPUTATION_PAGE_PATH } from './reputation.constants';
import { categoriesFor, feedbackDedupeKey, feedbackInputSchema, opensComplaint, parseFeedback } from './reputation.feedback';
import { venueIdOf } from './reputation.access';
import { VenueFeedbackModel, type IVenueFeedback } from './venueFeedback.model';
import { VenueReputationSettingsModel } from './venueReputationSettings.model';

/**
 * Duncit's own feedback on a venue: who may give it (a person Duncit saw at
 * the venue), giving or editing it, and the public Duncit rating. Nothing
 * here reads or mixes in Google.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const fail = (code: string, message: string): never => {
  throw new GraphQLError(message, { extensions: { code } });
};

interface Eligible {
  experience: 'ATTENDANCE';
  experience_id: string;
  title: string;
  at: string;
}

async function liveVenue(venueId: string) {
  const venue = await VenueModel.findOne({ _id: venueId, is_active: true })
    .select('venue_name owner_user_id offers_food')
    .lean<{ _id: Types.ObjectId; venue_name: string; owner_user_id: Types.ObjectId; offers_food: boolean }>();
  return venue ?? fail('NOT_FOUND', 'Venue not found');
}

/** Pods at this venue, finished in the last 60 days, that the person checked in to. */
async function attendedPods(userId: string, venueId: string, now = new Date()) {
  const tickets = await TicketModel.find({ user_id: userId, status: 'CHECKED_IN' }).select('pod_id').limit(500).lean<Array<{ pod_id: Types.ObjectId }>>();
  if (!tickets.length) return [];
  return PodModel.find({
    _id: { $in: tickets.map((each) => each.pod_id) },
    venue_id: venueId,
    deleted_at: null,
    pod_date_time: { $gte: new Date(now.getTime() - FEEDBACK_WINDOW_DAYS * DAY_MS), $lte: now },
  })
    .select('pod_title pod_date_time')
    .sort({ pod_date_time: -1 })
    .limit(20)
    .lean<Array<{ _id: Types.ObjectId; pod_title: string; pod_date_time: Date }>>();
}

const feedbackPub = (row: IVenueFeedback) => ({
  id: row._id.toHexString(),
  venue_id: row.venue_id.toHexString(),
  experience: row.experience,
  experience_id: row.experience_id.toHexString(),
  overall: row.overall,
  categories: Object.entries(row.categories ?? {}).map(([category, rating]) => ({ category, rating })),
  comment: row.comment,
  tags: row.tags,
  follow_up_consent: row.follow_up_consent,
  created_at: iso(row.created_at),
  updated_at: iso(row.updated_at),
});

/** Tell the venue owner about a low rating. Never throws: the feedback is saved either way. */
async function notifyComplaint(ownerId: Types.ObjectId, venueName: string, overall: number): Promise<void> {
  try {
    await notificationService.create({
      scope: 'USER',
      target_user_ids: [ownerId.toHexString()],
      title: `${venueName}: new ${overall}-star feedback`.slice(0, 120),
      body: 'A guest rated their visit low. Open Reputation to read it and assign it.',
      link_url: REPUTATION_PAGE_PATH,
      silent: false,
    });
  } catch (error) {
    logs.server.warn(REPUTATION_LOG, 'complaint.notify', { error });
  }
}

export const venueFeedbackService = {
  /** What the signed-in person may rate at this venue, and what they already said. */
  async mine(ctx: GraphQLContext, venueIdRaw: unknown) {
    const user = requireAuth(ctx);
    const venueId = venueIdOf(venueIdRaw);
    const venue = await liveVenue(venueId);
    const [pods, given] = await Promise.all([
      attendedPods(user.id, venueId),
      VenueFeedbackModel.find({ venue_id: venueId, user_id: user.id }).sort({ created_at: -1 }).limit(50).lean<IVenueFeedback[]>(),
    ]);
    const eligible: Eligible[] = pods.map((pod) => ({
      experience: 'ATTENDANCE',
      experience_id: pod._id.toHexString(),
      title: pod.pod_title,
      at: pod.pod_date_time.toISOString(),
    }));
    return { venue_id: venueId, categories: [...categoriesFor(venue.offers_food)], eligible, given: given.map(feedbackPub) };
  },

  /** Every venue the person gave feedback on, newest first: their feedback history. */
  async history(ctx: GraphQLContext) {
    const user = requireAuth(ctx);
    const rows = await VenueFeedbackModel.find({ user_id: user.id }).sort({ created_at: -1 }).limit(100).lean<IVenueFeedback[]>();
    return rows.map(feedbackPub);
  },

  /** Give or edit feedback on one experience. A rating of 2 or less opens a complaint where the venue has that on. */
  async submit(ctx: GraphQLContext, raw: unknown) {
    const user = requireAuth(ctx);
    const venue = await liveVenue(parseInput(feedbackInputSchema, raw).venueId);
    const input = parseFeedback(raw, venue.offers_food);
    const pods = await attendedPods(user.id, input.venueId);
    if (!pods.some((pod) => pod._id.toHexString() === input.experienceId)) {
      fail('FORBIDDEN', 'You can give feedback only on a visit you checked in to in the last 60 days');
    }
    const settings = await VenueReputationSettingsModel.findOne({ venue_id: input.venueId }).select('complaints_enabled').lean<{ complaints_enabled?: boolean }>();
    const key = feedbackDedupeKey(user.id, input.experience, input.experienceId);
    const before = await VenueFeedbackModel.findOne({ dedupe_key: key }).lean<IVenueFeedback>();
    const complaint =
      opensComplaint(input.overall) && settings?.complaints_enabled !== false
        ? (before?.complaint ?? { status: 'OPEN', assignee: '', notes: [], resolved_at: null })
        : (before?.complaint ?? null);
    const set = {
      venue_id: new Types.ObjectId(input.venueId),
      user_id: new Types.ObjectId(user.id),
      experience: input.experience,
      experience_id: new Types.ObjectId(input.experienceId),
      overall: input.overall,
      categories: input.categories,
      comment: input.comment ?? '',
      tags: input.tags,
      follow_up_consent: input.followUpConsent,
      complaint,
    };
    let saved: IVenueFeedback | null;
    try {
      saved = await VenueFeedbackModel.findOneAndUpdate({ dedupe_key: key }, { $set: set, $setOnInsert: { dedupe_key: key } }, { upsert: true, new: true }).lean<IVenueFeedback>();
    } catch (error) {
      // Two taps at once: the other one saved it; read that back.
      if (!isDuplicateKey(error)) throw error;
      saved = await VenueFeedbackModel.findOne({ dedupe_key: key }).lean<IVenueFeedback>();
    }
    if (!saved) return fail('INTERNAL_SERVER_ERROR', 'Your feedback could not be saved. Try again.');
    if (complaint && !before?.complaint) await notifyComplaint(venue.owner_user_id, venue.venue_name, input.overall);
    logs.server.info(REPUTATION_LOG, 'feedback', { venueId: input.venueId, edit: !!before, low: opensComplaint(input.overall) });
    return feedbackPub(saved);
  },

  /**
   * The Duncit rating anyone may see: pod feedback and food-order ratings,
   * both first-party, weighted by count. Google's rating is never in it.
   */
  async publicSummary(venueIdRaw: unknown) {
    const venueId = venueIdOf(venueIdRaw);
    await liveVenue(venueId);
    const [agg, food, recent] = await Promise.all([
      VenueFeedbackModel.aggregate<{ _id: number; count: number }>([
        { $match: { venue_id: new Types.ObjectId(venueId), hidden: false } },
        { $group: { _id: '$overall', count: { $sum: 1 } } },
      ]),
      venueFoodRating(venueId),
      VenueFeedbackModel.find({ venue_id: venueId, hidden: false, comment: { $ne: '' } })
        .sort({ created_at: -1 })
        .limit(10)
        .select('overall comment tags created_at')
        .lean<Array<Pick<IVenueFeedback, '_id' | 'overall' | 'comment' | 'tags' | 'created_at'>>>(),
    ]);
    const distribution = [1, 2, 3, 4, 5].map((stars) => ({ stars, count: agg.find((row) => row._id === stars)?.count ?? 0 }));
    const feedbackCount = distribution.reduce((sum, row) => sum + row.count, 0);
    const feedbackSum = distribution.reduce((sum, row) => sum + row.stars * row.count, 0);
    const count = feedbackCount + food.count;
    const average = count > 0 ? Math.round(((feedbackSum + food.average * food.count) / count) * 10) / 10 : 0;
    return {
      venue_id: venueId,
      average,
      count,
      feedback_count: feedbackCount,
      food_rating_count: food.count,
      distribution,
      recent: recent.map((row) => ({ id: row._id.toHexString(), overall: row.overall, comment: row.comment, tags: row.tags, created_at: iso(row.created_at) })),
    };
  },
};

export { feedbackPub };

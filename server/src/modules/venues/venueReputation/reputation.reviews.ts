import { GraphQLError } from 'graphql';
import { z } from 'zod';
import type { GraphQLContext } from '@context';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { isDuplicateKey, iso, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { logs } from '@observability/log';
import { OBJECT_ID_HEX } from '@utils/regex';
import { draftReply, refuseUnsafe } from './reputation.ai';
import { publisherActor, reputationActor } from './reputation.access';
import { REPLY_STYLES, REPUTATION_LOG } from './reputation.constants';
import { deleteReply, getReview, listReviews, putReply, reviewBelongsTo, type GoogleReview } from './reputation.googleApi';
import { connectionOf, locationPath, venueGoogle, withGoogle } from './reputation.googleService';
import { detectLanguage, guardReply } from './reputation.policy';
import { assertVenueAi } from './reputation.service';
import { VenueReviewReplyModel, type IVenueReviewReply } from './venueReviewReply.model';

const REPLY_ID = z.string().trim().regex(OBJECT_ID_HEX, { message: 'Choose a reply' });

/**
 * Google reviews: read live, reply only after a person approves. Duncit never
 * writes a review, and a reply is checked against the reply rules on every
 * save and again just before it goes to Google.
 */

type Session = string | null | undefined;

const fail = (code: string, message: string): never => {
  throw new GraphQLError(message, { extensions: { code } });
};

const replyText = z.string().trim().min(2, { message: 'Write a reply' }).max(4000, { message: 'Keep the reply under 4000 characters' });

const replyPub = (row: IVenueReviewReply) => ({
  id: row._id.toHexString(),
  review_name: row.review_name,
  text: row.text,
  language: row.language,
  ai_drafted: row.ai_drafted,
  status: row.status,
  created_by: row.created_by,
  decided_by: row.decided_by,
  decided_at: iso(row.decided_at),
  publish_error: row.publish_error,
  created_at: iso(row.created_at),
});

/** The venue's mapped location, or a clear refusal. */
async function mappedLocation(venueId: string): Promise<string> {
  const conn = await connectionOf(venueId);
  const path = conn ? locationPath(conn) : '';
  return path || fail('FAILED_PRECONDITION', 'Choose your Google location first');
}

async function ownReview(venueId: string, reviewName: unknown): Promise<string> {
  const name = parseInput(z.string({ error: 'Choose a review' }).trim(), reviewName);
  if (!reviewBelongsTo(name, await mappedLocation(venueId))) fail('FORBIDDEN', 'That review is not on your Google location');
  return name;
}

export const venueGoogleReviews = {
  /** One page of reviews, live from Google; the aggregate rating Google reports is kept with its date. */
  async list(ctx: GraphQLContext, venueIdRaw: unknown, args: { page_token?: string | null; unanswered_only?: boolean | null; rating?: number | null }, session: Session) {
    const actor = await reputationActor(ctx, venueIdRaw, session);
    const path = await mappedLocation(actor.venueId);
    const page = await withGoogle(actor.venueId, (token) => listReviews(token, path, args.page_token));
    await venueGoogle.recordMetrics(actor.venueId, page.average_rating, page.total_reviews);
    const pending = await VenueReviewReplyModel.find({ venue_id: actor.venueId, status: 'PENDING_APPROVAL', review_name: { $in: page.reviews.map((r) => r.name) } })
      .select('review_name')
      .lean<Array<{ review_name: string }>>();
    const waiting = new Set(pending.map((row) => row.review_name));
    const reviews = page.reviews
      .filter((review) => !args.unanswered_only || !review.reply)
      .filter((review) => !args.rating || review.rating === args.rating)
      .map((review) => ({ ...review, reply_pending: waiting.has(review.name) }));
    return { ...page, reviews };
  },

  async get(ctx: GraphQLContext, venueIdRaw: unknown, reviewName: unknown, session: Session): Promise<GoogleReview> {
    const actor = await reputationActor(ctx, venueIdRaw, session);
    const name = await ownReview(actor.venueId, reviewName);
    return withGoogle(actor.venueId, (token) => getReview(token, name));
  },

  /** An AI draft, saved to the approval queue. Nothing is sent to Google here. */
  async draft(ctx: GraphQLContext, venueIdRaw: unknown, reviewName: unknown, styleRaw: unknown, session: Session) {
    const actor = await reputationActor(ctx, venueIdRaw, session);
    const settings = await assertVenueAi(actor.venueId);
    const name = await ownReview(actor.venueId, reviewName);
    const style = styleRaw ? parseInput(z.enum(REPLY_STYLES, { error: 'Choose a reply style' }), styleRaw) : settings.reply_style;
    const review = await withGoogle(actor.venueId, (token) => getReview(token, name));
    const venue = await VenueModel.findById(actor.venueId).select('venue_name').lean<{ venue_name?: string }>();
    const { text, language } = await draftReply({
      venueName: venue?.venue_name ?? '',
      reviewText: review.comment,
      rating: review.rating,
      style,
      brandVoice: settings.brand_voice,
      userId: actor.userId,
    });
    return venueGoogleReviews.save(actor.venueId, name, text, language, true, actor.label);
  },

  /** A reply typed or edited by hand, into the approval queue. */
  async saveManual(ctx: GraphQLContext, venueIdRaw: unknown, reviewName: unknown, textRaw: unknown, session: Session) {
    const actor = await reputationActor(ctx, venueIdRaw, session);
    const name = await ownReview(actor.venueId, reviewName);
    const text = parseInput(replyText, textRaw);
    const check = guardReply(text);
    if (!check.ok) refuseUnsafe(check.issues);
    const before = await VenueReviewReplyModel.findOne({ venue_id: actor.venueId, review_name: name, status: 'PENDING_APPROVAL' }).select('ai_drafted').lean<{ ai_drafted: boolean }>();
    return venueGoogleReviews.save(actor.venueId, name, text, detectLanguage(text), before?.ai_drafted ?? false, actor.label);
  },

  async save(venueId: string, reviewName: string, text: string, language: IVenueReviewReply['language'], aiDrafted: boolean, by: string) {
    const filter = { venue_id: venueId, review_name: reviewName, status: 'PENDING_APPROVAL' };
    const update = { $set: { text, language, ai_drafted: aiDrafted, created_by: by, publish_error: '' } };
    let row: IVenueReviewReply | null;
    try {
      row = await VenueReviewReplyModel.findOneAndUpdate(filter, update, { upsert: true, new: true }).lean<IVenueReviewReply>();
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      row = await VenueReviewReplyModel.findOneAndUpdate(filter, update, { new: true }).lean<IVenueReviewReply>();
    }
    return replyPub(row ?? fail('INTERNAL_SERVER_ERROR', 'The reply could not be saved. Try again.'));
  },

  async queue(ctx: GraphQLContext, venueIdRaw: unknown, status: unknown, session: Session) {
    const actor = await reputationActor(ctx, venueIdRaw, session);
    const wanted = status === 'PUBLISHED' || status === 'REJECTED' ? status : 'PENDING_APPROVAL';
    const rows = await VenueReviewReplyModel.find({ venue_id: actor.venueId, status: wanted }).sort({ updated_at: -1 }).limit(100).lean<IVenueReviewReply[]>();
    return rows.map(replyPub);
  },

  /**
   * Approve = send this one reply to Google now, by the venue itself. Each
   * reply is approved on its own; there is no bulk send and no auto-publish.
   */
  async approve(ctx: GraphQLContext, venueIdRaw: unknown, replyId: unknown, session: Session) {
    const actor = await publisherActor(ctx, venueIdRaw, session);
    const id = parseInput(REPLY_ID, replyId);
    const row = await VenueReviewReplyModel.findOne({ _id: id, venue_id: actor.venueId, status: 'PENDING_APPROVAL' }).lean<IVenueReviewReply>();
    if (!row) return fail('NOT_FOUND', 'That reply is no longer waiting for approval');
    const check = guardReply(row.text);
    if (!check.ok) refuseUnsafe(check.issues);
    await ownReview(actor.venueId, row.review_name);
    try {
      await withGoogle(actor.venueId, (token) => putReply(token, row.review_name, row.text));
    } catch (error) {
      await VenueReviewReplyModel.updateOne({ _id: row._id }, { $set: { publish_error: error instanceof Error ? error.message.slice(0, 300) : 'Failed' } });
      throw error;
    }
    const saved = await VenueReviewReplyModel.findOneAndUpdate(
      { _id: row._id, status: 'PENDING_APPROVAL' },
      { $set: { status: 'PUBLISHED', decided_by: actor.label, decided_at: new Date(), publish_error: '' } },
      { new: true }
    ).lean<IVenueReviewReply>();
    logs.server.info(REPUTATION_LOG, 'reply.publish', { venueId: actor.venueId, by: actor.kind, ai: row.ai_drafted });
    return replyPub(saved ?? row);
  },

  async reject(ctx: GraphQLContext, venueIdRaw: unknown, replyId: unknown, session: Session) {
    const actor = await reputationActor(ctx, venueIdRaw, session);
    const id = parseInput(REPLY_ID, replyId);
    const saved = await VenueReviewReplyModel.findOneAndUpdate(
      { _id: id, venue_id: actor.venueId, status: 'PENDING_APPROVAL' },
      { $set: { status: 'REJECTED', decided_by: actor.label, decided_at: new Date() } },
      { new: true }
    ).lean<IVenueReviewReply>();
    return replyPub(saved ?? fail('NOT_FOUND', 'That reply is no longer waiting for approval'));
  },

  /** Take the venue's reply off Google. */
  async deleteReply(ctx: GraphQLContext, venueIdRaw: unknown, reviewName: unknown, session: Session) {
    const actor = await publisherActor(ctx, venueIdRaw, session);
    const name = await ownReview(actor.venueId, reviewName);
    await withGoogle(actor.venueId, (token) => deleteReply(token, name));
    logs.server.info(REPUTATION_LOG, 'reply.delete', { venueId: actor.venueId, by: actor.kind });
    return true;
  },
};

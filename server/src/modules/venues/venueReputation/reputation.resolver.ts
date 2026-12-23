import type { GraphQLContext } from '@context';
import { gateResolvers } from '@modules/platform/settings/featureFlag.gate';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { signedInFirst } from '@modules/venues/venueDevice/venueSmart.gate';
import { planResolvers } from '@modules/venues/venuePlan/venuePlan.gate';
import { venueFeedbackService } from './reputation.feedbackService';
import { venueGoogleReviews } from './reputation.reviews';
import { venueReputationService as service } from './reputation.service';

type Session = { deviceSession?: string | null };
type Venue = { venue_id: string } & Session;
type FeedbackArgs = {
  input: {
    venue_id: string;
    experience: string;
    experience_id: string;
    overall: number;
    categories?: Array<{ category: string; rating: number }> | null;
    comment?: string | null;
    tags?: string[] | null;
    follow_up_consent?: boolean | null;
  };
};

/** The GraphQL input, in the shape the shared feedback rules read. */
const feedbackInput = ({ input }: FeedbackArgs) => ({
  venueId: input.venue_id,
  experience: input.experience,
  experienceId: input.experience_id,
  overall: input.overall,
  categories: Object.fromEntries((input.categories ?? []).map((each) => [each.category, each.rating])),
  comment: input.comment ?? undefined,
  tags: input.tags ?? [],
  followUpConsent: input.follow_up_consent === true,
});

const resolvers = {
  Query: {
    venueReputationDashboard: (_p: unknown, args: Venue & { from: string; to: string }, ctx: GraphQLContext) =>
      service.dashboard(ctx, args.venue_id, { from: args.from, to: args.to }, args.deviceSession),
    venueReputationSettings: (_p: unknown, args: Venue, ctx: GraphQLContext) => service.settings(ctx, args.venue_id, args.deviceSession),
    venueOwnerFeedback: (_p: unknown, args: Venue & { rating?: number | null; complaint?: string | null; page?: number | null }, ctx: GraphQLContext) =>
      service.feedbackList(ctx, args.venue_id, args, args.deviceSession),
    venueGoogleStatus: (_p: unknown, args: Venue, ctx: GraphQLContext) => service.google.status(ctx, args.venue_id, args.deviceSession),
    venueGoogleLocations: (_p: unknown, args: Venue, ctx: GraphQLContext) => service.google.locations(ctx, args.venue_id, args.deviceSession),
    venueGoogleReviews: (_p: unknown, args: Venue & { page_token?: string | null; unanswered_only?: boolean | null; rating?: number | null }, ctx: GraphQLContext) =>
      venueGoogleReviews.list(ctx, args.venue_id, args, args.deviceSession),
    venueGoogleReview: (_p: unknown, args: Venue & { review_name: string }, ctx: GraphQLContext) =>
      venueGoogleReviews.get(ctx, args.venue_id, args.review_name, args.deviceSession),
    venueReviewReplies: (_p: unknown, args: Venue & { status?: string | null }, ctx: GraphQLContext) =>
      venueGoogleReviews.queue(ctx, args.venue_id, args.status, args.deviceSession),
    venueReviewLink: (_p: unknown, args: Venue & { source: string; ref?: string | null }, ctx: GraphQLContext) =>
      service.link(ctx, args.venue_id, args.source, args.ref, args.deviceSession),
    venueReviewLanding: (_p: unknown, args: { venue_id: string; src?: string | null; ref?: string | null }) => service.landing(args.venue_id, args.src, args.ref),
    myVenueFeedback: (_p: unknown, args: { venue_id: string }, ctx: GraphQLContext) => venueFeedbackService.mine(ctx, args.venue_id),
    myVenueFeedbackHistory: (_p: unknown, _a: unknown, ctx: GraphQLContext) => venueFeedbackService.history(ctx),
    venueDuncitRating: (_p: unknown, args: { venue_id: string }) => venueFeedbackService.publicSummary(args.venue_id),
  },
  Mutation: {
    saveVenueReputationSettings: (_p: unknown, args: Venue & { input: unknown }, ctx: GraphQLContext) =>
      service.saveSettings(ctx, args.venue_id, args.input, args.deviceSession),
    venueGoogleConnectUrl: (_p: unknown, args: { venue_id: string; login_hint?: string | null }, ctx: GraphQLContext) =>
      service.google.connectUrl(ctx, args.venue_id, args.login_hint),
    chooseVenueGoogleLocation: (_p: unknown, args: { venue_id: string; location_name: string }, ctx: GraphQLContext) =>
      service.google.chooseLocation(ctx, args.venue_id, args.location_name),
    disconnectVenueGoogle: (_p: unknown, args: { venue_id: string }, ctx: GraphQLContext) => service.google.disconnect(ctx, args.venue_id),
    draftVenueReviewReply: (_p: unknown, args: Venue & { review_name: string; style?: string | null }, ctx: GraphQLContext) =>
      venueGoogleReviews.draft(ctx, args.venue_id, args.review_name, args.style, args.deviceSession),
    saveVenueReviewReply: (_p: unknown, args: Venue & { review_name: string; text: string }, ctx: GraphQLContext) =>
      venueGoogleReviews.saveManual(ctx, args.venue_id, args.review_name, args.text, args.deviceSession),
    approveVenueReviewReply: (_p: unknown, args: Venue & { reply_id: string }, ctx: GraphQLContext) =>
      venueGoogleReviews.approve(ctx, args.venue_id, args.reply_id, args.deviceSession),
    rejectVenueReviewReply: (_p: unknown, args: Venue & { reply_id: string }, ctx: GraphQLContext) =>
      venueGoogleReviews.reject(ctx, args.venue_id, args.reply_id, args.deviceSession),
    deleteVenueGoogleReply: (_p: unknown, args: Venue & { review_name: string }, ctx: GraphQLContext) =>
      venueGoogleReviews.deleteReply(ctx, args.venue_id, args.review_name, args.deviceSession),
    updateVenueComplaint: (_p: unknown, args: Venue & { feedback_id: string; input: unknown }, ctx: GraphQLContext) =>
      service.updateComplaint(ctx, args.venue_id, args.feedback_id, args.input, args.deviceSession),
    suggestVenueComplaintResolution: (_p: unknown, args: Venue & { feedback_id: string }, ctx: GraphQLContext) =>
      service.suggestResolution(ctx, args.venue_id, args.feedback_id, args.deviceSession),
    suggestVenueImprovements: (_p: unknown, args: Venue, ctx: GraphQLContext) => service.suggestImprovements(ctx, args.venue_id, args.deviceSession),
    recordVenueReviewClick: (_p: unknown, args: { venue_id: string; target: string; src?: string | null }) => service.click(args.venue_id, args.target, args.src),
    submitVenueFeedback: (_p: unknown, args: FeedbackArgs, ctx: GraphQLContext) => venueFeedbackService.submit(ctx, feedbackInput(args)),
  },
};

/** The AI fields also need the AI switch (and the venue's own AI setting, checked inside). */
export const REPUTATION_AI_FIELDS = ['draftVenueReviewReply', 'suggestVenueComplaintResolution', 'suggestVenueImprovements'] as const;

/**
 * What a venue's plan must hold. Only what starts new work: a venue whose
 * plan ended still reads its feedback, closes complaints, rejects drafts,
 * removes its replies and disconnects Google.
 */
export const REPUTATION_PLAN_FIELDS = {
  [VENUE_SMART_FLAG.REPUTATION]: [
    'venueReviewLink',
    'venueGoogleReviews',
    'venueGoogleConnectUrl',
    'chooseVenueGoogleLocation',
    'saveVenueReviewReply',
    'approveVenueReviewReply',
  ],
  [VENUE_SMART_FLAG.REPUTATION_AI]: [...REPUTATION_AI_FIELDS],
} as const;

/** Customers and anyone scanning a QR: their own session, or none for the public reads. */
const OPEN_FIELDS = ['venueReviewLanding', 'recordVenueReviewClick', 'venueDuncitRating'];

const gated = gateResolvers(gateResolvers(planResolvers(resolvers, REPUTATION_PLAN_FIELDS), VENUE_SMART_FLAG.REPUTATION), VENUE_SMART_FLAG.REPUTATION_AI, {
  fields: REPUTATION_AI_FIELDS,
});

export const venueReputationResolvers = signedInFirst(gated, OPEN_FIELDS);

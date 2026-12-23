import QRCode from 'qrcode';
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { z } from 'zod';
import type { GraphQLContext } from '@context';
import { getUrlConfigs } from '@config/url-configs';
import { assertFeatureEnabled } from '@modules/platform/settings/featureFlag.gate';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { instantField, iso, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { logs } from '@observability/log';
import { insightHash, suggestImprovements, suggestResolution } from './reputation.ai';
import { feedbackIdOf, googleOwnerActor, reputationActor, venueIdOf } from './reputation.access';
import { countEvent, feedbackStats, linkStats } from './reputation.analytics';
import { COMPLAINT_STATUSES, REPLY_STYLES, REPUTATION_LOG, REVIEW_QR_SOURCES, type ReviewEventKind } from './reputation.constants';
import { googleReviewLink } from './reputation.google';
import { readReviewQuery, reviewLink } from './reputation.qr';
import { connectionOf, googleStatus, venueGoogle } from './reputation.googleService';
import { VenueFeedbackModel, type IVenueFeedback } from './venueFeedback.model';
import { VenueReputationSettingsModel, type IVenueReputationSettings } from './venueReputationSettings.model';

/** Settings, dashboard, review links and QR, complaints: everything but Google reviews and customer feedback. */

type Session = string | null | undefined;

const fail = (code: string, message: string): never => {
  throw new GraphQLError(message, { extensions: { code } });
};

const DAY_MS = 24 * 60 * 60 * 1000;
const PLACE_ID = /^[A-Za-z0-9_-]{10,200}$/;

const settingsSchema = z.object({
  google_place_id: z
    .string()
    .trim()
    .max(200)
    .refine((value) => value === '' || PLACE_ID.test(value), { message: 'Paste the Google place id exactly as Google shows it' })
    .optional(),
  ai_enabled: z.boolean().optional(),
  brand_voice: z.string().trim().max(300, { message: 'Keep the brand voice under 300 characters' }).optional(),
  reply_style: z.enum(REPLY_STYLES, { error: 'Choose a reply style' }).optional(),
  complaints_enabled: z.boolean().optional(),
});

/** Zod still runs the object's checks when a date was refused, with that date left as the raw text: compare only two real dates. */
const bothDates = (value: { from: unknown; to: unknown }) => value.from instanceof Date && value.to instanceof Date;

const periodSchema = z
  .object({ from: instantField('Choose a start date'), to: instantField('Choose an end date') })
  .refine((value) => !bothDates(value) || value.from <= value.to, { message: 'The start must be before the end' })
  .refine((value) => !bothDates(value) || value.to.getTime() - value.from.getTime() <= 400 * DAY_MS, { message: 'Choose a period of at most 400 days' });

const complaintSchema = z.object({
  status: z.enum(COMPLAINT_STATUSES, { error: 'Choose a status' }).optional(),
  assignee: z.string().trim().max(80, { message: 'Keep the name under 80 characters' }).optional(),
  note: z.string().trim().max(1000, { message: 'Keep the note under 1000 characters' }).optional(),
});

type SettingsDoc = Pick<IVenueReputationSettings, 'google_place_id' | 'ai_enabled' | 'brand_voice' | 'reply_style' | 'complaints_enabled' | 'ai_insight' | 'changed_by'> & {
  updated_at: Date | null;
};

export const settingsOf = async (venueId: string): Promise<SettingsDoc> => {
  const saved = await VenueReputationSettingsModel.findOne({ venue_id: venueId }).lean<SettingsDoc>();
  return {
    google_place_id: saved?.google_place_id ?? '',
    ai_enabled: saved?.ai_enabled ?? true,
    brand_voice: saved?.brand_voice ?? '',
    reply_style: saved?.reply_style ?? 'FRIENDLY',
    complaints_enabled: saved?.complaints_enabled ?? true,
    ai_insight: saved?.ai_insight ?? null,
    changed_by: saved?.changed_by ?? '',
    updated_at: saved?.updated_at ?? null,
  };
};

const settingsPub = (venueId: string, s: SettingsDoc) => ({
  venue_id: venueId,
  google_place_id: s.google_place_id,
  ai_enabled: s.ai_enabled,
  brand_voice: s.brand_voice,
  reply_style: s.reply_style,
  complaints_enabled: s.complaints_enabled,
  changed_by: s.changed_by,
  updated_at: iso(s.updated_at),
});

/** The AI for this venue: the platform switch, then the venue's own. Off is a clear refusal, never a silent skip. */
export async function assertVenueAi(venueId: string): Promise<SettingsDoc> {
  await assertFeatureEnabled(VENUE_SMART_FLAG.REPUTATION_AI);
  const settings = await settingsOf(venueId);
  if (!settings.ai_enabled) fail('FEATURE_DISABLED', 'AI help is switched off for this venue. Turn it on in Reputation settings.');
  return settings;
}

const complaintPub = (row: IVenueFeedback) => ({
  status: row.complaint?.status ?? 'OPEN',
  assignee: row.complaint?.assignee ?? '',
  notes: (row.complaint?.notes ?? []).map((note) => ({ text: note.text, by: note.by, at: iso(note.at) })),
  resolved_at: iso(row.complaint?.resolved_at),
});

/** Feedback as the venue sees it: the rating and words, never who gave it beyond a first name and only with consent to follow up. */
const ownerFeedbackPub = (row: IVenueFeedback & { user?: { first_name?: string; phone?: string } }) => ({
  id: row._id.toHexString(),
  overall: row.overall,
  categories: Object.entries(row.categories ?? {}).map(([category, rating]) => ({ category, rating })),
  comment: row.comment,
  tags: row.tags,
  follow_up_consent: row.follow_up_consent,
  customer_name: row.user?.first_name ?? '',
  created_at: iso(row.created_at),
  complaint: row.complaint ? complaintPub(row) : null,
});

export const venueReputationService = {
  async settings(ctx: GraphQLContext, venueIdRaw: unknown, session: Session) {
    const actor = await reputationActor(ctx, venueIdRaw, session);
    return settingsPub(actor.venueId, await settingsOf(actor.venueId));
  },

  async saveSettings(ctx: GraphQLContext, venueIdRaw: unknown, raw: unknown, session: Session) {
    const actor = await reputationActor(ctx, venueIdRaw, session);
    const input = parseInput(settingsSchema, raw ?? {});
    await VenueReputationSettingsModel.updateOne({ venue_id: actor.venueId }, { $set: { ...input, changed_by: actor.label } }, { upsert: true });
    logs.server.info(REPUTATION_LOG, 'settings', { venueId: actor.venueId, by: actor.kind, fields: Object.keys(input) });
    return venueReputationService.settings(ctx, actor.venueId, session);
  },

  /** The whole dashboard for one period. Google's numbers come with Google's name and their own date. */
  async dashboard(ctx: GraphQLContext, venueIdRaw: unknown, period: unknown, session: Session) {
    const actor = await reputationActor(ctx, venueIdRaw, session);
    const { from, to } = parseInput(periodSchema, period);
    const [feedback, links, conn, oauthReady, settings] = await Promise.all([
      feedbackStats(actor.venueId, from, to),
      linkStats(actor.venueId, from, to),
      connectionOf(actor.venueId),
      venueGoogle.oauthReady(),
      settingsOf(actor.venueId),
    ]);
    return {
      venue_id: actor.venueId,
      from: from.toISOString(),
      to: to.toISOString(),
      feedback,
      links,
      google: googleStatus(conn, oauthReady),
      settings: settingsPub(actor.venueId, settings),
      ai_insight: settings.ai_insight ? { text: settings.ai_insight.text, at: iso(settings.ai_insight.at) } : null,
    };
  },

  async feedbackList(ctx: GraphQLContext, venueIdRaw: unknown, args: { rating?: number | null; complaint?: string | null; page?: number | null }, session: Session) {
    const actor = await reputationActor(ctx, venueIdRaw, session);
    const page = Math.max(1, Math.min(500, Math.floor(args.page ?? 1)));
    const filter: Record<string, unknown> = { venue_id: new Types.ObjectId(actor.venueId), hidden: false };
    if (args.rating && args.rating >= 1 && args.rating <= 5) filter.overall = Math.floor(args.rating);
    if (args.complaint && (COMPLAINT_STATUSES as readonly string[]).includes(args.complaint)) filter['complaint.status'] = args.complaint;
    const PAGE = 20;
    const [rows, total] = await Promise.all([
      VenueFeedbackModel.aggregate<IVenueFeedback & { user?: { first_name?: string } }>([
        { $match: filter },
        { $sort: { created_at: -1 } },
        { $skip: (page - 1) * PAGE },
        { $limit: PAGE },
        { $lookup: { from: 'users', localField: 'user_id', foreignField: '_id', as: 'u', pipeline: [{ $project: { 'profile.first_name': 1 } }] } },
        { $addFields: { user: { first_name: { $first: '$u.profile.first_name' } } } },
        { $project: { u: 0 } },
      ]),
      VenueFeedbackModel.countDocuments(filter),
    ]);
    return { items: rows.map(ownerFeedbackPub), total, page, page_size: PAGE };
  },

  async updateComplaint(ctx: GraphQLContext, venueIdRaw: unknown, feedbackId: unknown, raw: unknown, session: Session) {
    const actor = await reputationActor(ctx, venueIdRaw, session);
    const input = parseInput(complaintSchema, raw ?? {});
    const id = feedbackIdOf(feedbackId);
    const row = await VenueFeedbackModel.findOne({ _id: id, venue_id: actor.venueId }).lean<IVenueFeedback>();
    if (!row) return fail('NOT_FOUND', 'Feedback not found');
    const current = row.complaint ?? { status: 'OPEN' as const, assignee: '', notes: [], resolved_at: null };
    const status = input.status ?? current.status;
    const next = {
      status,
      assignee: input.assignee ?? current.assignee,
      notes: input.note ? [...current.notes, { text: input.note, by: actor.label, at: new Date() }].slice(-100) : current.notes,
      resolved_at: status === 'RESOLVED' ? (current.resolved_at ?? new Date()) : null,
    };
    const saved = await VenueFeedbackModel.findOneAndUpdate({ _id: id }, { $set: { complaint: next } }, { new: true }).lean<IVenueFeedback>();
    logs.server.info(REPUTATION_LOG, 'complaint', { venueId: actor.venueId, status, by: actor.kind });
    return ownerFeedbackPub(saved ?? row);
  },

  async suggestResolution(ctx: GraphQLContext, venueIdRaw: unknown, feedbackId: unknown, session: Session) {
    const actor = await reputationActor(ctx, venueIdRaw, session);
    await assertVenueAi(actor.venueId);
    const row = await VenueFeedbackModel.findOne({ _id: feedbackIdOf(feedbackId), venue_id: actor.venueId }).lean<IVenueFeedback>();
    if (!row) return fail('NOT_FOUND', 'Feedback not found');
    const venue = await VenueModel.findById(actor.venueId).select('venue_name').lean<{ venue_name?: string }>();
    const categories = Object.entries(row.categories ?? {}).map(([key, value]) => `${key} ${value}/5`).join(', ');
    return suggestResolution({ venueName: venue?.venue_name ?? '', overall: row.overall, comment: row.comment, categories, userId: actor.userId });
  },

  /**
   * AI improvement ideas from the last 90 days of Duncit feedback. The same
   * feedback answers from the saved result, so asking twice costs nothing.
   */
  async suggestImprovements(ctx: GraphQLContext, venueIdRaw: unknown, session: Session) {
    const actor = await reputationActor(ctx, venueIdRaw, session);
    const settings = await assertVenueAi(actor.venueId);
    const since = new Date(Date.now() - 90 * DAY_MS);
    const rows = await VenueFeedbackModel.find({ venue_id: actor.venueId, hidden: false, created_at: { $gte: since } })
      .sort({ created_at: -1 })
      .limit(200)
      .select('overall comment tags categories')
      .lean<Array<Pick<IVenueFeedback, 'overall' | 'comment' | 'tags' | 'categories'>>>();
    if (rows.length === 0) return fail('FAILED_PRECONDITION', 'There is no Duncit feedback in the last 90 days to learn from yet');
    const lines = rows.map((row) => `${row.overall}/5 ${row.tags.join(',')} ${Object.entries(row.categories ?? {}).map(([k, v]) => `${k}:${v}`).join(' ')} ${row.comment}`.trim());
    const hash = insightHash(lines);
    if (settings.ai_insight?.input_hash === hash) return { text: settings.ai_insight.text, at: iso(settings.ai_insight.at), cached: true };
    const venue = await VenueModel.findById(actor.venueId).select('venue_name').lean<{ venue_name?: string }>();
    const text = await suggestImprovements(venue?.venue_name ?? '', lines, actor.userId);
    const at = new Date();
    await VenueReputationSettingsModel.updateOne({ venue_id: actor.venueId }, { $set: { ai_insight: { input_hash: hash, text, at } } }, { upsert: true });
    return { text, at: at.toISOString(), cached: false };
  },

  /** A review link and its QR (PNG data URL) for one placement. */
  async link(ctx: GraphQLContext, venueIdRaw: unknown, sourceRaw: unknown, refRaw: unknown, session: Session) {
    const actor = await reputationActor(ctx, venueIdRaw, session);
    const source = parseInput(z.enum(REVIEW_QR_SOURCES, { error: 'Choose where the QR goes' }), sourceRaw);
    const refId = typeof refRaw === 'string' && refRaw.trim() ? refRaw.trim() : undefined;
    let url = '';
    try {
      url = reviewLink({ baseUrl: (await getUrlConfigs()).mwebUrl, venueId: actor.venueId, source, refId });
    } catch (error) {
      fail('BAD_USER_INPUT', error instanceof Error ? error.message : String(error));
    }
    // The pairing QR's PNG settings: the default filters cost about a second under jest.
    const rendererOpts = { deflateStrategy: 0, filterType: 2 };
    const png = await QRCode.toBuffer(url, { width: 512, margin: 1, rendererOpts });
    return { source, ref: refId ?? '', url, qr_data_url: `data:image/png;base64,${png.toString('base64')}` };
  },

  /**
   * Public: what a scanned review link shows. Everybody gets both choices, the
   * official Google review page and Duncit feedback; nothing depends on how
   * happy anyone is. The scan is counted.
   */
  async landing(venueIdRaw: unknown, src: unknown, ref: unknown) {
    const venueId = venueIdOf(venueIdRaw);
    await assertFeatureEnabled(VENUE_SMART_FLAG.REPUTATION);
    const venue = await VenueModel.findOne({ _id: venueId, is_active: true }).select('venue_name cover_image_url').lean<{ venue_name?: string; cover_image_url?: string }>();
    if (!venue) return fail('NOT_FOUND', 'Venue not found');
    const { source } = readReviewQuery({ src: typeof src === 'string' ? src : undefined, ref: typeof ref === 'string' ? ref : undefined });
    const [settings, conn] = await Promise.all([settingsOf(venueId), connectionOf(venueId)]);
    await countEvent(venueId, source, 'SCAN');
    const placeId = settings.google_place_id || conn?.place_id || '';
    return { venue_id: venueId, venue_name: venue.venue_name ?? '', cover_image_url: venue.cover_image_url ?? '', source, google_review_url: placeId ? googleReviewLink(placeId) : null };
  },

  /** Public: count which button a scanner pressed. Opening Google is not a posted review and is never called one. */
  async click(venueIdRaw: unknown, target: unknown, src: unknown) {
    const venueId = venueIdOf(venueIdRaw);
    const kind: ReviewEventKind = target === 'GOOGLE' ? 'GOOGLE_CLICK' : 'FEEDBACK_CLICK';
    if (target !== 'GOOGLE' && target !== 'FEEDBACK') fail('BAD_USER_INPUT', 'Unknown button');
    const exists = await VenueModel.exists({ _id: venueId, is_active: true });
    if (!exists) return fail('NOT_FOUND', 'Venue not found');
    const { source } = readReviewQuery({ src: typeof src === 'string' ? src : undefined });
    await countEvent(venueId, source, kind);
    return true;
  },

  google: {
    async status(ctx: GraphQLContext, venueIdRaw: unknown, session: Session) {
      const actor = await reputationActor(ctx, venueIdRaw, session);
      return googleStatus(await connectionOf(actor.venueId), await venueGoogle.oauthReady());
    },
    async connectUrl(ctx: GraphQLContext, venueIdRaw: unknown, loginHint?: string | null) {
      const actor = await googleOwnerActor(ctx, venueIdRaw);
      return venueGoogle.connectUrl(actor.userId, actor.venueId, loginHint);
    },
    async locations(ctx: GraphQLContext, venueIdRaw: unknown, session: Session) {
      const actor = await reputationActor(ctx, venueIdRaw, session);
      return venueGoogle.locations(actor.venueId);
    },
    async chooseLocation(ctx: GraphQLContext, venueIdRaw: unknown, locationName: unknown) {
      const actor = await googleOwnerActor(ctx, venueIdRaw);
      const name = parseInput(z.string().trim().regex(/^locations\/\d+$/, { message: 'Choose a location' }), locationName);
      await venueGoogle.chooseLocation(actor.venueId, name);
      return googleStatus(await connectionOf(actor.venueId), true);
    },
    async disconnect(ctx: GraphQLContext, venueIdRaw: unknown) {
      const actor = await googleOwnerActor(ctx, venueIdRaw);
      await venueGoogle.disconnect(actor.venueId, actor.userId);
      return googleStatus(null, await venueGoogle.oauthReady());
    },
  },
};

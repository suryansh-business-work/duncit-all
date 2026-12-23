import mongoose, { Types } from 'mongoose';
import { consoleEditors } from '@modules/portals/console-access';
import { makeContext } from '@test/harness';
import { TicketModel } from '@modules/pods/ticket/ticket.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { VenueFeedbackModel } from '../venueFeedback.model';
import { VenueGoogleConnectionModel, type IVenueGoogleConnection } from '../venueGoogleConnection.model';

/**
 * What the reputation suites share, on top of the Venue Smart kit: a guest who
 * really checked in to a pod at the venue, feedback rows, a venue already
 * linked to Google, and Google's answers as the fetch layer receives them.
 */

export { guest, makeVenue, pairDevice, putOnPlan, refusal, setVenueSmartFlags } from '@modules/venues/venueDevice/__tests__/smartTestKit';
export type { SmartVenue } from '@modules/venues/venueDevice/__tests__/smartTestKit';

export const hex = () => new Types.ObjectId().toHexString();

/** A Venues console editor on a venue that is not theirs. */
export const staff = (id = hex()) => makeContext({ id, roles: consoleEditors('VENUE') });

/** A signed-in member. */
export const member = (id = hex()) => makeContext({ id, roles: ['USER'] });

const DAY_MS = 86_400_000;

/**
 * A pod at `venueId` `daysAgo` days ago and the person's ticket for it. Written
 * straight to the collections: only the fields feedback eligibility reads.
 */
export async function attendedPod(venueId: string, userId: string, options: { daysAgo?: number; status?: string; title?: string; deleted?: boolean } = {}) {
  const podId = new Types.ObjectId();
  await mongoose.connection.collection('pods').insertOne({
    _id: podId,
    // The pod and ticket collections hold unique keys; each row gets its own.
    club_id: new Types.ObjectId(),
    pod_id: `pod-${podId.toHexString()}`,
    pod_title: options.title ?? 'Sunday board games',
    venue_id: new Types.ObjectId(venueId),
    pod_date_time: new Date(Date.now() - (options.daysAgo ?? 2) * DAY_MS),
    deleted_at: options.deleted ? new Date() : null,
  });
  // The ticket model's own collection (eventtickets), where the feedback check reads.
  await TicketModel.collection.insertOne({
    ticket_code: `T-${podId.toHexString()}-${userId}`,
    membership_id: new Types.ObjectId(),
    pod_id: podId,
    user_id: new Types.ObjectId(userId),
    status: options.status ?? 'CHECKED_IN',
  });
  return podId.toHexString();
}

/** A feedback row as the model saves it (defaults applied), with `over` on top. */
export async function seedFeedback(venueId: string, over: Record<string, unknown> = {}) {
  const userId = new Types.ObjectId();
  const experienceId = new Types.ObjectId();
  return VenueFeedbackModel.create({
    venue_id: new Types.ObjectId(venueId),
    user_id: userId,
    experience: 'ATTENDANCE',
    experience_id: experienceId,
    dedupe_key: `${userId.toHexString()}:ATTENDANCE:${experienceId.toHexString()}`,
    overall: 4,
    ...over,
  });
}

/** A row written by an older server: only the fields it knew, none of today's defaults. */
export async function seedBareFeedback(venueId: string, over: Record<string, unknown> = {}) {
  const _id = new Types.ObjectId();
  await VenueFeedbackModel.collection.insertOne({
    _id,
    venue_id: new Types.ObjectId(venueId),
    user_id: new Types.ObjectId(),
    experience: 'ATTENDANCE',
    experience_id: new Types.ObjectId(),
    dedupe_key: `bare:${_id.toHexString()}`,
    overall: 2,
    comment: '',
    tags: [],
    hidden: false,
    created_at: new Date(),
    updated_at: new Date(),
    ...over,
  });
  return _id.toHexString();
}

/** A venue saved before it had a name field (or with it removed): the screens must not break. */
export const dropVenueName = (venueId: string) => VenueModel.collection.updateOne({ _id: new Types.ObjectId(venueId) }, { $unset: { venue_name: '' } });

export const ACCOUNT = 'accounts/111';
export const LOCATION = 'locations/222';
export const LOCATION_PATH = `${ACCOUNT}/${LOCATION}`;
export const REVIEW = `${LOCATION_PATH}/reviews/rev-1`;
export const PLACE_ID = 'ChIJN1t_tDeuEmsRUsoyG83frY4';

/** The venue linked to Google with a mapped, verified location. The refresh token is a plain (legacy) one. */
export function connectGoogle(venueId: string, over: Partial<Omit<IVenueGoogleConnection, keyof mongoose.Document>> = {}) {
  return VenueGoogleConnectionModel.create({
    venue_id: new Types.ObjectId(venueId),
    connected_by: new Types.ObjectId(),
    google_email: 'owner@cafe.test',
    refresh_token: 'plain-refresh-token',
    account_name: ACCOUNT,
    location_name: LOCATION,
    location_title: 'Brew Lab, Hazratganj',
    place_id: PLACE_ID,
    location_verified: true,
    ...over,
  });
}

export const connectionRow = (venueId: string) => VenueGoogleConnectionModel.findOne({ venue_id: venueId }).lean<IVenueGoogleConnection>();

/** What Google answers, as fetch hands it over. */
export const googleAnswer = (status: number, body: unknown = {}) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** One raw Google review. */
export const rawReview = (id: string, over: Record<string, unknown> = {}) => ({
  name: `${LOCATION_PATH}/reviews/${id}`,
  reviewer: { displayName: 'Asha' },
  starRating: 'FOUR',
  comment: 'Lovely coffee and friendly staff',
  createTime: '2026-12-01T10:00:00Z',
  updateTime: '2026-12-02T10:00:00Z',
  ...over,
});

/** A Google id_token whose payload carries `email` (read, not verified, as gmail.oauth does). */
export const idToken = (email: string) => `head.${Buffer.from(JSON.stringify({ email, sub: '42' })).toString('base64url')}.sig`;

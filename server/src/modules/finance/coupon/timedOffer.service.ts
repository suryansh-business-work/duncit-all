/**
 * A timed offer: a coupon that ends at a moment, announced to members with a
 * push notification that counts down to it. The code, discount, limits and
 * expiry are an ordinary coupon's, so checkout refuses it once it has ended the
 * way it refuses any expired code; the push is the shared countdown push, and a
 * marketing one, so whoever switched promotional push off is not pushed to.
 */
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { fill, translatorFor } from '@modules/venues/venueOffer/venueRequest.text';
import { promotionalPushOff } from '@modules/content/marketingConsent/pushPreference.service';
import { sendCountdownPush } from '@modules/engagement/notification/notification.countdown';
import { tallyPushes } from '@modules/engagement/notification/notification.push';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { UserModel } from '@modules/access/user/user.model';
import { logs } from '@observability/log';
import { appDateTime } from '@utils/app-time';
import { isDuplicateKeyError } from '@utils/mongo-error';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { CouponModel, type ICoupon, type ITimedOffer, type OfferAudience } from './coupon.model';
import { couponService } from './coupon.service';
import type { CreateCouponDTO } from './coupon.validator';
import type { SendTimedOfferDTO } from './timedOffer.validator';

/** Where tapping the notification lands, on mWeb and in the app. */
export const COUPONS_LINK = '/coupons';
const HOUR_MS = 3_600_000;

const SCOPE_OF = { ALL: 'GLOBAL', CITY: 'LOCATION', MEMBERS: 'USER' } as const satisfies Record<OfferAudience, string>;

const TIMED_OFFER_TABLE: TableEntityConfig = {
  searchFields: ['code', 'timed_offer.title', 'timed_offer.message'],
  sortFields: {
    title: 'timed_offer.title',
    code: 'code',
    discount_pct: 'discount_pct',
    sent_at: 'timed_offer.sent_at',
    expires_at: 'valid_until',
    used_count: 'used_count',
  },
  filterFields: {
    title: { type: 'string', path: 'timed_offer.title' },
    code: { type: 'string' },
    discount_pct: { type: 'number' },
    sent_at: { type: 'date', path: 'timed_offer.sent_at' },
    expires_at: { type: 'date', path: 'valid_until' },
    used_count: { type: 'number' },
  },
  defaultSort: { 'timed_offer.sent_at': -1 },
};

function toTimedOffer(coupon: ICoupon) {
  // Only coupons that were sent as an offer reach here.
  const offer = coupon.timed_offer as ITimedOffer;
  const expires = coupon.valid_until;
  return {
    id: String(coupon._id),
    code: coupon.code,
    title: offer.title,
    message: offer.message,
    discount_pct: coupon.discount_pct,
    audience: offer.audience,
    sent_at: offer.sent_at.toISOString(),
    expires_at: expires ? expires.toISOString() : null,
    is_running: coupon.is_active && (!expires || expires.getTime() > Date.now()),
    recipient_count: offer.recipient_count,
    delivered_count: offer.delivered_count,
    used_count: coupon.used_count,
  };
}

/** The accounts this send reaches, as they stand now. */
async function recipientsOf(input: SendTimedOfferDTO): Promise<string[]> {
  const ids = await notificationService.resolveTargetUsers({
    scope: SCOPE_OF[input.audience],
    location_id: input.location_id,
    target_user_ids: input.member_ids,
  });
  if (input.audience !== 'MEMBERS') return ids;
  const active = await UserModel.find({ _id: { $in: ids }, 'metadata.status': 'ACTIVE' }).select('_id').lean();
  return active.map((user) => String(user._id));
}

const bySend = (requestKey: string) => CouponModel.findOne({ 'timed_offer.request_key': requestKey });

async function createCoupon(input: SendTimedOfferDTO, coupon: CreateCouponDTO, recipients: string[], sentBy: string) {
  const now = new Date();
  const restricted = input.audience !== 'ALL';
  const created = await couponService.create(coupon, {
    valid_until: new Date(now.getTime() + input.duration_minutes * 60_000),
    member_only: restricted,
    ...(restricted ? { member_ids: recipients.map((id) => new Types.ObjectId(id)) } : {}),
    timed_offer: {
      title: input.title,
      message: input.message,
      audience: input.audience,
      request_key: input.request_key,
      sent_by: new Types.ObjectId(sentBy),
      sent_at: now,
      recipient_count: recipients.length,
      delivered_count: 0,
    },
  });
  return CouponModel.findById(created.id).orFail();
}

/**
 * Tells the members: an inbox row for everyone addressed, and the shared
 * countdown push for those who have not switched promotional push off. Every
 * build shows the words, so the body names the end; Android builds with the
 * countdown module also draw a timer. Answers with the devices that took it.
 */
async function announce(doc: ICoupon, input: SendTimedOfferDTO, recipients: string[], sentBy: string): Promise<number> {
  const deadline = doc.valid_until as Date;
  const t = await translatorFor('');
  const body = fill(t('email.timedOffer.pushBody'), { message: input.message, code: doc.code, until: appDateTime(deadline) });
  // Read before anything is written: if who refused cannot be read, nobody is told.
  const off = await promotionalPushOff(recipients);
  // The tap opens Coupons with this code on top.
  const link = `${COUPONS_LINK}?code=${doc.code}`;
  await notificationService.create(
    {
      title: input.title,
      body,
      link_url: link,
      scope: SCOPE_OF[input.audience],
      location_id: input.location_id,
      target_user_ids: input.audience === 'MEMBERS' ? recipients : undefined,
      // The inbox row only: the push below is the one that counts down.
      silent: true,
    },
    sentBy
  );
  const outcomes = await sendCountdownPush(
    {
      key: `timed-offer:${String(doc._id)}`,
      title: input.title,
      body,
      linkUrl: link,
      deadline,
      // From here the timer turns from yellow to red.
      urgentAt: new Date(deadline.getTime() - HOUR_MS),
      // A member offer: never shown by a studio app.
      app: 'DUNCIT',
    },
    recipients.filter((id) => !off.has(id))
  );
  return tallyPushes(outcomes).delivered;
}

export const timedOfferService = {
  /** Send one offer. The same `request_key` again answers with what was sent and sends nothing. */
  async send(input: SendTimedOfferDTO, coupon: CreateCouponDTO, sentBy: string) {
    const earlier = await bySend(input.request_key);
    if (earlier) return toTimedOffer(earlier);
    const recipients = await recipientsOf(input);
    if (recipients.length === 0)
      throw new GraphQLError('Nobody matches this audience', { extensions: { code: 'BAD_USER_INPUT' } });

    let doc: ICoupon;
    try {
      doc = await createCoupon(input, coupon, recipients, sentBy);
    } catch (error) {
      // Two presses at once: the other one made the coupon, and it is sending.
      const raced = await bySend(input.request_key);
      if (raced) return toTimedOffer(raced);
      if (isDuplicateKeyError(error))
        throw new GraphQLError('A coupon with this code already exists', { extensions: { code: 'BAD_USER_INPUT' } });
      throw error;
    }

    let delivered: number;
    try {
      delivered = await announce(doc, input, recipients, sentBy);
    } catch (error) {
      // Nobody can be told about it, so the code goes too and the send can be tried again.
      await CouponModel.deleteOne({ _id: doc._id });
      logs.server.error('timedOffer', 'announce', { error, code: doc.code });
      throw error;
    }
    await CouponModel.updateOne({ _id: doc._id }, { $set: { 'timed_offer.delivered_count': delivered } });
    logs.server.info('timedOffer', 'send', {
      coupon_id: String(doc._id),
      sent_by: sentBy,
      audience: input.audience,
      recipients: recipients.length,
    });
    return toTimedOffer(await CouponModel.findById(doc._id).orFail());
  },

  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<ICoupon>(
      CouponModel,
      { 'timed_offer.request_key': { $type: 'string' } },
      input,
      TIMED_OFFER_TABLE
    );
    return { rows: docs.map(toTimedOffer), total, page, page_size };
  },
};

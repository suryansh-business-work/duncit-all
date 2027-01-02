import { TIMED_OFFER_LIMITS } from '@modules/finance/coupon/timedOffer.validator';
import type { FieldDocs } from '../field-docs';

/** Loyalty › Offer Notifications, and a member's own Coupons screen. */
export const TIMED_OFFER_DOCS: FieldDocs = {
  'QUERY:timedOffersTable': {
    summary:
      'Loyalty: the timed coupon offers that were sent, each with its code, discount, when it ends, how many members it was addressed to and how often the code was used.',
    args: { query: 'Paging, search (code, title, message), filters and sort.' },
  },
  'QUERY:myCoupons': {
    summary: 'The coupon codes the signed-in member can use right now, with the discount and when each one ends.',
  },
  'MUTATION:sendTimedOffer': {
    summary:
      'Loyalty: create a coupon that ends after the given minutes and push it to members at once, with a countdown. It reaches real phones and cannot be unsent: confirm the audience, the code, the discount and the duration with the user first.',
    args: {
      input: 'The whole offer.',
      'input.request_key': {
        text: 'A new random id for this send. Reuse it only to retry the same send.',
        minLength: TIMED_OFFER_LIMITS.requestKeyMin,
        maxLength: TIMED_OFFER_LIMITS.requestKeyMax,
      },
      'input.title': { text: 'The notification title members read.', maxLength: TIMED_OFFER_LIMITS.titleMax },
      'input.message': { text: 'The notification text. The code and the expiry are added after it.', maxLength: TIMED_OFFER_LIMITS.messageMax },
      'input.code': {
        text: 'A new coupon code, 3 to 30 characters of A-Z, 0-9, - or _, starting with a letter or digit.',
        minLength: 3,
        maxLength: 30,
      },
      'input.discount_pct': { text: 'Percent off the order.', minimum: 1, maximum: 100 },
      'input.duration_minutes': {
        text: 'How long the offer runs from now, in minutes.',
        minimum: TIMED_OFFER_LIMITS.minMinutes,
        maximum: TIMED_OFFER_LIMITS.maxMinutes,
      },
      'input.audience': 'ALL active members, one CITY (give location_id), or chosen MEMBERS (give member_ids). Only they can use the code unless ALL.',
      'input.location_id': 'With audience CITY: a location id from the locations tool.',
      'input.member_ids': `With audience MEMBERS: user ids, at most ${TIMED_OFFER_LIMITS.membersMax}.`,
      'input.per_user_limit': { text: 'Uses per member. No limit when left out.', minimum: 1 },
      'input.max_uses': { text: 'Uses across everyone. No limit when left out.', minimum: 1 },
      'input.min_order_amount': { text: 'The smallest order the code applies to, in rupees.', minimum: 0 },
    },
  },
};

import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import {
  GIFT_CARD_ADMIN_DETAIL,
  type GiftCardAdminDetail,
  type GiftCardDetailCard,
  type GiftCardPaymentSummary,
} from '../../src/pages/gift-cards/virtual/detail/queries';
import { makeGiftCardRow, makeGiftCardTxn } from './gift-card.mock';

/**
 * Loyalty > Virtual Gift Cards > one card: the card with its artwork and note,
 * the purchase payment, its own ledger and the coin credit its redemption wrote.
 */

export const makeDetailCard = (over: Partial<GiftCardDetailCard> = {}): GiftCardDetailCard => ({
  ...makeGiftCardRow(),
  scope_image_front_url: 'https://cdn.duncit.com/gift/sports-front.jpg',
  scope_image_back_url: 'https://cdn.duncit.com/gift/sports-back.jpg',
  message: 'Happy birthday, Meera!',
  ...over,
});

export const makeDetailPayment = (over: Partial<GiftCardPaymentSummary> = {}): GiftCardPaymentSummary => ({
  id: '6b02a7e5fe77cbb04987fe1b',
  payment_id: 'DPAY-MWRKSGXI1EE90B59',
  invoice_no: 'DUN/2627/000174',
  status: 'SUCCESS',
  gateway: 'RAZORPAY',
  gateway_ref: 'pay_U39hOwzQiUFqHT',
  razorpay_payment_id: 'pay_U39hOwzQiUFqHT',
  razorpay_order_id: 'order_U39IVJblWttbgN',
  subtotal: 1271.19,
  platform_fee_amount: 0,
  gst_amount: 228.81,
  coupon_code: null,
  coupon_discount: 0,
  coins_redeemed: 0,
  total: 1500,
  currency_symbol: '₹',
  user_phone: '+919876543210',
  paid_at: '2026-08-01T10:00:00.000Z',
  created_at: '2026-08-01T09:59:00.000Z',
  issue_step_status: 'DONE',
  email_step_status: 'DONE',
  email_step_detail: '',
  email_step_at: '2026-08-01T10:00:05.000Z',
  ...over,
});

export const makeVirtualDetail = (over: Partial<GiftCardAdminDetail> = {}): GiftCardAdminDetail => ({
  card: makeDetailCard(),
  payment: makeDetailPayment(),
  transactions: [makeGiftCardTxn()],
  coin_credit: null,
  ...over,
});

const typed = (detail: GiftCardAdminDetail) => ({
  __typename: 'GiftCardAdminDetail',
  card: { __typename: 'GiftCard', ...detail.card },
  payment: detail.payment ? { __typename: 'GiftCardPaymentSummary', ...detail.payment } : null,
  transactions: detail.transactions.map((row) => ({ __typename: 'GiftCardTransaction', ...row })),
  coin_credit: detail.coin_credit ? { __typename: 'CoinTransaction', ...detail.coin_credit } : null,
});

export const virtualDetailMock = (id: string, detail: GiftCardAdminDetail | null = makeVirtualDetail()): MockedResponse => ({
  request: { query: GIFT_CARD_ADMIN_DETAIL, variables: { id } },
  result: { data: { giftCardAdminDetail: detail ? typed(detail) : null } },
});

export const virtualDetailErrorMock = (id: string, code?: string): MockedResponse => ({
  request: { query: GIFT_CARD_ADMIN_DETAIL, variables: { id } },
  result: { errors: [new GraphQLError('card read failed', { extensions: code ? { code } : {} })] },
});

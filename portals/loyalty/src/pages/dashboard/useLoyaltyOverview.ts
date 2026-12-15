import { useQuery } from '@apollo/client/react';
import { COIN_ADMIN_STATS, type CoinAdminStats } from '../duncit-coin/queries';
import { GIFT_CARD_ADMIN_STATS, type GiftCardAdminStats } from '../gift-cards/virtual/queries';
import { PHYSICAL_STATS, type PhysicalStats } from '../gift-cards/physical/queries';
import { REFERRAL_ADMIN_STATS, type ReferralAdminStats } from '../referrals/queries';
import { COIN_PAYOUT_CONVERSION_STATS, type PayoutConversionStats } from '../duncit-coin/payout-conversions/queries';

/** Every book the Loyalty home reads, each as its own dashboard reads it. */
export interface LoyaltyOverview {
  coins?: CoinAdminStats;
  cards?: GiftCardAdminStats;
  printed?: PhysicalStats;
  referrals?: ReferralAdminStats;
  /** Coins Duncit converted into pod payouts — all-time, so the month window does not apply. */
  conversions?: PayoutConversionStats;
  /** True while a book has not answered its first read yet. */
  loading: { coins: boolean; cards: boolean; printed: boolean; referrals: boolean; conversions: boolean };
  /** True when any book could not be read — the page says so rather than showing zeros. */
  failed: boolean;
}

/**
 * The four stats reads behind the Loyalty home — the same documents and
 * variables the section dashboards send, so opening one after the other is
 * served from the cache instead of asking the server twice.
 */
export function useLoyaltyOverview(months: number): LoyaltyOverview {
  const options = { variables: { months }, fetchPolicy: 'cache-and-network' as const };
  const coin = useQuery<{ coinAdminStats: CoinAdminStats }>(COIN_ADMIN_STATS, options);
  const virtual = useQuery<{ giftCardAdminStats: GiftCardAdminStats }>(GIFT_CARD_ADMIN_STATS, options);
  const physical = useQuery<{ physicalGiftCardAdminStats: PhysicalStats }>(PHYSICAL_STATS, options);
  const referral = useQuery<{ referralAdminStats: ReferralAdminStats }>(REFERRAL_ADMIN_STATS, options);
  const conversion = useQuery<{ coinPayoutConversionStats: PayoutConversionStats }>(COIN_PAYOUT_CONVERSION_STATS, {
    fetchPolicy: 'cache-and-network',
  });

  const coins = coin.data?.coinAdminStats;
  const cards = virtual.data?.giftCardAdminStats;
  const printed = physical.data?.physicalGiftCardAdminStats;
  const referrals = referral.data?.referralAdminStats;
  const conversions = conversion.data?.coinPayoutConversionStats;

  return {
    coins,
    cards,
    printed,
    referrals,
    conversions,
    loading: {
      coins: coin.loading && !coins,
      cards: virtual.loading && !cards,
      printed: physical.loading && !printed,
      referrals: referral.loading && !referrals,
      conversions: conversion.loading && !conversions,
    },
    failed: Boolean(coin.error || virtual.error || physical.error || referral.error || conversion.error),
  };
}

/** What Duncit owes in rewards, in reward value: 1 coin is worth 1 unit of currency. */
export const totalLiability = ({ coins, cards, printed }: LoyaltyOverview): number | null =>
  coins && cards && printed ? coins.total_outstanding + cards.outstanding_value + printed.outstanding_coins : null;

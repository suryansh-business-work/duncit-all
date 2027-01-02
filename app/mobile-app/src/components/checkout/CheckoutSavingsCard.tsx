import type { ComponentProps } from 'react';
import { YStack } from 'tamagui';

import { CoinTerms } from '@/components/duncit-coin/CoinTerms';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { CoinRedemption } from '@/hooks/useCoinRedemption';

import { CoinRedeemField } from './CoinRedeemField';
import { CouponField } from './CouponField';
import { CouponTotal } from './CouponTotal';

type Props = ComponentProps<typeof CouponField> & {
  /** Absent where Duncit Coins cannot be spent (the shop checkout). */
  coins?: CoinRedemption;
  /** What is left to pay where there are no coins to work it out. */
  payable?: number;
  /** The bill before any coupon or coins — struck through once discounted. */
  originalTotal: number;
};

/**
 * Coupon, coins and what is left to pay — one card, split by a hairline.
 * Shared by the pod and product checkouts so both read the same.
 */
export function CheckoutSavingsCard({
  coins,
  payable,
  originalTotal,
  ...coupon
}: Readonly<Props>) {
  return (
    <SurfaceCard testID="checkout-savings-card" gap={14}>
      <CouponField {...coupon} />
      <YStack height={1} backgroundColor="$borderColor" />
      {coins ? (
        <>
          <CoinRedeemField coins={coins} />
          <CoinTerms place="checkout" />
        </>
      ) : null}
      <CouponTotal
        currency={coupon.currency}
        effectiveTotal={coins?.effectiveTotal ?? payable ?? originalTotal}
        originalTotal={originalTotal}
      />
    </SurfaceCard>
  );
}

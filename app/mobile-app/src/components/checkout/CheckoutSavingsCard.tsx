import { useEffect, useState, type ComponentProps } from 'react';
import { YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { CoinTerms } from '@/components/duncit-coin/CoinTerms';
import type { CoinRedemption } from '@/hooks/useCoinRedemption';
import { useTranslation } from '@/hooks/useTranslation';

import { CheckoutSheet } from './CheckoutSheet';
import { CoinRedeemField } from './CoinRedeemField';
import { CouponField } from './CouponField';
import { CouponTotal } from './CouponTotal';
import { couponsAvailableLabel } from './couponsLabel';
import { RowCard } from './RowCard';
import { SummaryNavRow } from './SummaryNavRow';

type Props = ComponentProps<typeof CouponField> & {
  /** Absent where Duncit Coins cannot be spent (the shop checkout). */
  coins?: CoinRedemption;
  /** What is left to pay where there are no coins to work it out. */
  payable?: number;
  /** The bill before any coupon or coins — struck through once discounted. */
  originalTotal: number;
};

/**
 * Coupon and coins: a row that opens its sheet, or — once applied — the applied
 * state itself, with its Remove. Shared by the pod and product checkouts.
 * mWeb twin: checkout-page/SavingsRows.
 */
export function CheckoutSavingsCard({ coins, payable, originalTotal, ...coupon }: Readonly<Props>) {
  const { t } = useTranslation();
  const [sheet, setSheet] = useState<'coupon' | 'coins' | null>(null);
  const couponApplied = !!coupon.applied?.ok;
  const coinsApplied = !!coins && coins.applied > 0;
  const close = () => setSheet(null);

  // Applying shuts the sheet, and Remove must not bring it back.
  useEffect(() => {
    setSheet(null);
  }, [couponApplied, coinsApplied]);

  const coinsLine = () => {
    if (!coins || coins.balance <= 0) return t('mweb.coin.checkoutNone');
    return t('mweb.coin.checkoutAvailable', { vars: { coins: coins.balance } });
  };

  return (
    <YStack gap={spacing.sm}>
      <RowCard testID="checkout-savings-card">
        {couponApplied ? (
          <YStack paddingVertical={spacing.md} borderTopWidth={1} borderColor="$borderColor">
            <CouponField {...coupon} />
          </YStack>
        ) : (
          <SummaryNavRow
            testID="checkout-row-coupon"
            icon="local-offer"
            title={t('mweb.checkout.couponCode')}
            subtitle={couponsAvailableLabel(t, coupon.available.length)}
            error={coupon.error ?? undefined}
            onPress={() => setSheet('coupon')}
          />
        )}
        {coins && coinsApplied ? (
          <YStack
            paddingVertical={spacing.md}
            gap={spacing.sm}
            borderTopWidth={1}
            borderColor="$borderColor"
          >
            <CoinRedeemField coins={coins} />
            <CoinTerms place="checkout" />
          </YStack>
        ) : null}
        {coins && !coinsApplied ? (
          <SummaryNavRow
            testID="checkout-row-coins"
            icon="monetization-on"
            title={t('mweb.coin.checkoutTitle')}
            subtitle={coinsLine()}
            onPress={() => setSheet('coins')}
          />
        ) : null}
      </RowCard>
      <CouponTotal
        currency={coupon.currency}
        effectiveTotal={coins?.effectiveTotal ?? payable ?? originalTotal}
        originalTotal={originalTotal}
      />
      <CheckoutSheet
        id="coupon"
        open={sheet === 'coupon'}
        title={t('mweb.checkout.couponCode')}
        onClose={close}
      >
        {couponApplied ? null : <CouponField {...coupon} />}
      </CheckoutSheet>
      {coins ? (
        <CheckoutSheet
          id="coins"
          open={sheet === 'coins'}
          title={t('mweb.coin.checkoutTitle')}
          onClose={close}
        >
          {coinsApplied ? null : (
            <>
              <CoinRedeemField coins={coins} />
              <CoinTerms place="checkout" />
            </>
          )}
        </CheckoutSheet>
      ) : null}
    </YStack>
  );
}

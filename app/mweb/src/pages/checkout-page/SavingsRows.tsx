import { useEffect, useState, type ComponentProps } from 'react';
import { Stack } from '@mui/material';
import LocalOfferIcon from '@mui/icons-material/LocalOffer';
import MonetizationOnIcon from '@mui/icons-material/MonetizationOn';
import CoinTerms from '../../components/CoinTerms';
import { useTranslation } from '../../i18n/useTranslation';
import CheckoutSheet from './CheckoutSheet';
import CoinRedeemField from './CoinRedeemField';
import CouponField from './CouponField';
import { couponsAvailableLabel } from './couponsLabel';
import RowCard from './RowCard';
import SummaryNavRow from './SummaryNavRow';
import type { CoinRedemption } from './useCoinRedemption';

interface Props {
  coupon: ComponentProps<typeof CouponField>;
  /** Absent where Duncit Coins cannot be spent (the shop checkout). */
  coins?: CoinRedemption;
}

/** Coupon and coins: a row that opens its sheet, or — once applied — the
 * applied state itself, with its Remove. Native twin: CheckoutSavingsCard. */
export default function SavingsRows({ coupon, coins }: Readonly<Props>) {
  const { t } = useTranslation();
  const [sheet, setSheet] = useState<'coupon' | 'coins' | null>(null);
  const couponApplied = !!coupon.applied?.ok;
  const coinsApplied = !!coins && coins.applied > 0;
  const close = () => setSheet(null);

  // Applying shuts the sheet, and Remove must not bring it back.
  useEffect(() => {
    setSheet(null);
  }, [couponApplied, coinsApplied]);

  return (
    <>
      <RowCard testId="checkout-savings-card">
        {couponApplied ? (
          <Stack sx={{ py: 1.5 }}>
            <CouponField {...coupon} />
          </Stack>
        ) : (
          <SummaryNavRow
            testId="checkout-row-coupon"
            icon={<LocalOfferIcon />}
            title={t('mweb.checkout.couponCode')}
            subtitle={couponsAvailableLabel(t, coupon.available.length)}
            error={coupon.error ?? undefined}
            onClick={() => setSheet('coupon')}
          />
        )}
        {coins && coinsApplied && (
          <Stack sx={{ py: 1.5 }} spacing={1}>
            <CoinRedeemField coins={coins} />
            <CoinTerms place="checkout" />
          </Stack>
        )}
        {coins && !coinsApplied && (
          <SummaryNavRow
            testId="checkout-row-coins"
            icon={<MonetizationOnIcon />}
            title={t('mweb.coin.checkoutTitle')}
            subtitle={
              coins.balance > 0
                ? t('mweb.coin.checkoutAvailable', { vars: { coins: coins.balance } })
                : t('mweb.coin.checkoutNone')
            }
            onClick={() => setSheet('coins')}
          />
        )}
      </RowCard>
      <CheckoutSheet id="coupon" open={sheet === 'coupon'} title={t('mweb.checkout.couponCode')} onClose={close}>
        {!couponApplied && <CouponField {...coupon} />}
      </CheckoutSheet>
      {coins && (
        <CheckoutSheet id="coins" open={sheet === 'coins'} title={t('mweb.coin.checkoutTitle')} onClose={close}>
          {!coinsApplied && (
            <Stack spacing={1}>
              <CoinRedeemField coins={coins} />
              <CoinTerms place="checkout" />
            </Stack>
          )}
        </CheckoutSheet>
      )}
    </>
  );
}

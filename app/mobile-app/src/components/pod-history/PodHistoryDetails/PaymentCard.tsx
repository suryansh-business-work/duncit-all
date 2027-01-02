import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';
import { formatMoney } from '@duncit/utils';

import { RollingNumber } from '@/animations/RollingNumber';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { BookingPayment } from '@/hooks/useBookingFacts';
import { useTranslation } from '@/hooks/useTranslation';

function Line({
  label,
  value,
  strong = false,
}: Readonly<{ label: string; value: string; strong?: boolean }>) {
  return (
    <XStack gap={spacing.sm} justifyContent="space-between">
      <Text
        flexShrink={1}
        fontSize={15}
        fontWeight={strong ? '700' : '500'}
        color={strong ? '$color' : '$muted'}
      >
        {label}
      </Text>
      {/* Only the paid total is strong: its digits roll. */}
      {strong ? (
        <RollingNumber
          value={value}
          fontSize={15}
          lineHeight={20}
          fontWeight="700"
          color="$color"
        />
      ) : (
        <Text fontSize={15} fontWeight="700" color="$color">
          {value}
        </Text>
      )}
    </XStack>
  );
}

/** What was taken off and what was paid, exactly as the payment recorded it —
 * no sum is worked out here. mWeb twin: PaymentCard. */
export function PaymentCard({ payment }: Readonly<{ payment: BookingPayment }>) {
  const { t } = useTranslation();
  const money = (amount: number) => formatMoney(amount, { symbol: payment.currency_symbol });
  return (
    <SurfaceCard
      testID="ph-payment"
      borderRadius={radii.xl}
      padding={spacing.card}
      gap={spacing.md}
    >
      <Text role="heading" fontSize={16} fontWeight="700" color="$color">
        {t('mweb.podHistory.paymentHeading')}
      </Text>
      {payment.coupon_discount > 0 ? (
        <Line
          label={t('mweb.podHistory.discountLabel')}
          value={`− ${money(payment.coupon_discount)}`}
        />
      ) : null}
      {payment.coins_redeemed > 0 ? (
        <Line label={t('mweb.podHistory.coinsUsedLabel')} value={String(payment.coins_redeemed)} />
      ) : null}
      <YStack borderTopWidth={1} borderStyle="dashed" borderColor="$borderColor" />
      <Line strong label={t('mweb.podHistory.paidLabel')} value={money(payment.total)} />
    </SurfaceCard>
  );
}

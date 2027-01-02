import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { formatMoney, showsCountdown, type WalletCoupon } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { CouponCountdown } from './CouponCountdown';

interface Props {
  coupon: WalletCoupon;
  onCopy: (code: string) => void;
}

/** One code: what it takes off, how long it has, and the button that copies it. mWeb twin: coupons-page/CouponCard. */
export function CouponCard({ coupon, onCopy }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { onPrimary } = useThemeColors();
  const title = coupon.offer_title ?? coupon.description;
  const counting = showsCountdown(coupon, Date.now());
  return (
    <SurfaceCard testID={`coupon-${coupon.code}`} padding={spacing.card} gap={8}>
      <XStack alignItems="flex-start" justifyContent="space-between" gap={8}>
        <Text role="heading" flex={1} fontSize={16} fontWeight="600" color="$color">
          {title}
        </Text>
        <YStack
          backgroundColor="$primary"
          borderRadius={999}
          paddingHorizontal={10}
          paddingVertical={4}
        >
          <Text fontSize={12} fontWeight="600" color={onPrimary}>
            {t('mweb.coupons.off', { vars: { pct: coupon.discount_pct } })}
          </Text>
        </YStack>
      </XStack>
      {coupon.offer_message ? (
        <Text fontSize={14} color="$muted">
          {coupon.offer_message}
        </Text>
      ) : null}
      {coupon.min_order_amount > 0 ? (
        <Text fontSize={12} color="$muted">
          {t('mweb.coupons.minOrder', { vars: { amount: formatMoney(coupon.min_order_amount) } })}
        </Text>
      ) : null}
      {counting ? <CouponCountdown endsAt={coupon.ends_at as number} /> : null}
      {!counting && coupon.valid_until ? (
        <Text fontSize={12} color="$muted">
          {t('mweb.coupons.validTill', { vars: { date: formatDateTime(coupon.valid_until) } })}
        </Text>
      ) : null}
      <XStack alignItems="center" gap={8}>
        <XStack
          flex={1}
          alignItems="center"
          minHeight={44}
          paddingHorizontal={16}
          borderRadius={999}
          borderWidth={1.5}
          borderStyle="dashed"
          borderColor="$borderColor"
          backgroundColor="$soft"
        >
          <Text fontWeight="700" letterSpacing={2} color="$color" numberOfLines={1}>
            {coupon.code}
          </Text>
        </XStack>
        <DuncitButton
          testID={`coupon-copy-${coupon.code}`}
          label={t('mweb.coupons.copy')}
          accessibilityLabel={`${t('mweb.coupons.copy')} ${coupon.code}`}
          icon={<MaterialIcons name="content-copy" size={18} color={onPrimary} />}
          onPress={() => onCopy(coupon.code)}
        />
      </XStack>
    </SurfaceCard>
  );
}

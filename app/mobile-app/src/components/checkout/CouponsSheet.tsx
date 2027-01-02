import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { AvailableCoupon } from '@/hooks/useCheckout';

/** The coupon's minimum order as the sheet has always printed it — symbol then
 * amount, hoisted so the row below never nests one template inside another. */
const minOrderAmount = (currency: string, amount: number) => `${currency}${amount}`;

interface Props {
  open: boolean;
  coupons: AvailableCoupon[];
  currency: string;
  onClose: () => void;
  onPick: (code: string) => void;
}

/** Available-coupons sheet for the native checkout — lists active global + pod
 * coupons from the admin panel, each with its own Apply (B2-#3). mWeb twin:
 * checkout-page/CouponsDialog. */
export function CouponsSheet({ open, coupons, currency, onClose, onPick }: Readonly<Props>) {
  const { primary, success } = useThemeColors();
  const { t } = useTranslation();

  return (
    <DuncitDialog
      open={open}
      onClose={onClose}
      testID="coupons-sheet"
      title={t('mweb.checkout.couponsTitle')}
      closeLabel={t('mweb.checkout.couponsClose')}
    >
      {coupons.length === 0 ? (
        <Text testID="coupons-empty" fontSize={13.5} color="$muted" paddingVertical={20}>
          {t('mweb.checkout.couponsEmpty')}
        </Text>
      ) : (
        <YStack gap={24}>
          {coupons.map((coupon) => (
            <YStack key={coupon.id} testID={`coupon-card-${coupon.code}`} gap={8}>
              <XStack alignItems="center" gap={10}>
                <MaterialIcons name="local-offer" size={18} color={primary} />
                <Text flex={1} fontSize={14.5} fontWeight="700" color="$color">
                  {coupon.code}
                </Text>
                <Text
                  fontSize={12}
                  fontWeight="700"
                  color={success}
                  backgroundColor="$soft"
                  paddingHorizontal={10}
                  paddingVertical={4}
                  borderRadius={999}
                  overflow="hidden"
                >
                  {t('mweb.checkout.couponPercentOff', { vars: { pct: coupon.discount_pct } })}
                </Text>
              </XStack>
              <Text fontSize={12} color="$muted">
                {coupon.description ||
                  (coupon.scope === 'POD'
                    ? t('mweb.checkout.couponForPod')
                    : t('mweb.checkout.couponAllPods'))}
                {coupon.min_order_amount > 0
                  ? ` · ${t('mweb.checkout.couponMin', { vars: { amount: minOrderAmount(currency, coupon.min_order_amount) } })}`
                  : ''}
              </Text>
              <DuncitButton
                testID={`coupon-pick-${coupon.code}`}
                label={t('mweb.checkout.couponApply')}
                accessibilityLabel={t('mweb.checkout.couponPickAria', {
                  vars: { code: coupon.code },
                })}
                onPress={() => onPick(coupon.code)}
                variant="soft"
                tone="neutral"
                fullWidth
              />
            </YStack>
          ))}
        </YStack>
      )}
    </DuncitDialog>
  );
}

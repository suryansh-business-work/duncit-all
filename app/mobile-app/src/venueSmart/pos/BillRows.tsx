import { useThemeColors } from '@/hooks/useThemeColors';
import { MaterialIcons } from '@expo/vector-icons';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { Text, XStack, YStack } from 'tamagui';

import { RiseItem } from '@/animations/RiseItem';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { VsPosBillsQuery } from '@/generated/graphql/graphql';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';

import { billTitle, isLiveBill, typeLabel } from './billText';
import { money } from './money';
import { usePosNav } from './posNav';

type Bill = VsPosBillsQuery['venuePosOrders']['items'][number];

/** Under the bill's number: what is still to pay on a part-paid one, when a closed one was rung up, or its type. */
function useBillHint() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  return (bill: Bill) => {
    const type = typeLabel(t, bill.type);
    if (!isLiveBill(bill.status)) return `${type} · ${formatDateTime(bill.created_at)}`;
    if (bill.due_paise < bill.total_paise)
      return t('venueSmartPos.home.stillDue', { vars: { amount: money(bill.due_paise) } });
    return type;
  };
}

/** The bills of one tab; tap one to open it. */
export function BillRows({ bills }: Readonly<{ bills: readonly Bill[] }>) {
  const { t } = useTranslation();
  const navigation = usePosNav();
  const hintOf = useBillHint();
  const { muted } = useThemeColors();
  return (
    <SurfaceCard paddingVertical={8}>
      {bills.map((bill, index) => {
        const title = billTitle(t, bill);
        return (
          <RiseItem key={bill.id} index={index}>
            <XStack
              testID={`pos-bill-${bill.id}`}
              role="button"
              aria-label={t('venueSmartPos.home.openBill', { vars: { bill: title } })}
              tabIndex={0}
              onPress={() => navigation.navigate('VenueSmartPosBill', { orderId: bill.id })}
              pressStyle={PRESS_STYLE.row}
              alignItems="center"
              gap={12}
              minHeight={68}
              paddingVertical={12}
              borderTopWidth={index === 0 ? 0 : 1}
              borderColor="$borderColor"
            >
              <YStack flex={1} gap={2}>
                <Text fontSize={16} fontWeight="700" color="$color">
                  {title}
                </Text>
                <Text fontSize={13} color="$muted">
                  {hintOf(bill)}
                </Text>
              </YStack>
              <Text fontSize={17} fontWeight="800" color="$color">
                {money(bill.total_paise)}
              </Text>
              <MaterialIcons name="chevron-right" size={20} color={muted} aria-hidden />
            </XStack>
          </RiseItem>
        );
      })}
    </SurfaceCard>
  );
}

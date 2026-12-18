import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { DuncitButton } from '@/components/DuncitButton';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { money } from './money';

export type PayMethod = 'UPI' | 'CASH' | 'CARD';

/** What to open: a method's step, or a waiting UPI QR again. */
export type PayStep = {
  method: PayMethod;
  amount: number;
  paymentId?: string;
  /** The items it is for, when the bill is split by item. */
  lineIds?: string[];
} | null;

const ICONS: Record<PayMethod, ComponentProps<typeof MaterialIcons>['name']> = {
  UPI: 'qr-code-2',
  CASH: 'payments',
  CARD: 'credit-card',
};

function MethodTile({
  method,
  onPick,
}: Readonly<{ method: PayMethod; onPick: (method: PayMethod) => void }>) {
  const { t } = useTranslation();
  const { primary } = useThemeColors();
  const label = t(`venueSmartPos.method.${method}`);
  return (
    <XStack
      testID={`pos-pay-${method}`}
      role="button"
      aria-label={label}
      tabIndex={0}
      onPress={() => onPick(method)}
      pressStyle={PRESS_STYLE.surface}
      minHeight={72}
      alignItems="center"
      gap={14}
      padding={16}
      borderRadius={20}
      borderWidth={1}
      borderColor="$cardBorder"
      backgroundColor="$surface"
    >
      <MaterialIcons name={ICONS[method]} size={30} color={primary} />
      <YStack flex={1} gap={2}>
        <Text fontSize={18} fontWeight="700" color="$color">
          {label}
        </Text>
        <Text fontSize={13} color="$muted">
          {t(`venueSmartPos.method.${method}Hint`)}
        </Text>
      </YStack>
    </XStack>
  );
}

interface Props {
  due: number;
  /** What this payment takes (the whole due, or one share). */
  amount: number;
  upi: boolean;
  card: boolean;
  onPick: (method: PayMethod) => void;
}

/** How the guest pays: only the methods that are switched on. A bill with nothing to pay just closes. */
export function PayMethods({ due, amount, upi, card, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  if (due === 0) {
    return (
      <DuncitButton
        testID="pos-pay-zero"
        label={t('venueSmartPos.pay.closeZero')}
        size="lg"
        fullWidth
        onPress={() => onPick('CASH')}
      />
    );
  }
  return (
    <YStack gap={10}>
      <Text fontSize={15} fontWeight="700" color="$color" role="heading">
        {t('venueSmartPos.pay.how', { vars: { amount: money(amount) } })}
      </Text>
      {upi ? <MethodTile method="UPI" onPick={onPick} /> : null}
      <MethodTile method="CASH" onPick={onPick} />
      {card ? <MethodTile method="CARD" onPick={onPick} /> : null}
    </YStack>
  );
}

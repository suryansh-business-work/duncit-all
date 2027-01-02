import type { ComponentProps } from 'react';
import type { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import { IconDisc } from '@/studio/components/IconDisc';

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
  const label = t(`venueSmartPos.method.${method}`);
  return (
    <YStack
      testID={`pos-pay-${method}`}
      role="button"
      aria-label={label}
      tabIndex={0}
      onPress={() => onPick(method)}
      pressStyle={PRESS_STYLE.surface}
      flex={1}
      minHeight={72}
      alignItems="center"
      gap={8}
      padding={12}
      borderRadius={20}
      borderWidth={1}
      borderColor="$cardBorder"
      backgroundColor="$surface"
    >
      <IconDisc name={ICONS[method]} />
      <Text fontSize={16} fontWeight="700" color="$color" textAlign="center">
        {label}
      </Text>
      <Text fontSize={12} color="$muted" textAlign="center">
        {t(`venueSmartPos.method.${method}Hint`)}
      </Text>
    </YStack>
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
    <YStack gap={8}>
      <Text fontSize={15} fontWeight="700" color="$color" role="heading">
        {t('venueSmartPos.pay.how', { vars: { amount: money(amount) } })}
      </Text>
      <XStack gap={8} alignItems="stretch">
        {upi ? <MethodTile method="UPI" onPick={onPick} /> : null}
        <MethodTile method="CASH" onPick={onPick} />
        {card ? <MethodTile method="CARD" onPick={onPick} /> : null}
      </XStack>
    </YStack>
  );
}

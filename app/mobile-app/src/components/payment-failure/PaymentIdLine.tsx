import { useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { logs } from '@duncit/logs';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * Razorpay's payment id — selectable and copyable — the reference a buyer
 * reads out to their bank or quotes in a deduction claim. Twin of mWeb's
 * PaymentIdLine (rule 27).
 */
export function PaymentIdLine({ paymentId }: Readonly<{ paymentId: string }>) {
  const { t } = useTranslation();
  const { accent } = useThemeColors();
  const [copied, setCopied] = useState(false);

  const copy = () => {
    Clipboard.setStringAsync(paymentId)
      .then(() => setCopied(true))
      .catch((error: unknown) => {
        logs.mobileApp.warn('PaymentFailure', 'copyTransactionId', { error });
        setCopied(false);
      });
  };

  return (
    <XStack alignItems="center" gap={spacing.md} testID="payment-transaction-id">
      <XStack
        pressStyle={PRESS_STYLE.control}
        testID="payment-transaction-id-copy"
        role="button"
        tabIndex={0}
        aria-label={t('mweb.payment.copyTransactionId')}
        hitSlop={11}
        padding={4}
        borderRadius={999}
        onPress={copy}
      >
        <MaterialIcons name="content-copy" size={20} color={accent} />
      </XStack>
      <YStack flex={1} minWidth={0} gap={2}>
        <Text selectable fontSize={13} fontWeight="600" color="$color">
          {t('mweb.payment.transactionIdLabel', { vars: { id: paymentId } })}
        </Text>
        <Text
          testID={copied ? 'payment-transaction-id-copied' : 'payment-transaction-id-caption'}
          aria-live="polite"
          fontSize={11}
          color={copied ? '$success' : '$muted'}
        >
          {copied ? t('mweb.payment.transactionIdCopied') : t('mweb.payment.copyTransactionId')}
        </Text>
      </YStack>
    </XStack>
  );
}

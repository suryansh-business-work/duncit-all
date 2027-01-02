import type { ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import type { DeliveryQuoteStatus } from '@duncit/utils';

import { DeliveryQuoteNotice } from '@/components/checkout/DeliveryQuoteNotice';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  errorMessage?: string | null;
  deliveryStatus: DeliveryQuoteStatus;
  onRetryDelivery?: () => void;
  label: string;
  loading?: boolean;
  disabled: boolean;
  onPress: () => void;
  /** What the gateway does and what paying agrees to. */
  note: ReactNode;
  /** Pinned under the page's scroll rather than drawn in the form. */
  pinned: boolean;
}

/** The foot of a checkout: why Pay cannot go, the button, and what it means.
 * mWeb twin: checkout-page/PayBar. */
export function CheckoutPayBar({
  errorMessage,
  deliveryStatus,
  onRetryDelivery,
  label,
  loading,
  disabled,
  onPress,
  note,
  pinned,
}: Readonly<Props>) {
  const { onPrimary } = useThemeColors();
  return (
    <YStack
      testID="checkout-pay-bar"
      gap={spacing.sm}
      {...(pinned
        ? {
            paddingHorizontal: spacing.screen,
            paddingVertical: spacing.md,
            backgroundColor: '$surface',
            borderTopWidth: 1,
            borderColor: '$borderColor',
          }
        : {})}
    >
      {errorMessage ? (
        <Text testID="checkout-error" role="alert" fontSize={14} color="$danger">
          {errorMessage}
        </Text>
      ) : null}
      <DeliveryQuoteNotice status={deliveryStatus} onRetry={onRetryDelivery} />
      <PrimaryButton
        testID="checkout-submit"
        label={label}
        loading={loading}
        disabled={disabled}
        onPress={onPress}
        icon={<MaterialIcons name="lock" size={20} color={onPrimary} />}
      />
      <Text fontSize={11} color="$muted" textAlign="center">
        {note}
      </Text>
    </YStack>
  );
}

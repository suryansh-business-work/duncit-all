import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';

import { WholePicture } from '@/components/WholePicture';

interface Props {
  image?: string | null;
  title: string;
  /** "Pod booking · 2 seats". */
  kind: string;
  seatsText: string;
  whenWhere: string;
  amount: string;
}

/** The booking in one line: its picture, its name, its seats and what it costs.
 * mWeb twin: checkout-page/OrderSummaryHeader. */
export function OrderSummaryHeader({
  image,
  title,
  kind,
  seatsText,
  whenWhere,
  amount,
}: Readonly<Props>) {
  return (
    <XStack gap={spacing.md} alignItems="center">
      {image ? (
        <YStack width={64} height={64} borderRadius={radii.xs} overflow="hidden">
          <WholePicture uri={image} />
        </YStack>
      ) : null}
      <YStack flex={1} minWidth={0}>
        <Text fontSize={16} fontWeight="600" color="$color" numberOfLines={1}>
          {title}
        </Text>
        {whenWhere ? (
          <Text fontSize={13} color="$muted">
            {whenWhere}
          </Text>
        ) : null}
        <Text testID="order-summary-seats" fontSize={13} color="$muted">
          {kind ? `${kind} · ${seatsText}` : seatsText}
        </Text>
      </YStack>
      <Text testID="order-summary-amount" fontSize={15} fontWeight="700" color="$color">
        {amount}
      </Text>
    </XStack>
  );
}

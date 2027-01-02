import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { describeCommissionOffer, type CommissionOfferKind } from '@duncit/utils';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { useCommissionOffers } from '@/hooks/useCommissionOffers';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  /** A host's own offers, or one venue's. */
  kind: CommissionOfferKind;
  venueId?: string | null;
  /** Side padding, on a screen that gives its sections none. */
  inset?: boolean;
}

function Banner({ kind, venueId, inset = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const { success } = useThemeColors();
  const offers = useCommissionOffers(kind, venueId);
  if (offers.length === 0) return null;
  return (
    <YStack
      testID="commission-offer-banner"
      aria-live="polite"
      gap={8}
      paddingHorizontal={inset ? spacing.screen : 0}
      paddingTop={inset ? 12 : 0}
    >
      {offers.map((offer) => {
        const copy = describeCommissionOffer(offer, t, formatDate);
        return (
          <XStack
            key={copy.id}
            testID="commission-offer-banner-row"
            gap={8}
            alignItems="flex-start"
            backgroundColor="$successSoft"
            borderRadius={14}
            padding={12}
          >
            <MaterialIcons name="celebration" size={18} color={success} />
            <YStack flex={1} gap={4}>
              <Text fontSize={14} fontWeight="700" color="$color">
                {copy.title}
              </Text>
              <Text fontSize={13} fontWeight="600" color="$color">
                {copy.benefit}
              </Text>
              {copy.description ? (
                <Text fontSize={13} color="$color">
                  {copy.description}
                </Text>
              ) : null}
              <Text fontSize={12} color="$muted">
                {copy.remaining} · {copy.when}
              </Text>
            </YStack>
          </XStack>
        );
      })}
    </YStack>
  );
}

/**
 * The Loyalty commission offers a host (or a venue) holds: what Duncit does not
 * charge, on how many pods and until when. Nothing without one. Its own
 * boundary: a fault here must never take the screen down. mWeb twin:
 * components/commission-offer/CommissionOfferBanner.
 */
export function CommissionOfferBanner(props: Readonly<Props>) {
  return (
    <ErrorBoundary>
      <Banner {...props} />
    </ErrorBoundary>
  );
}

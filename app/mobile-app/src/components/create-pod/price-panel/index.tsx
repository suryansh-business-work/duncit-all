import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { buildEarningsSplit, buildEarningsStatement, formatStatementMoney } from '@duncit/utils';

import { SectionHeader } from '@/components/SectionHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { CreatePodFinance } from '../create-pod.types';
import { CommissionOfferNote } from './CommissionOfferNote';
import { EarningsRange } from './EarningsRange';
import { EarningsSplitAccordion } from './EarningsSplitAccordion';
import type { PodPricingState } from './usePodPricing';

interface Props {
  finance: CreatePodFinance;
  /** Step 4's shared money state — the stepper owns it so this panel and the
   * Create Pod button read the exact same projection and guards. */
  pricing: PodPricingState;
}

/** The host's final calculation for a pod — the server-computed earnings, billed
 * on PAYABLE spots (total − 1, the host's own seat is free) with the venue's
 * fixed slot price deducted once. Charges are grouped in a collapsible tree and
 * the payout card is the strongest element. mWeb twin. */
export function PricePanel({ finance, pricing }: Readonly<Props>) {
  const { projection, waterfall, isLoading, venuePicked, ready, hostOnly, podAmount, noOfSpots } =
    pricing;
  const { success } = useThemeColors();
  const { t } = useTranslation();
  const symbol = finance.currency_symbol;
  // ONE currency format everywhere on the card: ₹X,XXX.XX (en-IN grouping).
  const money = (value: number) => formatStatementMoney(value, symbol);
  const statement = waterfall
    ? buildEarningsStatement(waterfall, { has_venue: venuePicked, symbol, t })
    : null;

  return (
    <SurfaceCard testID="create-pod-price-panel" gap={12}>
      <SectionHeader title={t('mweb.createPod.potentialEarnings')} />
      {noOfSpots > 0 ? (
        <XStack
          testID="price-panel-host-free-note"
          gap={8}
          alignItems="flex-start"
          backgroundColor="$successSoft"
          borderRadius={14}
          padding={12}
        >
          <MaterialIcons name="info-outline" size={16} color={success} />
          <Text flex={1} fontSize={13} color="$color">
            {t('mweb.createPod.hostFreeNote')}
          </Text>
        </XStack>
      ) : null}
      {ready ? null : (
        <Text fontSize={13} color="$muted">
          {t('mweb.createPod.previewPrompt')}
        </Text>
      )}
      {hostOnly ? (
        <Text testID="price-panel-host-only" fontSize={13} color="$muted">
          {t('mweb.createPod.hostOnlyPod')}
        </Text>
      ) : null}
      {ready && isLoading ? (
        <Spinner
          role="progressbar"
          aria-label={t('mweb.a11y.loading')}
          testID="create-pod-earnings-loading"
          size="small"
          color="$primary"
        />
      ) : null}
      {/* Hide the previous waterfall while a new amount is loading, so stale
          money rows never render beside labels built from the live inputs. */}
      {ready && projection && waterfall && statement && !isLoading ? (
        <YStack gap={12} testID="create-pod-earnings">
          <YStack gap={2}>
            <XStack justifyContent="space-between" gap={12}>
              <Text fontSize={14} fontWeight="600" color="$color" flexShrink={1}>
                {t('mweb.createPod.totalCollection', {
                  vars: { price: money(podAmount), spots: projection.payable_spots },
                })}
              </Text>
              <Text fontSize={14} fontWeight="700" color="$success">
                {money(waterfall.amount)}
              </Text>
            </XStack>
            <Text testID="price-panel-included-gst" fontSize={12} color="$muted">
              {statement.collection.included_gst_note}
            </Text>
          </YStack>
          <CommissionOfferNote projection={projection} money={money} />
          <EarningsRange projection={projection} money={money} />
          <EarningsSplitAccordion
            split={buildEarningsSplit(waterfall, { symbol, t, viewer: 'host' })}
            money={money}
            venueShortfall={pricing.venueShortfall}
          />
        </YStack>
      ) : null}
      <Text testID="price-panel-estimate-note" fontSize={12} color="$muted">
        {t('mweb.createPod.earningsEstimateNote')}
      </Text>
    </SurfaceCard>
  );
}

export { isVenueShortfall, totalPodValue, usePodPricing } from './usePodPricing';
export type { PodPricingInput, PodPricingState } from './usePodPricing';
export { FreePodNote } from './FreePodNote';
export { SuggestedPriceLink } from './SuggestedPriceLink';
export { SuggestedPricesModal } from './SuggestedPricesModal';
export { ViabilityNotice } from './ViabilityNotice';

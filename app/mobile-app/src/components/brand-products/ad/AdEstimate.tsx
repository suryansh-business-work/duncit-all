import { Spinner, Text, XStack, YStack } from 'tamagui';
import {
  AD_PRICING_KEY_BY_POSITION,
  adPositionLabel,
  formatAdCost,
  type AdPosition,
  type AdPricing,
} from '@duncit/forms/schemas';

import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  pricing: AdPricing | null;
  /** The prices could not be read: the estimate says so and offers another try. */
  error: string | null;
  onRetry: () => void;
  position: AdPosition;
  days: number;
}

function Line({ label, value, bold }: Readonly<{ label: string; value: string; bold?: boolean }>) {
  const weight = bold ? '700' : '400';
  return (
    <XStack justifyContent="space-between" gap={12}>
      <Text flex={1} fontSize={13} fontWeight={weight} color={bold ? '$color' : '$muted'}>
        {label}
      </Text>
      <Text fontSize={13} fontWeight={weight} color="$color">
        {value}
      </Text>
    </XStack>
  );
}

/** What the ad will cost: the placement's price a day × how long it runs. Web twin: EstimateCard. */
export function AdEstimate({ pricing, error, onRetry, position, days }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!pricing) {
    if (error)
      return <LoadErrorNotice testID="ad-estimate-error" message={error} onRetry={onRetry} />;
    return (
      <Spinner
        role="progressbar"
        aria-label={t('mweb.a11y.loading')}
        color="$primary"
        testID="ad-estimate-loading"
      />
    );
  }
  const perDay = pricing[AD_PRICING_KEY_BY_POSITION[position]];
  const cost = (amount: number) => formatAdCost(amount, pricing.currency_symbol);
  return (
    <YStack
      gap={8}
      padding={12}
      borderRadius={14}
      backgroundColor="$soft"
      role="status"
      testID="ad-estimate"
    >
      <Text role="heading" fontSize={14} fontWeight="700" color="$color">
        {t('adRequest.estimate.title')}
      </Text>
      <Line
        label={t('adRequest.estimate.perDay', {
          vars: { position: adPositionLabel(position, t) },
        })}
        value={cost(perDay)}
      />
      <Line label={t('adRequest.estimate.duration')} value={t('adRequest.days', { count: days })} />
      <Line label={t('adRequest.estimate.total')} value={cost(perDay * days)} bold />
      <Text fontSize={12} color="$muted">
        {t('adRequest.estimate.footnote')}
      </Text>
    </YStack>
  );
}

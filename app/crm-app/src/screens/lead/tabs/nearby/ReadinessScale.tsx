import { Text, XStack, YStack } from 'tamagui';
import {
  NEARBY_BAND_HINT_KEY,
  NEARBY_BAND_KEY,
  NEARBY_BANDS,
  NEARBY_LEVELS,
  nearbyBand,
  nearbyShade,
} from '@duncit/utils';

import { RADII } from '@/constants/design';
import { useBandColors } from '@/features/nearby/useBandColors';
import { useTranslation } from '@/hooks/useTranslation';

const STEP_HEIGHT = 20;
const PICKED_HEIGHT = 28;

/** The benchmark: twelve shades from the palest to the deepest, the zone's own one ringed, and what each colour means. */
export function ReadinessScale({ level }: Readonly<{ level: number }>) {
  const { t } = useTranslation();
  const colors = useBandColors();
  return (
    <YStack gap="$2" testID="nearby-scale">
      <Text fontWeight="700" role="heading">
        {t('strategic.nearby.readiness.scale')}
      </Text>
      <XStack gap="$1" alignItems="flex-end">
        {NEARBY_LEVELS.map((step) => (
          <YStack
            key={step}
            accessible
            aria-label={t('strategic.nearby.readiness.shade', {
              vars: { level: step, band: t(NEARBY_BAND_KEY[nearbyBand(step)]) },
            })}
            aria-selected={step === level}
            flex={1}
            height={step === level ? PICKED_HEIGHT : STEP_HEIGHT}
            borderRadius={RADII.sm}
            borderWidth={step === level ? 2 : 1}
            borderColor={step === level ? '$color' : '$borderColor'}
            style={{ backgroundColor: nearbyShade(step, colors) }}
            testID={`nearby-shade-${step}`}
          />
        ))}
      </XStack>
      {NEARBY_BANDS.map((band) => (
        <YStack key={band}>
          <Text fontSize="$2" fontWeight="700">
            {t(NEARBY_BAND_KEY[band])}
          </Text>
          <Text fontSize="$2" color="$muted">
            {t(NEARBY_BAND_HINT_KEY[band])}
          </Text>
        </YStack>
      ))}
      <Text fontSize="$2" color="$muted">
        {t('strategic.nearby.readiness.rule')}
      </Text>
    </YStack>
  );
}

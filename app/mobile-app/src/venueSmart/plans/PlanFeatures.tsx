import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import {
  isFeatureComingSoon,
  planHasFeature,
  VENUE_PLAN_GROUPS,
  type VenuePlanFeature,
  type VenuePlanKey,
} from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  /** The plan the venue is on. */
  plan: VenuePlanKey;
  /** The features Duncit has switched on. */
  live: readonly string[];
}

function FeatureRow({ feature, plan, live }: Readonly<Props & { feature: VenuePlanFeature }>) {
  const { t } = useTranslation();
  const { success, muted } = useThemeColors();
  const included = planHasFeature(plan, feature);
  const note = [
    included ? t('venuePlans.included') : t(`venuePlans.plans.${feature.from}.name`),
    isFeatureComingSoon(feature, live) ? t('venuePlans.comingSoon') : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <XStack testID={`venue-plan-feature-${feature.key}`} gap={12} alignItems="flex-start">
      <MaterialIcons
        name={included ? 'check-circle' : 'lock-outline'}
        size={20}
        color={included ? success : muted}
      />
      <YStack flex={1} gap={2}>
        <Text fontSize={15} fontWeight="600" color="$color">
          {t(`venuePlans.features.${feature.key}.title`)}
        </Text>
        <Text fontSize={13} color="$muted">
          {t(`venuePlans.features.${feature.key}.text`)}
        </Text>
        <Text fontSize={12} fontWeight="600" color="$muted">
          {note}
        </Text>
      </YStack>
    </XStack>
  );
}

/** Every feature in plain words, grouped: in this venue's plan, or the plan it belongs to. */
export function PlanFeatures({ plan, live }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <>
      {VENUE_PLAN_GROUPS.map((group) => (
        <SurfaceCard key={group.key} testID={`venue-plan-group-${group.key}`} gap={14}>
          <Text role="heading" fontSize={16} fontWeight="700" color="$color">
            {t(`venuePlans.groups.${group.key}`)}
          </Text>
          {group.features.map((feature) => (
            <FeatureRow key={feature.key} feature={feature} plan={plan} live={live} />
          ))}
        </SurfaceCard>
      ))}
    </>
  );
}

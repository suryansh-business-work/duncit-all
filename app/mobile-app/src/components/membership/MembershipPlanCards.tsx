import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';
import type { MembershipPlanShape } from './types';

/** One tier's card. Hoisted to module scope so the list below stays a plain
 * map (S6478); the accent arrives as a prop rather than being recomputed. The
 * tier's own admin-set colour marks its name; the card is the calm surface. */
function PlanCard({ plan, accent }: Readonly<{ plan: MembershipPlanShape; accent: string }>) {
  return (
    <SurfaceCard testID={`membership-plan-${plan.key}`} gap={8}>
      <XStack alignItems="center" justifyContent="space-between" gap={8} flexWrap="wrap">
        <Text role="heading" fontSize={14} fontWeight="600" color={accent}>
          {plan.name}
        </Text>
        {plan.badge_label ? (
          <XStack
            height={22}
            paddingHorizontal={8}
            alignItems="center"
            borderRadius={999}
            backgroundColor="$soft"
          >
            <Text fontSize={11} fontWeight="600" color="$muted">
              {plan.badge_label}
            </Text>
          </XStack>
        ) : null}
      </XStack>

      <Text fontSize={24} fontWeight="700" color="$color">
        {plan.price_label}
      </Text>
      {plan.price_note ? (
        <Text fontSize={12} color="$muted">
          {plan.price_note}
        </Text>
      ) : null}
      {plan.tagline ? (
        <Text fontSize={14} color="$muted">
          {plan.tagline}
        </Text>
      ) : null}

      {/* Disabled throughout — membership is announced here, not sold. */}
      <XStack
        role="button"
        aria-disabled
        marginTop={8}
        height={44}
        alignItems="center"
        justifyContent="center"
        borderRadius={999}
        borderWidth={1}
        borderColor="$borderColor"
        opacity={0.55}
      >
        <Text fontSize={14} fontWeight="600" color="$muted">
          {plan.cta_label}
        </Text>
      </XStack>
    </SurfaceCard>
  );
}

/** The tier cards, one full-width card under the other — RN twin of mWeb's
 * <PlanCards/>. */
export function MembershipPlanCards({
  plans,
}: Readonly<{ plans: readonly MembershipPlanShape[] }>) {
  const { t } = useTranslation();
  return (
    <YStack testID="membership-plans" gap={spacing.cardGap} paddingHorizontal={spacing.screen}>
      {plans.map((plan) => (
        <PlanCard key={plan.id} plan={plan} accent={plan.accent_color || '$accent'} />
      ))}
      <Text fontSize={12} color="$muted">
        {t('mweb.membership.ctaDisabledHint')}
      </Text>
    </YStack>
  );
}

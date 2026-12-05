import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { crmFunnelPercent, crmFunnelPhaseGroups, crmFunnelSteps } from '@duncit/utils';

import { MOBILE, RADII } from '@/constants/design';
import type { FunnelStep } from '@/features/leads-funnel/funnelTiles';
import { phaseKey } from '@/features/leads-funnel/stageCopy';
import { STAGE_TONE } from '@/features/leads-funnel/stageTone';
import { useTranslation } from '@/hooks/useTranslation';
import { StageBadge } from './StageBadge';

interface Props {
  stages: readonly FunnelStep[];
  bottleneck: string | null;
}

/** The share that came on from the step above, drawn between two steps; as on the portal, "not enough data" when it cannot be worked out. */
function StepConversion({ rate, testID }: Readonly<{ rate: number | null; testID: string }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const percent = crmFunnelPercent(rate);
  return (
    <XStack alignItems="center" justifyContent="center" gap="$1" testID={testID}>
      <MaterialIcons name="arrow-downward" size={14} color={theme.muted?.val} />
      <Text color="$muted" fontSize="$2">
        {percent === null
          ? t('crmFunnel.common.noValue')
          : t('crmFunnel.funnel.step.conversion', { vars: { percent } })}
      </Text>
    </XStack>
  );
}

/** One step: as wide as the share of leads that reached it, in its stage's colour. */
function Step({
  step,
  width,
  bottleneck,
}: Readonly<{ step: FunnelStep; width: number; bottleneck: boolean }>) {
  const { t } = useTranslation();
  const colors = STAGE_TONE[step.tone];
  const badges = step.stale > 0 || step.lost_here > 0 || bottleneck;
  return (
    <YStack alignItems="center" gap="$1">
      <YStack
        width={`${width}%`}
        minHeight={MOBILE.touch}
        justifyContent="center"
        alignItems="center"
        paddingHorizontal="$2"
        paddingVertical="$1.5"
        borderRadius={RADII.sm}
        borderWidth={1}
        borderLeftWidth={4}
        borderColor={`$${colors.edge}`}
        backgroundColor={colors.wash}
        accessible
        aria-label={t('crmFunnel.funnel.step.aria', {
          vars: { name: step.name, reached: step.reached, current: step.current },
        })}
        testID={`funnel-step-${step.id}`}
      >
        <Text fontWeight="700" color="$color" numberOfLines={1} textAlign="center">
          {step.name}
        </Text>
        <Text fontSize="$2" color="$color" textAlign="center">
          {t('crmFunnel.funnel.step.reached', { vars: { count: step.reached } })}
        </Text>
      </YStack>
      {badges ? (
        <XStack flexWrap="wrap" justifyContent="center" gap="$1.5">
          {/* The portal's order and colours: stale and lost as plain counts, the bottleneck as a warning. */}
          {step.stale > 0 ? (
            <StageBadge
              label={t('crmFunnel.funnel.step.stale', { vars: { count: step.stale } })}
              tone="NEUTRAL"
              icon="schedule"
              testID={`funnel-stale-${step.id}`}
            />
          ) : null}
          {step.lost_here > 0 ? (
            <StageBadge
              label={t('crmFunnel.funnel.step.lostHere', { vars: { count: step.lost_here } })}
              tone="NEUTRAL"
              icon="trending-down"
              testID={`funnel-lost-${step.id}`}
            />
          ) : null}
          {bottleneck ? (
            <StageBadge
              label={t('crmFunnel.funnel.step.bottleneck')}
              tone="WARNING"
              icon="warning-amber"
              testID={`funnel-bottleneck-${step.id}`}
            />
          ) : null}
        </XStack>
      ) : null}
    </YStack>
  );
}

/**
 * The funnel itself: centred steps, each as wide as the share of leads that
 * reached it (crmFunnelSteps, the portal's own widths), the conversion from
 * the step above between them, and the steps of each funnel half bracketed
 * under its name (Marketing, Sales).
 */
export function FunnelChart({ stages, bottleneck }: Readonly<Props>) {
  const { t } = useTranslation();
  const steps = crmFunnelSteps(stages);
  const groups = crmFunnelPhaseGroups(stages);
  return (
    <YStack
      gap="$3"
      role="list"
      aria-label={t('crmFunnel.funnel.chartAria', { vars: { count: stages.length } })}
      testID="funnel-chart"
    >
      {groups.map((group) => (
        <YStack
          key={`${group.phase}-${group.from}`}
          gap="$1.5"
          paddingLeft="$2"
          borderLeftWidth={2}
          borderColor="$borderColor"
          testID={`funnel-phase-${group.from}`}
        >
          <Text
            color="$muted"
            fontSize="$1"
            fontWeight="700"
            letterSpacing={0.4}
            textTransform="uppercase"
            role="heading"
          >
            {t(phaseKey(group.phase))}
          </Text>
          {steps.slice(group.from, group.to + 1).map((step, offset) => (
            <YStack key={step.id} gap="$1.5">
              {group.from + offset > 0 ? (
                <StepConversion
                  rate={step.conversion_from_previous}
                  testID={`funnel-conversion-${step.id}`}
                />
              ) : null}
              <Step step={step} width={step.width} bottleneck={step.name === bottleneck} />
            </YStack>
          ))}
        </YStack>
      ))}
    </YStack>
  );
}

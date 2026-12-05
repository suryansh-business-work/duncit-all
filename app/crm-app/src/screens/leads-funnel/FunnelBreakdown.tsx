import { Text, XStack, YStack } from 'tamagui';

import { Card } from '@/components/Card';
import { StatGrid } from '@/components/StatGrid';
import { RADII } from '@/constants/design';
import {
  daysText,
  percentText,
  type FunnelData,
  type FunnelStep,
} from '@/features/leads-funnel/funnelTiles';
import { OUTCOME_KEY, phaseKey } from '@/features/leads-funnel/stageCopy';
import { STAGE_TONE } from '@/features/leads-funnel/stageTone';
import { useTranslation } from '@/hooks/useTranslation';
import { StageBadge } from './StageBadge';

/** A colour dot beside a stage's name, its tone at a glance. */
function ToneDot({ tone }: Readonly<{ tone: FunnelStep['tone'] }>) {
  return (
    <YStack
      width={10}
      height={10}
      borderRadius={RADII.pill}
      backgroundColor={`$${STAGE_TONE[tone].edge}`}
      accessibilityElementsHidden
    />
  );
}

/** One stage's numbers — a row of the portal's stage-by-stage table, as a card. */
function StageCard({ step }: Readonly<{ step: FunnelStep }>) {
  const { t } = useTranslation();
  const col = (key: string, label: string, value: string | number) => ({ key, label, value });
  return (
    <YStack
      gap="$2"
      padding="$3"
      borderRadius={RADII.md}
      borderWidth={1}
      borderColor="$borderColor"
      testID={`funnel-stage-card-${step.id}`}
    >
      <XStack alignItems="center" gap="$2" flexWrap="wrap">
        <ToneDot tone={step.tone} />
        <Text fontWeight="700" flexShrink={1}>
          {step.name}
        </Text>
        <StageBadge label={t(phaseKey(step.phase))} tone="NEUTRAL" />
        {step.outcome === 'OPEN' ? null : (
          <StageBadge label={t(OUTCOME_KEY[step.outcome])} tone={step.tone} />
        )}
      </XStack>
      <StatGrid
        items={[
          col('current', t('crmFunnel.funnel.table.current'), step.current),
          col('reached', t('crmFunnel.funnel.table.reached'), step.reached),
          col(
            'conversion',
            t('crmFunnel.funnel.table.conversion'),
            percentText(t, step.conversion_from_previous),
          ),
          col('dropOff', t('crmFunnel.funnel.table.dropOff'), step.drop_off),
          col('lostHere', t('crmFunnel.funnel.table.lostHere'), step.lost_here),
          col('stale', t('crmFunnel.funnel.table.stale'), step.stale),
          col('avgDays', t('crmFunnel.funnel.table.avgDays'), daysText(t, step.avg_days_in_stage)),
          col(
            'winChance',
            t('crmFunnel.funnel.table.winChance'),
            t('crmFunnel.common.percent', { vars: { value: step.probability } }),
          ),
        ]}
      />
    </YStack>
  );
}

/** Stage by stage: every stage's numbers, one card each (the portal's table, on a phone). */
export function FunnelStageCards({ stages }: Readonly<{ stages: readonly FunnelStep[] }>) {
  const { t } = useTranslation();
  return (
    <Card title={t('crmFunnel.funnel.table.title')} testID="funnel-stage-cards">
      {stages.map((step) => (
        <StageCard key={step.id} step={step} />
      ))}
    </Card>
  );
}

/** Where leads were lost: each Lost stage and how many leads closed in it. */
export function FunnelLost({ lost }: Readonly<{ lost: FunnelData['lost'] }>) {
  const { t } = useTranslation();
  return (
    <Card title={t('crmFunnel.funnel.lost.title')} testID="funnel-lost">
      {lost.length === 0 ? <Text color="$muted">{t('crmFunnel.funnel.lost.none')}</Text> : null}
      {lost.map((row) => (
        <XStack
          key={row.name}
          alignItems="center"
          gap="$2"
          minHeight={36}
          accessible
          aria-label={`${row.name}: ${t('crmFunnel.common.leads', { count: row.count })}`}
          testID={`funnel-lost-${row.name}`}
        >
          <ToneDot tone={row.tone} />
          <Text flex={1}>{row.name}</Text>
          <Text fontWeight="700">{t('crmFunnel.common.leads', { count: row.count })}</Text>
        </XStack>
      ))}
    </Card>
  );
}

/** Every type folded into one funnel: how each lead type does on its own. */
export function FunnelByType({ types }: Readonly<{ types: FunnelData['by_type'] }>) {
  const { t } = useTranslation();
  return (
    <Card title={t('crmFunnel.funnel.byType.title')} testID="funnel-by-type">
      {types.map((type) => (
        <YStack key={type.entity_type} gap="$1.5" testID={`funnel-type-row-${type.entity_type}`}>
          <Text fontWeight="700">{t(`crmApp.kind.${type.entity_type}`)}</Text>
          <StatGrid
            items={[
              {
                key: `${type.entity_type}-leads`,
                label: t('crmFunnel.funnel.byType.leads'),
                value: type.leads,
              },
              {
                key: `${type.entity_type}-won`,
                label: t('crmFunnel.funnel.byType.won'),
                value: type.won,
              },
              {
                key: `${type.entity_type}-conversion`,
                label: t('crmFunnel.funnel.byType.conversion'),
                value: percentText(t, type.conversion_rate),
              },
            ]}
          />
        </YStack>
      ))}
    </Card>
  );
}

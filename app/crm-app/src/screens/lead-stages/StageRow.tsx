import { Text, XStack, YStack } from 'tamagui';
import type { CrmStageDraft } from '@duncit/utils';

import { IconButton } from '@/components/mobile/IconButton';
import { MOBILE, RADII } from '@/constants/design';
import { OUTCOME_KEY, phaseKey } from '@/features/leads-funnel/stageCopy';
import { STAGE_TONE } from '@/features/leads-funnel/stageTone';
import { useTranslation } from '@/hooks/useTranslation';
import { StageBadge } from '@/screens/leads-funnel/StageBadge';

interface Props {
  stage: CrmStageDraft;
  index: number;
  total: number;
  /** Leads in the saved stage now; null for a stage not saved yet. */
  leads: number | null;
  error?: string;
  onEdit: () => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}

/** The win chance and day limit of an open stage, in a line. */
function useOpenSummary(stage: CrmStageDraft): string | null {
  const { t } = useTranslation();
  if (stage.outcome !== 'OPEN') return null;
  const chance =
    stage.probability === null
      ? null
      : t('crmApp.leadStages.chance', { vars: { value: stage.probability } });
  const days =
    stage.target_days === null
      ? t('crmApp.leadStages.noLimit')
      : t('crmFunnel.common.days', { count: stage.target_days });
  return [chance, days].filter(Boolean).join(' · ');
}

/**
 * One stage of the list: its colour, name, outcome, funnel half, win chance
 * and day limit, and its leads. Tapping it opens the editor; the buttons move
 * it up or down or remove it (removing takes effect on Save).
 */
export function StageRow({
  stage,
  index,
  total,
  leads,
  error,
  onEdit,
  onMove,
  onRemove,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const name = stage.name.trim() || t('crmFunnel.stages.untitled');
  const summary = useOpenSummary(stage);
  return (
    <XStack
      alignItems="center"
      gap="$1"
      padding="$2"
      borderRadius={RADII.md}
      borderWidth={1}
      borderLeftWidth={4}
      borderColor={error ? '$danger' : '$borderColor'}
      borderLeftColor={`$${STAGE_TONE[stage.tone].edge}`}
      backgroundColor="$surface"
      testID={`stage-row-${index}`}
    >
      <YStack
        flex={1}
        gap="$1"
        minHeight={MOBILE.touch}
        justifyContent="center"
        role="button"
        aria-label={t('crmFunnel.stages.edit', { vars: { name } })}
        onPress={onEdit}
        pressStyle={{ opacity: 0.7 }}
        testID={`stage-edit-${index}`}
      >
        <Text color="$muted" fontSize="$1">
          {t('crmFunnel.stages.stageNumber', { vars: { number: index + 1 } })}
        </Text>
        <Text fontWeight="700" numberOfLines={1}>
          {name}
        </Text>
        <XStack gap="$1.5" flexWrap="wrap" alignItems="center">
          <StageBadge label={t(OUTCOME_KEY[stage.outcome])} tone={stage.tone} />
          {stage.outcome === 'OPEN' ? (
            <StageBadge label={t(phaseKey(stage.phase))} tone="NEUTRAL" />
          ) : null}
          {leads === null ? null : (
            <Text color="$muted" fontSize="$2">
              {t('crmFunnel.common.leads', { count: leads })}
            </Text>
          )}
        </XStack>
        {summary ? (
          <Text color="$muted" fontSize="$2">
            {summary}
          </Text>
        ) : null}
        {error ? (
          <Text color="$danger" fontSize="$2" role="alert" testID={`stage-error-${index}`}>
            {error}
          </Text>
        ) : null}
      </YStack>
      <YStack>
        <IconButton
          icon={{ name: 'arrow-upward' }}
          label={t('crmFunnel.stages.moveUp', { vars: { name } })}
          onPress={() => onMove(-1)}
          disabled={index === 0}
          testID={`stage-up-${index}`}
        />
        <IconButton
          icon={{ name: 'arrow-downward' }}
          label={t('crmFunnel.stages.moveDown', { vars: { name } })}
          onPress={() => onMove(1)}
          disabled={index === total - 1}
          testID={`stage-down-${index}`}
        />
      </YStack>
      <IconButton
        icon={{ name: 'delete-outline' }}
        label={t('crmFunnel.stages.remove', { vars: { name } })}
        onPress={onRemove}
        testID={`stage-remove-${index}`}
      />
    </XStack>
  );
}

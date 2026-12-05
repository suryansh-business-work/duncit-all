import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';
import { CRM_STAGE_LIMITS as L } from '@duncit/utils';
import { makeCrmStageGoalSchema } from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { TextField } from '@/components/TextField';
import { OUTCOME_KEY } from '@/features/leads-funnel/stageCopy';
import type { StageSuggestion } from '@/features/lead-stages/useStageActions';
import { useTranslation } from '@/hooks/useTranslation';
import { StageBadge } from '@/screens/leads-funnel/StageBadge';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';
import { formResolver } from '@/utils/form-resolver';

interface Props {
  open: boolean;
  suggestion: StageSuggestion | null;
  loading: boolean;
  error: string | null;
  onSuggest: (goal: string) => Promise<void>;
  onApply: (suggestion: StageSuggestion) => void;
  onClose: () => void;
}

interface GoalValues {
  goal: string;
}

/** The suggested list: each stage with its outcome and whether it keeps a current stage, then why. */
function SuggestionList({ suggestion }: Readonly<{ suggestion: StageSuggestion }>) {
  const { t } = useTranslation();
  return (
    <YStack gap="$2" testID="stage-suggestion">
      {suggestion.stages.map((stage, index) => (
        <XStack key={`${stage.name}-${index}`} gap="$2" alignItems="center" flexWrap="wrap">
          <Text fontWeight="700" flexShrink={1}>
            {stage.name}
          </Text>
          <StageBadge label={t(OUTCOME_KEY[stage.outcome])} tone={stage.tone} />
          <Text color="$muted" fontSize="$2">
            {stage.id ? t('crmFunnel.stages.ai.keeps') : t('crmFunnel.stages.ai.isNew')}
          </Text>
        </XStack>
      ))}
      <Text fontWeight="700" role="heading">
        {t('crmFunnel.stages.ai.reason')}
      </Text>
      <Text>{suggestion.reason}</Text>
    </YStack>
  );
}

/**
 * Suggest with AI: an optional goal, the AI's stage list and its reason, and
 * "Use these stages", which replaces the draft (nothing is saved until Save).
 */
export function SuggestStagesSheet({
  open,
  suggestion,
  loading,
  error,
  onSuggest,
  onApply,
  onClose,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => formResolver<GoalValues>(makeCrmStageGoalSchema(t)), [t]);
  const { control, handleSubmit } = useForm<GoalValues>({ resolver, defaultValues: { goal: '' } });
  const suggest = handleSubmit((values) =>
    fireAndForget(onSuggest(values.goal), logs.crmApp, 'crm-app/LeadStages', 'suggest'),
  );
  return (
    <TabSheet
      open={open}
      title={t('crmFunnel.stages.ai.title')}
      busy={loading}
      onClose={onClose}
      testID="stage-ai"
    >
      <TextField
        control={control}
        name="goal"
        label={t('crmFunnel.stages.ai.goal')}
        hint={t('crmFunnel.stages.ai.goalHint')}
        multiline
        maxLength={L.goal}
        testID="stage-ai-goal"
      />
      <DuncitButton
        label={loading ? t('crmFunnel.stages.ai.suggesting') : t('crmFunnel.stages.ai.suggest')}
        variant={suggestion ? 'outline' : 'solid'}
        onPress={suggest}
        disabled={loading}
        testID="stage-ai-suggest"
      />
      {loading ? (
        <XStack gap="$2" alignItems="center" role="progressbar" testID="stage-ai-loading">
          <Spinner color="$accentText" />
          <Text color="$muted">{t('crmFunnel.stages.ai.suggesting')}</Text>
        </XStack>
      ) : null}
      {error ? <StatusBox tone="danger" message={error} testID="stage-ai-error" /> : null}
      {suggestion ? (
        <>
          <SuggestionList suggestion={suggestion} />
          <Text color="$muted" fontSize="$2">
            {t('crmFunnel.ai.disclaimer')}
          </Text>
          <DuncitButton
            label={t('crmFunnel.stages.ai.apply')}
            onPress={() => onApply(suggestion)}
            testID="stage-ai-apply"
          />
        </>
      ) : null}
    </TabSheet>
  );
}

import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text, XStack, YStack } from 'tamagui';
import { CRM_APPROVAL_OUTCOME_KEY, CRM_APPROVAL_OUTCOME_TONE, crmLabelOf } from '@duncit/utils';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { ToneChip } from '@/components/ToneChip';
import { isLeadKind } from '@/features/leads/leadKinds';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import type { ApprovalOutcome } from './research.types';
import type { ApprovalResults } from './useCandidateActions';

interface LineProps {
  outcome: ApprovalOutcome;
  results: ApprovalResults;
}

/** One candidate's outcome: what happened, the server's reason, and the new lead when one was made. */
export function OutcomeLine({ outcome, results }: Readonly<LineProps>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const kind = results.leadTypes[outcome.candidate_id];
  const leadId = outcome.crm_lead_id;
  return (
    <YStack gap="$1" testID={`outcome-${outcome.candidate_id}`}>
      <XStack alignItems="center" gap="$2">
        <ToneChip
          label={crmLabelOf(t, CRM_APPROVAL_OUTCOME_KEY, outcome.outcome)}
          tone={CRM_APPROVAL_OUTCOME_TONE[outcome.outcome] ?? 'default'}
        />
        <Text flex={1} fontWeight="600">
          {outcome.name}
        </Text>
      </XStack>
      {outcome.message ? <Text color="$muted">{outcome.message}</Text> : null}
      {leadId && isLeadKind(kind) ? (
        <XStack>
          <DuncitButton
            label={t('crm.leadResearch.openLead')}
            accessibilityLabel={`${t('crm.leadResearch.openLead')}: ${outcome.name}`}
            onPress={() => navigation.navigate('LeadDetail', { kind, id: leadId })}
            variant="ghost"
            size="sm"
            testID={`outcome-open-${outcome.candidate_id}`}
          />
        </XStack>
      ) : null}
    </YStack>
  );
}

interface Props {
  results: ApprovalResults;
  onDismiss: () => void;
}

/**
 * Every outcome of the last Add to CRM, one line per candidate (added,
 * duplicate, not qualified, skipped or failed), so nothing is silently left out.
 */
export function ApprovalOutcomes({ results, onDismiss }: Readonly<Props>) {
  const { t } = useTranslation();
  const { outcomes } = results;
  if (outcomes.length === 0) return null;
  const added = outcomes.filter((outcome) => outcome.outcome === 'ADDED').length;
  return (
    <YStack role="status" aria-live="polite">
      <Card
        title={t('crm.leadResearch.outcomesTitle', { vars: { added, total: outcomes.length } })}
        testID="approval-outcomes"
      >
        {outcomes.map((outcome) => (
          <OutcomeLine key={outcome.candidate_id} outcome={outcome} results={results} />
        ))}
        <XStack justifyContent="flex-end">
          <DuncitButton
            label={t('shell.common.close')}
            onPress={onDismiss}
            variant="ghost"
            size="sm"
            testID="approval-outcomes-close"
          />
        </XStack>
      </Card>
    </YStack>
  );
}

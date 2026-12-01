import { useLayoutEffect } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';
import {
  CRM_CANDIDATE_STATUS_KEY,
  CRM_CANDIDATE_STATUS_TONE,
  CRM_QUALIFICATION_KEY,
  CRM_QUALIFICATION_TONE,
  crmLabelOf,
} from '@duncit/utils';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { usePullRefresh } from '@/components/list-controls';
import { ActionBar } from '@/components/mobile/ActionBar';
import { StateView } from '@/components/StateView';
import { ToneChip } from '@/components/ToneChip';
import { CrmAppLeadCandidateDocument } from '@/graphql/leadResearch';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { QualityRing } from '@/screens/lead/tabs/quality/QualityRing';
import { OutcomeLine } from './ApprovalOutcomes';
import {
  CandidateDecisionRecord,
  CandidateDuplicates,
  CandidateFacts,
  CandidateSources,
} from './CandidateFacts';
import { CandidateBreakdown, CandidateEvidence, CandidateGaps } from './CandidateScore';
import { DecisionDialogs } from './DecisionDialogs';
import type { Candidate } from './research.types';
import { useCandidateActions } from './useCandidateActions';

const SCOPE = 'crm-app/Candidate';

/** Who it is and how it scored: the ring in its band's colour, the classification, qualification and status. */
function CandidateHead({ candidate }: Readonly<{ candidate: Candidate }>) {
  const { t } = useTranslation();
  return (
    <YStack gap="$2">
      <Text fontSize="$8" fontWeight="800" role="heading">
        {candidate.name}
      </Text>
      <Text color="$muted">{t(`crmApp.kind.${candidate.lead_type}`)}</Text>
      <XStack alignItems="center" gap="$3">
        <QualityRing
          score={candidate.score}
          tone={candidate.tone}
          label={candidate.classification_label}
          size="large"
          testID="candidate-ring"
        />
        <YStack flex={1} gap="$1.5">
          <Text fontWeight="700" fontSize="$5">
            {candidate.classification_label || t('crm.leadQuality.notScored')}
          </Text>
          <XStack gap="$2" flexWrap="wrap">
            <ToneChip
              label={crmLabelOf(t, CRM_QUALIFICATION_KEY, candidate.qualification)}
              tone={CRM_QUALIFICATION_TONE[candidate.qualification] ?? 'default'}
            />
            <ToneChip
              label={crmLabelOf(t, CRM_CANDIDATE_STATUS_KEY, candidate.status)}
              tone={CRM_CANDIDATE_STATUS_TONE[candidate.status] ?? 'default'}
              testID="candidate-status"
            />
          </XStack>
        </YStack>
      </XStack>
    </YStack>
  );
}

/**
 * One researched candidate: its Quality Score, why (criteria, evidence and the
 * pages it was found on), the CRM leads it duplicates, and Add to CRM / Reject
 * while it is still waiting for review.
 */
export function CandidateScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const { params } = useRoute<RouteProp<AppStackParamList, 'Candidate'>>();
  const { data, loading, error, refetch } = useGqlQuery(
    CrmAppLeadCandidateDocument,
    { id: params.id },
    { fallbackError: t('crmApp.common.loadFailed') },
  );
  const actions = useCandidateActions(() =>
    fireAndForget(refetch(), logs.crmApp, SCOPE, 'refetch'),
  );
  const pull = usePullRefresh(refetch, SCOPE);
  const candidate = data?.crmLeadCandidate ?? null;

  useLayoutEffect(() => {
    navigation.setOptions({ title: candidate?.name ?? t('crm.leadResearch.details') });
  }, [navigation, candidate?.name, t]);

  if (!candidate) {
    const notFound = data && !loading ? t('crmApp.research.notFound') : null;
    return <StateView loading={loading && !data} error={error ?? notFound} onRetry={refetch} />;
  }
  const outcome = actions.results.outcomes.find((entry) => entry.candidate_id === candidate.id);

  return (
    <YStack flex={1} backgroundColor="$background">
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12 }}
        refreshControl={<RefreshControl {...pull} tintColor={theme.accentText?.val} />}
      >
        <CandidateHead candidate={candidate} />
        {outcome ? (
          <YStack role="status" aria-live="polite">
            <Card testID="candidate-outcome">
              <OutcomeLine outcome={outcome} results={actions.results} />
            </Card>
          </YStack>
        ) : null}
        {actions.rejected === null ? null : (
          <Text color="$success" role="status" aria-live="polite" testID="candidate-rejected">
            {t('crm.leadResearch.rejectedCount', { count: actions.rejected })}
          </Text>
        )}
        <CandidateDuplicates candidate={candidate} />
        <CandidateFacts candidate={candidate} />
        <CandidateSources candidate={candidate} />
        <CandidateBreakdown candidate={candidate} />
        <CandidateEvidence candidate={candidate} />
        <CandidateGaps candidate={candidate} />
        <CandidateDecisionRecord candidate={candidate} />
      </ScrollView>
      {candidate.status === 'NEW' ? (
        <ActionBar layout="buttons" testID="candidate-actions">
          <YStack flex={1}>
            <DuncitButton
              label={t('crm.leadResearch.reject')}
              onPress={() => actions.request('reject', [candidate])}
              variant="outline"
              tone="danger"
              disabled={actions.busy}
              fullWidth
              testID="candidate-reject"
            />
          </YStack>
          <YStack flex={1}>
            <DuncitButton
              label={t('crm.leadResearch.addToCrm')}
              onPress={() => actions.request('approve', [candidate])}
              disabled={actions.busy}
              fullWidth
              testID="candidate-approve"
            />
          </YStack>
        </ActionBar>
      ) : null}
      <DecisionDialogs actions={actions} />
    </YStack>
  );
}

import { Text, YStack } from 'tamagui';
import { strategicWebUrl } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { StateView } from '@/components/StateView';
import type { StrategicPair } from '@/features/strategic/strategicTypes';
import { useStrategicAction } from '@/features/strategic/useStrategicAction';
import {
  CrmAppCalculateStrategicCompatibilityDocument,
  CrmAppStrategicScoreEvidenceDocument,
} from '@/graphql/strategic';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { LinkText } from '../parts/LinkText';
import { TabSheet } from '../TabSheet';
import { ActionNotice } from './ActionNotice';
import { ScoreBreakdown } from './ScoreBreakdown';

/** What public pages said, in their own words, each with its page. */
function Proofs({ evidence }: Readonly<{ evidence: StrategicPair['evidence'] }>) {
  const { t } = useTranslation();
  return (
    <YStack gap="$2">
      <Text fontWeight="700" role="heading">
        {t('strategic.scores.proofs')}
      </Text>
      {evidence.length === 0 ? <Text>{t('strategic.scores.noProofs')}</Text> : null}
      {evidence.map((fact) => {
        const page = strategicWebUrl(fact.source_url);
        return (
          <YStack key={`${fact.field}|${fact.value}|${fact.source_url}`}>
            <Text>{`${fact.field.replaceAll('_', ' ')}: ${fact.value}`}</Text>
            {fact.quote ? (
              <Text color="$muted" fontSize="$2">
                {`“${fact.quote}”`}
              </Text>
            ) : null}
            {page ? <LinkText href={page} label={t('strategic.scores.openPage')} /> : null}
          </YStack>
        );
      })}
    </YStack>
  );
}

interface Props {
  anchorId: string;
  targetId: string;
  onClose: () => void;
  onChanged: () => void;
}

/** Both directions of one pair, every point explained, and the pages behind it. */
export function ScoreSheet({ anchorId, targetId, onClose, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const action = useStrategicAction();
  const scope = { anchor_id: anchorId, target_id: targetId };
  const query = useGqlQuery(CrmAppStrategicScoreEvidenceDocument, scope);
  const pair = query.data?.strategicScoreEvidence;

  const again = async () => {
    const done = await action.act('score', async () => {
      await gqlRequest(CrmAppCalculateStrategicCompatibilityDocument, scope);
      await query.refetch();
      return { message: t('strategic.scores.recalculated'), tone: 'success' };
    });
    if (done) onChanged();
  };
  const names = { target: pair?.target.name ?? '', anchor: pair?.anchor.name ?? '' };

  return (
    <TabSheet
      open
      title={t('strategic.scores.title')}
      subtitle={pair?.target.name}
      onClose={onClose}
      testID="strategic-score-sheet"
    >
      {pair ? (
        <>
          <Text color="$muted">{t('strategic.scores.qualityHint')}</Text>
          <ScoreBreakdown
            title={t('strategic.scores.forward', { vars: names })}
            compatibility={pair.forward}
          />
          <ScoreBreakdown
            title={t('strategic.scores.backward', { vars: names })}
            compatibility={pair.backward}
          />
          <ActionNotice action={action} testID="strategic-score-notice" />
          <DuncitButton
            label={t('strategic.scores.recalculate')}
            variant="outline"
            loading={action.busy !== null}
            onPress={again}
            testID="strategic-rescore"
          />
          <Proofs evidence={pair.evidence} />
        </>
      ) : (
        <StateView inline loading={query.loading} error={query.error} onRetry={query.refetch} />
      )}
    </TabSheet>
  );
}

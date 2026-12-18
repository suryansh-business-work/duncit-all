import { Text, XStack, YStack } from 'tamagui';
import { strategicDistanceText, strategicPlaceText, strategicRouteText } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { StateView } from '@/components/StateView';
import { SURFACE } from '@/components/surface';
import { useStrategicAction } from '@/features/strategic/useStrategicAction';
import {
  CrmAppRefreshStrategicRouteDocument,
  CrmAppStrategicScoreEvidenceDocument,
} from '@/graphql/strategic';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { DetailRow } from '../parts/DetailRow';
import { TabIconButton } from '../TabIconButton';
import { ActionNotice } from './ActionNotice';
import { CrmStatusChip, ScoreChip, TypeChip } from './StrategicChips';
import { useOpenLead, WebButton } from './StrategicLinks';

interface Props {
  anchorId: string;
  targetId: string;
  onContact: (id: string) => void;
  onScores: (id: string) => void;
  onClear: () => void;
}

/** The partner picked on the map or in the list: how far, how long, how well it fits, and what to do next. */
export function SelectedPartner({
  anchorId,
  targetId,
  onContact,
  onScores,
  onClear,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const openLead = useOpenLead();
  const action = useStrategicAction();
  const scope = { anchor_id: anchorId, target_id: targetId };
  const query = useGqlQuery(CrmAppStrategicScoreEvidenceDocument, scope);
  const pair = query.data?.strategicScoreEvidence;
  const leadId = pair?.target.crm_lead_id;

  const measure = () =>
    action.act('route', async () => {
      const { refreshStrategicRoute } = await gqlRequest(
        CrmAppRefreshStrategicRouteDocument,
        scope,
      );
      await query.refetch();
      if (refreshStrategicRoute.driving) return null;
      const reason = refreshStrategicRoute.notes.join(' ') || t('strategic.notKnown');
      return {
        message: t('strategic.selected.routeFailed', { vars: { reason } }),
        tone: 'warning',
      };
    });

  return (
    <YStack {...SURFACE} gap="$2" testID="strategic-selected">
      <XStack alignItems="center" gap="$2">
        <Text flex={1} color="$muted" fontSize="$2">
          {t('strategic.selected.heading')}
        </Text>
        <TabIconButton
          icon="close"
          label={t('strategic.selected.clear')}
          onPress={onClear}
          testID="strategic-selected-clear"
        />
      </XStack>
      {pair ? (
        <>
          <Text fontWeight="700" role="heading">
            {pair.target.name}
          </Text>
          <XStack gap="$2" flexWrap="wrap">
            <TypeChip type={pair.target.entity_type} />
            <CrmStatusChip status={pair.target.crm_status} />
            <ScoreChip label={t('strategic.anchor.quality')} score={pair.target.quality_score} />
            <ScoreChip label={t('strategic.anchor.compatibility')} score={pair.forward?.score} />
          </XStack>
          <YStack>
            <DetailRow
              label={t('strategic.contact.address')}
              value={
                pair.target.address || strategicPlaceText(pair.target) || t('strategic.notKnown')
              }
            />
            <DetailRow
              label={t('strategic.selected.straight')}
              value={strategicDistanceText(t, pair.distance_km, pair.distance_approximate)}
            />
            <DetailRow
              label={t('strategic.selected.driving')}
              value={strategicRouteText(t, pair.driving)}
            />
            <DetailRow
              label={t('strategic.selected.walking')}
              value={strategicRouteText(t, pair.walking)}
            />
          </YStack>
          {pair.matching_topics.length > 0 ? (
            <Text>
              {t('strategic.selected.sharedInterests', {
                vars: { topics: pair.matching_topics.join(', ') },
              })}
            </Text>
          ) : null}
          <ActionNotice action={action} testID="strategic-selected-notice" />
          <XStack gap="$2" flexWrap="wrap">
            <DuncitButton
              label={t('strategic.results.viewContact')}
              size="sm"
              onPress={() => onContact(targetId)}
              testID="strategic-selected-contact"
            />
            <DuncitButton
              label={t('strategic.results.scores')}
              size="sm"
              variant="outline"
              onPress={() => onScores(targetId)}
              testID="strategic-selected-scores"
            />
            <DuncitButton
              label={t('strategic.selected.getRoute')}
              size="sm"
              variant="outline"
              loading={action.busy !== null}
              onPress={measure}
              testID="strategic-selected-route"
            />
            {leadId ? (
              <DuncitButton
                label={t('strategic.anchor.openCrm')}
                size="sm"
                variant="outline"
                onPress={() => openLead(leadId, pair.target.entity_type)}
                testID="strategic-selected-crm"
              />
            ) : null}
            <WebButton
              href={pair.target.directions_url}
              label={t('strategic.anchor.directions')}
              testID="strategic-selected-directions"
            />
          </XStack>
        </>
      ) : (
        <StateView inline loading={query.loading} error={query.error} onRetry={query.refetch} />
      )}
    </YStack>
  );
}

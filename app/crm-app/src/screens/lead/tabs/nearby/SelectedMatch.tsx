import { Text, XStack, YStack } from 'tamagui';
import { formatDateTime } from '@duncit/datetime';
import { nearbyAddressText, strategicDistanceText, strategicRouteText } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { StateView } from '@/components/StateView';
import { SURFACE } from '@/components/surface';
import type { NearbyMatch } from '@/features/nearby/nearbyTypes';
import { CrmAppNearbyMatchesTableDocument } from '@/graphql/strategicNearby';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { DetailRow, type RowValue } from '../parts/DetailRow';
import { ScoreFactors } from '../strategic/ScoreBreakdown';
import { OnboardingStatusChip, TypeChip } from '../strategic/StrategicChips';
import { useOpenLead, WebButton } from '../strategic/StrategicLinks';
import { TabIconButton } from '../TabIconButton';
import { CrmStatus } from './CrmStatus';

interface Actions {
  /** Absent for somebody who may only read. */
  onContact?: (id: string) => void;
  onMeasure?: (ids: string[]) => void;
  measuring: boolean;
}

/** Three distances that are never mixed up, and what the CRM last knows. */
function MatchFacts({ match }: Readonly<{ match: NearbyMatch }>) {
  const { t } = useTranslation();
  const { last_activity_at: lastAt, next_follow_up_at: nextAt } = match;
  const facts: { label: string; value: RowValue }[] = [
    { label: t('strategic.nearby.columns.address'), value: nearbyAddressText(t, match) },
    {
      label: t('strategic.nearby.columns.distance'),
      value: strategicDistanceText(t, match.distance_km, match.distance_approximate),
    },
    { label: t('strategic.nearby.columns.driving'), value: strategicRouteText(t, match.driving) },
    { label: t('strategic.nearby.columns.walking'), value: strategicRouteText(t, match.walking) },
    { label: t('strategic.nearby.columns.crmStatus'), value: <CrmStatus match={match} /> },
    {
      label: t('strategic.nearby.columns.lastActivity'),
      value: lastAt ? formatDateTime(lastAt) : '',
    },
    { label: t('strategic.nearby.columns.followUp'), value: nextAt ? formatDateTime(nextAt) : '' },
  ].filter((fact) => fact.value !== '');
  return (
    <YStack>
      {facts.map((fact) => (
        <DetailRow key={fact.label} label={fact.label} value={fact.value} />
      ))}
    </YStack>
  );
}

function Details({
  match,
  onContact,
  onMeasure,
  measuring,
}: Readonly<Actions & { match: NearbyMatch }>) {
  const { t } = useTranslation();
  const openLead = useOpenLead();
  const { crm_lead_id: leadId, record_id: id } = match;
  return (
    <>
      <Text fontWeight="700" role="heading">
        {match.name}
      </Text>
      <XStack gap="$2" flexWrap="wrap">
        <TypeChip type={match.entity_type} />
        <OnboardingStatusChip status={match.onboarding_status} />
      </XStack>
      <MatchFacts match={match} />
      {match.other_leads > 0 ? (
        <Text>{t('strategic.nearby.otherLeads', { count: match.other_leads })}</Text>
      ) : null}
      <XStack gap="$2" flexWrap="wrap">
        {onContact && match.has_contact ? (
          <DuncitButton
            label={t('strategic.results.viewContact')}
            size="sm"
            onPress={() => onContact(id)}
            testID="nearby-selected-contact"
          />
        ) : null}
        {onMeasure ? (
          <DuncitButton
            label={t('strategic.nearby.measure')}
            size="sm"
            variant="outline"
            loading={measuring}
            onPress={() => onMeasure([id])}
            testID="nearby-selected-measure"
          />
        ) : null}
        {leadId ? (
          <DuncitButton
            label={t('strategic.anchor.openCrm')}
            size="sm"
            variant="outline"
            onPress={() => openLead(leadId, match.entity_type)}
            testID="nearby-selected-crm"
          />
        ) : null}
        <WebButton
          href={match.partner_url}
          label={t('strategic.anchor.openPartner')}
          testID="nearby-selected-partner"
        />
        <WebButton
          href={match.directions_url}
          label={t('strategic.anchor.directions')}
          testID="nearby-selected-directions"
        />
      </XStack>
      <Text fontWeight="700" role="heading">
        {t('strategic.nearby.why')}
      </Text>
      <ScoreFactors breakdown={match.breakdown} />
      <Text color="$muted" fontSize="$2">
        {t('strategic.nearby.rules', { vars: { version: match.rules_version } })}
      </Text>
    </>
  );
}

interface Props extends Actions {
  anchorId: string;
  recordId: string;
  onClear: () => void;
}

/** The match picked on the map or in the list, read on its own: the map also shows rows the list has not loaded. */
export function SelectedMatch({ anchorId, recordId, onClear, ...actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const query = useGqlQuery(CrmAppNearbyMatchesTableDocument, {
    anchor_id: anchorId,
    query: {
      page: 1,
      page_size: 1,
      filters: [{ field: 'record_id', op: 'eq', value: recordId }],
    },
  });
  const rows = query.data?.strategicNearbyMatchesTable.rows;
  const match = rows?.[0];
  return (
    <YStack {...SURFACE} gap="$2" testID="nearby-selected">
      <XStack alignItems="center" gap="$2">
        <Text flex={1} color="$muted" fontSize="$2">
          {t('strategic.selected.heading')}
        </Text>
        <TabIconButton
          icon="close"
          label={t('strategic.selected.clear')}
          onPress={onClear}
          testID="nearby-selected-clear"
        />
      </XStack>
      {match ? (
        <Details match={match} {...actions} />
      ) : (
        <StateView
          inline
          loading={query.loading}
          error={query.error}
          empty={rows ? t('strategic.nearby.outside') : null}
          emptyIcon="place"
          onRetry={query.refetch}
        />
      )}
    </YStack>
  );
}

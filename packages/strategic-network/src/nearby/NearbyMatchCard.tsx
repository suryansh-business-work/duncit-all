import { Skeleton, Stack, Typography } from '@mui/material';
import { useQuery } from '@apollo/client/react';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { QueryGuard } from '@duncit/ui';
import { nearbyAddressText, strategicDistanceText, strategicRouteText } from '@duncit/utils';
import ScoreFactors from '../drawers/ScoreFactors';
import FactList, { type Fact } from '../FactList';
import { useTranslation } from '../i18n';
import LinkButton from '../LinkButton';
import SelectedFrame from '../results/SelectedFrame';
import { ScoreChip, TypeChip } from '../StrategicChips';
import type { NearbyMatch } from '../types';
import { CrmCell } from './nearbyColumns';
import { NEARBY_MATCHES_TABLE } from './nearbyQueries';

/** Three distances that are never mixed up, and what the CRM last knows. */
function useMatchFacts(match: NearbyMatch): Fact[] {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const on = (label: string, date: string | null | undefined): Fact[] => (date ? [{ label, value: formatDate(date) }] : []);
  return [
    { label: t('strategic.nearby.columns.address'), value: nearbyAddressText(t, match) },
    { label: t('strategic.nearby.columns.distance'), value: strategicDistanceText(t, match.distance_km, match.distance_approximate) },
    { label: t('strategic.nearby.columns.driving'), value: strategicRouteText(t, match.driving) },
    { label: t('strategic.nearby.columns.walking'), value: strategicRouteText(t, match.walking) },
    { label: t('strategic.nearby.columns.crmStatus'), value: <CrmCell row={match} /> },
    ...on(t('strategic.nearby.columns.lastActivity'), match.last_activity_at),
    ...on(t('strategic.nearby.columns.followUp'), match.next_follow_up_at),
  ];
}

interface Actions {
  /** Absent for somebody who may only read. */
  onContact?: (id: string) => void;
  onMeasure?: (ids: string[]) => Promise<unknown>;
}

function Details({ match, onContact, onMeasure }: Readonly<Actions & { match: NearbyMatch }>) {
  const { t } = useTranslation();
  const facts = useMatchFacts(match);
  return (
    <Stack spacing={1.5}>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
        <Typography variant="subtitle1" component="h3">
          {match.name}
        </Typography>
        <TypeChip type={match.entity_type} />
        <ScoreChip label={t('strategic.anchor.quality')} score={match.quality_score} />
        <ScoreChip label={t('strategic.anchor.compatibility')} score={match.compatibility_score} />
      </Stack>
      <FactList facts={facts} />
      {match.other_leads > 0 ? <Typography variant="body2">{t('strategic.nearby.otherLeads', { count: match.other_leads })}</Typography> : null}
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
        {onContact && match.has_contact ? (
          <DuncitButton size="small" variant="contained" onClick={() => onContact(match.record_id)} data-testid="nearby-selected-contact">
            {t('strategic.results.viewContact')}
          </DuncitButton>
        ) : null}
        {onMeasure ? (
          <DuncitButton size="small" onClick={() => onMeasure([match.record_id])} data-testid="nearby-selected-measure">
            {t('strategic.nearby.measure')}
          </DuncitButton>
        ) : null}
        <LinkButton href={match.crm_url}>{t('strategic.anchor.openCrm')}</LinkButton>
        <LinkButton href={match.partner_url}>{t('strategic.anchor.openPartner')}</LinkButton>
        <LinkButton href={match.directions_url}>{t('strategic.anchor.directions')}</LinkButton>
      </Stack>
      <Stack component="section" spacing={1.25} aria-label={t('strategic.nearby.why')}>
        <Typography variant="subtitle2" component="h4">
          {t('strategic.nearby.why')}
        </Typography>
        <ScoreFactors breakdown={match.breakdown} />
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('strategic.nearby.rules', { vars: { version: match.rules_version } })}
        </Typography>
      </Stack>
    </Stack>
  );
}

interface Props extends Actions {
  anchorId: string;
  recordId: string;
  onClear: () => void;
}

/** The match picked on the map or in the table, wherever its row is. */
export default function NearbyMatchCard({ anchorId, recordId, onClear, ...actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const query = { page: 1, page_size: 1, filters: [{ field: 'record_id', op: 'eq', value: recordId }] };
  const { data, loading, error } = useQuery<{ strategicNearbyMatchesTable: { rows: NearbyMatch[] } }>(NEARBY_MATCHES_TABLE, { variables: { anchor_id: anchorId, query }, fetchPolicy: 'cache-and-network' });
  const match = data?.strategicNearbyMatchesTable.rows[0];
  return (
    <SelectedFrame testId="nearby-selected" onClear={onClear}>
      <QueryGuard loading={loading && !match} error={match ? undefined : error} notFound={!match} notFoundText={t('strategic.nearby.outside')} skeleton={<Skeleton variant="rounded" sx={{ height: (theme) => theme.spacing(20) }} />}>
        {match ? <Details match={match} {...actions} /> : null}
      </QueryGuard>
    </SelectedFrame>
  );
}

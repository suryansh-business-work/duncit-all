import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, List, ListItem, ListItemText, Stack } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { ClickstreamFilterInput, ClickstreamTransition } from '@duncit/gql-types';
import type { DuncitColumn } from '@duncit/table';
import { DistributionCard, SectionCard } from '@duncit/ui';
import { asCount, platformLabel, type Translate } from '../common/format';
import PersonGate, { type PersonRead } from '../common/PersonGate';
import QueryState from '../common/QueryState';
import RowsTable from '../common/RowsTable';
import { CLICKSTREAM_JOURNEY } from './queries';
import { run } from '../common/run';

const searchOf = (row: ClickstreamTransition) => `${row.from} ${row.to}`;

const columns = (t: Translate): Array<DuncitColumn<ClickstreamTransition>> => [
  { field: 'from', headerName: t('analytics.clickstream.journey.from'), type: 'text', flex: 1, minWidth: 160, cellRenderer: (row) => row.from || t('analytics.product.sessionStart') },
  { field: 'to', headerName: t('analytics.clickstream.journey.to'), type: 'text', flex: 1, minWidth: 160 },
  { field: 'count', headerName: t('analytics.clickstream.col.count'), type: 'number', width: 120, cellRenderer: (row) => asCount(row.count) },
];

function CommonPaths({ filter }: Readonly<{ filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery(CLICKSTREAM_JOURNEY, { variables: { filter } });
  const journey = data?.getClickstreamUserJourney;
  const cols = useMemo(() => columns(t), [t]);
  return (
    <QueryState loading={loading && !journey} error={error} onRetry={() => run(refetch(), 'JourneysTab')} testId="clickstream-paths">
      {journey && (
        <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} data-testid="clickstream-paths">
          <SectionCard title={t('analytics.clickstream.journey.transitions')}>
            <RowsTable
              tableId="clickstream-transitions"
              rows={journey.transitions}
              columns={cols}
              getRowId={(row) => `${row.from}>${row.to}`}
              searchOf={searchOf}
              ariaLabel={t('analytics.clickstream.journey.transitions')}
            />
          </SectionCard>
          <DistributionCard title={t('analytics.clickstream.journey.exits')} buckets={journey.exit_screens} emptyText={t('analytics.clickstream.state.empty')} />
        </Stack>
      )}
    </QueryState>
  );
}

function PersonJourney({ read, filter }: Readonly<{ read: PersonRead; filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  const { formatDateTime, formatTime } = useDateFormat({ timeZoneAware: true });
  const { data, loading, error } = useQuery(CLICKSTREAM_JOURNEY, { variables: { filter, user_id: read.userId, reason: read.reason } });
  const sessions = data?.getClickstreamUserJourney.sessions;
  return (
    <QueryState loading={loading && !sessions} error={error} empty={sessions?.length === 0} testId="clickstream-person-journey">
      <Stack spacing={2} data-testid="clickstream-person-journey">
        {(sessions ?? []).map((session) => (
          <SectionCard
            key={session.session_id}
            title={formatDateTime(session.started_at)}
            subtitle={`${platformLabel(session.platform, t)} · ${session.session_id}`}
          >
            {session.truncated && <Alert severity="warning">{t('analytics.clickstream.journey.truncated')}</Alert>}
            <List dense aria-label={t('analytics.clickstream.journey.steps')}>
              {session.steps.map((step, index) => (
                <ListItem key={`${step.at}-${index}`} divider disableGutters>
                  <ListItemText primary={`${index + 1}. ${step.screen}`} secondary={`${step.event_name} · ${formatTime(step.at)}`} />
                </ListItem>
              ))}
            </List>
          </SectionCard>
        ))}
      </Stack>
    </QueryState>
  );
}

/** Everybody's most common screen-to-screen moves, and one person's sessions step by step. */
export default function JourneysTab({ filter, canViewPerson }: Readonly<{ filter: ClickstreamFilterInput; canViewPerson: boolean }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={3}>
      <CommonPaths filter={filter} />
      {canViewPerson && (
        <SectionCard title={t('analytics.clickstream.journey.personTitle')}>
          <PersonGate intro={t('analytics.clickstream.journey.personIntro')}>
            {(read) => <PersonJourney key={`${read.userId}:${read.reason}`} read={read} filter={filter} />}
          </PersonGate>
        </SectionCard>
      )}
    </Stack>
  );
}

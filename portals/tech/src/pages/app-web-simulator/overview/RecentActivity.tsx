import { useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import { DuncitButton } from '@duncit/buttons';
import { EmptyState, QueryGuard, SectionCard, StatusChip } from '@duncit/ui';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import type { TableQueryInput } from '@duncit/gql-types';
import { ACTOR_KEY, RESULT_COLOR, RESULT_KEY, labelOf } from '../shared/labels';
import { SIMULATOR_PATHS } from '../shared/paths';
import type { OverviewFilters } from './Filters';
import { SIMULATOR_RECENT_ACTIVITY } from './queries';

const LATEST = 10;

const queryFor = ({ environment, application_key }: OverviewFilters): TableQueryInput => ({
  page: 1,
  page_size: LATEST,
  sort_by: 'at',
  sort_dir: 'desc',
  filters: [
    ...(environment ? [{ field: 'environment', op: 'eq' as const, value: environment }] : []),
    ...(application_key ? [{ field: 'application_key', op: 'eq' as const, value: application_key }] : []),
  ],
});

/** The last things that happened, for somebody who may read the logs. */
export default function RecentActivity({ filters }: Readonly<{ filters: OverviewFilters }>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(SIMULATOR_RECENT_ACTIVITY, { variables: { query: queryFor(filters) }, fetchPolicy: 'cache-and-network' });
  const rows = data?.simulatorLogsTable.rows ?? [];
  return (
    <SectionCard
      title={t('simulator.overview.recentTitle')}
      action={
        <DuncitButton size="small" component={RouterLink} to={SIMULATOR_PATHS.logs}>
          {t('simulator.overview.allLogs')}
        </DuncitButton>
      }
    >
      <QueryGuard loading={loading && !data} error={data ? undefined : error}>
        {rows.length > 0 ? (
          <Stack component="ul" sx={{ listStyle: 'none', m: 0, p: 0, '& > li + li': { borderTop: 1, borderColor: 'divider' } }}>
            {rows.map((row) => (
              <Stack component="li" key={row.id} direction="row" spacing={1.5} sx={{ py: 1, alignItems: 'center' }}>
                <Stack sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600, wordBreak: 'break-word' }}>
                    {[row.category, row.type, row.application_key, row.environment].filter(Boolean).join(' · ')}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {t('simulator.activity.line', { vars: { at: formatDateTime(row.at), actor: row.actor_name || labelOf(ACTOR_KEY, row.actor_kind, t) } })}
                  </Typography>
                  {row.message && <Typography variant="caption">{row.message}</Typography>}
                </Stack>
                <StatusChip status={row.result} colorMap={RESULT_COLOR} label={labelOf(RESULT_KEY, row.result, t)} />
              </Stack>
            ))}
          </Stack>
        ) : (
          <EmptyState compact title={t('simulator.activity.none')} />
        )}
      </QueryGuard>
    </SectionCard>
  );
}

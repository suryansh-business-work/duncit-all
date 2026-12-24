import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { useApolloClient } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { PageHeader } from '@duncit/ui';
import ManagerOnly from '../../components/ManagerOnly';
import { userReportPath } from '../../lib/learning';
import { LEARNING_TEAM_OVERVIEW } from '../../lib/queries';
import type { LearningTeamRow } from '../../lib/types';
import { teamColumns } from './teamColumns';
import TeamFilters from './TeamFilters';
import { useTeamFilters } from './useTeamFilters';

/** Team progress (managers): everyone's completion, time, streak and notes for a date range; a row opens that person's report. */
export default function TeamPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useApolloClient();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const filters = useTeamFilters();
  const { portal, from, to, problem } = filters;
  const columns = useMemo(() => teamColumns(t, formatDateTime), [t, formatDateTime]);
  const fetchRows = useApolloTableFetch<LearningTeamRow>(
    client,
    LEARNING_TEAM_OVERVIEW,
    'learningTeamOverview',
    { buildVariables: (q) => ({ portal, from, to, search: q.search || null, page: q.page, page_size: q.pageSize }) },
    [portal, from, to],
  );

  return (
    <ManagerOnly message={t('learning.team.managersOnly')}>
      <Stack spacing={2}>
        <PageHeader title={t('learning.team.title')} subtitle={t('learning.team.subtitle')} />
        <TeamFilters filters={filters} />
        {problem ? (
          <Alert severity="warning">{t('learning.team.rangeFix')}</Alert>
        ) : (
          <DuncitTable
            tableId="learning-team"
            columns={columns}
            fetchRows={fetchRows}
            getRowId={(row) => row.user_id}
            onRowClick={(row) => navigate(`${userReportPath(row.user_id)}?${filters.query}`)}
            searchPlaceholder={t('learning.team.search')}
            emptyText={t('learning.team.empty')}
            ariaLabel={t('learning.team.title')}
          />
        )}
      </Stack>
    </ManagerOnly>
  );
}

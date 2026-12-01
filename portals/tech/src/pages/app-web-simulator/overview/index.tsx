import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { SIMULATOR_APPLICATIONS } from '../launch/queries';
import { EmergencyStopAlert, useEmergencyStop } from '../launch/sessions/EmergencyStop';
import OpenSessions from '../launch/sessions/OpenSessions';
import { useSimulatorAccess } from '../shared/access';
import FigureCards from './FigureCards';
import Filters, { type OverviewFilters } from './Filters';
import { SIMULATOR_OVERVIEW } from './queries';
import RecentActivity from './RecentActivity';
import SecurityWarnings from './SecurityWarnings';
import WorkerCards from './WorkerCards';

const FIRST: OverviewFilters = { days: '7', environment: '', application_key: '' };

/** The simulator at a glance: what is open, how it is going, and what needs somebody. */
export default function OverviewPage() {
  const { t } = useTranslation();
  const { can } = useSimulatorAccess();
  const [filters, setFilters] = useState(FIRST);
  const stopped = useEmergencyStop();
  const applications = useQuery(SIMULATOR_APPLICATIONS, { fetchPolicy: 'cache-and-network' });
  const { data, loading, error, refetch } = useQuery(SIMULATOR_OVERVIEW, {
    variables: { days: Number(filters.days), environment: filters.environment || null, application_key: filters.application_key || null },
    fetchPolicy: 'cache-and-network',
  });
  const figures = data?.simulatorOverview;

  return (
    <Stack spacing={3}>
      <PageHeader title={t('simulator.overview.title')} subtitle={t('simulator.overview.subtitle')} />
      <EmergencyStopAlert stopped={stopped} />
      <Filters filters={filters} applications={applications.data?.simulatorApplications ?? []} onChange={setFilters} />
      <QueryGuard loading={loading && !figures} error={figures ? undefined : error}>
        {figures && (
          <Stack spacing={3}>
            <FigureCards figures={figures} />
            <WorkerCards workers={figures.workers} />
            {can('simulator.logs.security') && <SecurityWarnings warnings={figures.warnings} />}
          </Stack>
        )}
      </QueryGuard>
      <OpenSessions onClosed={refetch} />
      {can('simulator.logs.view') && <RecentActivity filters={filters} />}
    </Stack>
  );
}

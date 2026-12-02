import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Button, CircularProgress, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { useTranslation } from '@duncit/app-settings';
import SummaryTiles from './SummaryTiles';
import TrendChart from './TrendChart';
import AppsTable from './AppsTable';
import RoutesTable from './RoutesTable';
import ApiFailuresTable from './ApiFailuresTable';
import DeploymentsTable from './DeploymentsTable';
import RouteErrorsDialog from './RouteErrorsDialog';
import { DEFAULT_WINDOW, RUNTIME_HEALTH_OVERVIEW, WINDOWS, type RuntimeHealthOverview, type RuntimeHealthRoute } from './queries';

/**
 * Runtime Health — every app's runtime errors, crashes, failing pages, failing
 * API operations and deploys in one place, read from what the apps actually
 * logged (TelemetryLog, GraphQL Monitor) and from the deployment ledger the
 * deploy workflow writes. A green build is not on this page on purpose: only
 * what happened at runtime is.
 */
export default function RuntimeHealthPage() {
  const { t } = useTranslation();
  const [hours, setHours] = useState(DEFAULT_WINDOW);
  const [route, setRoute] = useState<RuntimeHealthRoute | null>(null);
  const { data, loading, error, refetch } = useQuery<{ runtimeHealthOverview: RuntimeHealthOverview }>(
    RUNTIME_HEALTH_OVERVIEW,
    { variables: { hours }, fetchPolicy: 'cache-and-network' },
  );
  const overview = data?.runtimeHealthOverview;

  return (
    <Stack spacing={3}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ justifyContent: 'space-between' }}>
        <Box>
          <Typography variant="h5" component="h1">{t('tech.runtimeHealth.title')}</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>{t('tech.runtimeHealth.intro')}</Typography>
        </Box>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={hours}
            aria-label={t('tech.runtimeHealth.windowLabel')}
            onChange={(_event, next: number | null) => next && setHours(next)}
          >
            {WINDOWS.map((w) => (
              <ToggleButton key={w.hours} value={w.hours}>{t(w.key)}</ToggleButton>
            ))}
          </ToggleButtonGroup>
          <Button size="small" startIcon={<RefreshIcon />} onClick={() => void refetch()} disabled={loading}>
            {t('tech.runtimeHealth.refresh')}
          </Button>
        </Stack>
      </Stack>

      {error && (
        <Alert severity="error" action={<Button onClick={() => void refetch()}>{t('tech.runtimeHealth.retry')}</Button>}>
          {t('tech.runtimeHealth.loadFailed')}
        </Alert>
      )}
      {!overview && loading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress aria-label={t('tech.runtimeHealth.loading')} />
        </Box>
      )}
      {overview && (
        <>
          <SummaryTiles overview={overview} />
          <TrendChart points={overview.trend} />
          <AppsTable rows={overview.apps} version={overview.generatedAt} />
          <RoutesTable rows={overview.failedRoutes} version={overview.generatedAt} onOpen={setRoute} />
          <ApiFailuresTable rows={overview.apiFailures} version={overview.generatedAt} />
          <DeploymentsTable rows={overview.deployments} version={overview.generatedAt} />
        </>
      )}
      <RouteErrorsDialog route={route} hours={hours} onClose={() => setRoute(null)} />
    </Stack>
  );
}

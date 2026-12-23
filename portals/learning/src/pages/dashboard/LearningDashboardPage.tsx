import { useQuery } from '@apollo/client/react';
import { Alert, Box, Button, Skeleton, Stack } from '@mui/material';
import { fireAndForget } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { PageHeader } from '@duncit/ui';
import { LEARNING_PORTAL_LOGGER } from '../../lib/learning';
import { STAFF_LEARNING_PORTALS, type StaffLearningPortalsData } from '../../lib/queries';
import PortalCard from './PortalCard';

const GRID_SX = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' } } as const;
const PLACEHOLDERS = ['first', 'second', 'third'];

/** The console's home: a card per staff console the person may watch training for, with its video count. */
export default function LearningDashboardPage() {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<StaffLearningPortalsData>(STAFF_LEARNING_PORTALS);
  const portals = data?.staffLearningPortals ?? [];

  const body = () => {
    if (loading && !data) {
      return (
        <Box sx={GRID_SX} role="status" aria-label={t('learning.dashboard.loading')}>
          {PLACEHOLDERS.map((key) => (
            <Skeleton key={key} variant="rounded" sx={{ minHeight: (theme) => theme.spacing(12) }} />
          ))}
        </Box>
      );
    }
    if (error) {
      return (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => fireAndForget(refetch(), LEARNING_PORTAL_LOGGER, 'LearningDashboard', 'retry')}>
              {t('mweb.tutorials.retry')}
            </Button>
          }
        >
          {t('learning.dashboard.loadFailed')}
        </Alert>
      );
    }
    if (portals.length === 0) return <Alert severity="info">{t('learning.dashboard.empty')}</Alert>;
    return (
      <Box component="ul" aria-label={t('learning.dashboard.portalsLabel')} sx={{ ...GRID_SX, listStyle: 'none', m: 0, p: 0 }}>
        {portals.map((entry) => (
          <Box component="li" key={entry.portal}>
            <PortalCard entry={entry} />
          </Box>
        ))}
      </Box>
    );
  };

  return (
    <Stack spacing={2}>
      <PageHeader title={t('learning.dashboard.title')} subtitle={t('learning.dashboard.subtitle')} />
      {body()}
    </Stack>
  );
}

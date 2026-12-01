import { useCallback, useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import PageHeader from '../../ask-duncit/shared/PageHeader';
import { AI_LIMIT_PLACES, type Allowance } from '../queries';
import LimitDialogs from '../shared/LimitDialogs';
import { useLimitActions } from '../shared/useLimitActions';
import PlacesTable from './PlacesTable';

/**
 * Usage & Limits › Apps & portals — how much AI mWeb, the native app and the
 * portals may use altogether, and, when wanted, each single portal.
 */
export default function AiLimitPlacesPage() {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<{ aiLimitPlaces: { channels: Allowance[]; apps: Allowance[] } }>(AI_LIMIT_PLACES, { fetchPolicy: 'cache-and-network' });
  const reload = useCallback(() => {
    refetch().catch(() => undefined);
  }, [refetch]);
  const actions = useLimitActions(reload);
  const places = data?.aiLimitPlaces;
  const channels = useMemo(() => places?.channels ?? [], [places]);
  const apps = useMemo(() => places?.apps ?? [], [places]);

  return (
    <Stack spacing={2}>
      <PageHeader title={t('ai.limits.apps.title')} subtitle={t('ai.limits.apps.subtitle')} />
      <QueryGuard loading={loading && !places} error={places ? undefined : error} errorText={t('ai.limits.loadFailed')} spinnerSx={{ py: 6 }}>
        {() => (
          <Stack spacing={3}>
            <Stack spacing={1}>
              <Typography variant="h6" component="h2">
                {t('ai.limits.apps.channels')}
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {t('ai.limits.apps.channelsHint')}
              </Typography>
              <PlacesTable tableId="ai-limit-channels" label={t('ai.limits.apps.channels')} rows={channels} actions={actions} />
            </Stack>
            <Stack spacing={1}>
              <Typography variant="h6" component="h2">
                {t('ai.limits.apps.apps')}
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {t('ai.limits.apps.appsHint')}
              </Typography>
              <PlacesTable tableId="ai-limit-apps" label={t('ai.limits.apps.apps')} rows={apps} actions={actions} />
            </Stack>
          </Stack>
        )}
      </QueryGuard>
      <LimitDialogs actions={actions} />
    </Stack>
  );
}

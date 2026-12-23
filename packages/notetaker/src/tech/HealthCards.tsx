import { useQuery } from '@apollo/client/react';
import { Grid, Stack, Typography } from '@mui/material';
import { formatDateTime } from '@duncit/app-settings';
import { QueryGuard, SectionCard, StatCard } from '@duncit/ui';
import { useTranslation } from '../i18n';
import { NOTETAKER_HEALTH, type NotetakerHealth } from '../operations';
import { healthTiles } from './health';

/** The worker and the server, re-read this often. */
const HEALTH_POLL_MS = 15000;
const TONE_COLOR = { warning: 'warning.main', error: 'error.main' } as const;

/** The engine at a glance: worker, load, queue, today's meetings and AI cost. */
export default function HealthCards() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ notetakerHealth: NotetakerHealth }>(NOTETAKER_HEALTH, { pollInterval: HEALTH_POLL_MS, fetchPolicy: 'cache-and-network' });
  const health = data?.notetakerHealth;
  return (
    <SectionCard title={t('notetaker.tech.health.title')}>
      <QueryGuard loading={loading && !health} error={health ? undefined : error}>
        {health && (
          <Stack spacing={2} data-testid="notetaker-health">
            <Grid container spacing={2}>
              {healthTiles(health, t).map((tile) => (
                <Grid key={tile.key} size={{ xs: 12, sm: 6, md: 4, lg: 3 }}>
                  <StatCard label={tile.label} value={tile.value} valueColor={tile.tone ? TONE_COLOR[tile.tone] : undefined} />
                </Grid>
              ))}
            </Grid>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('notetaker.tech.health.checkedAt', { vars: { time: formatDateTime(health.checked_at) } })}
            </Typography>
          </Stack>
        )}
      </QueryGuard>
    </SectionCard>
  );
}

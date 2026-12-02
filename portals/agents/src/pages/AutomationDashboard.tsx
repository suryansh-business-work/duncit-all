import { useQuery } from '@apollo/client/react';
import { Alert, Box, Card, CardContent, Stack, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { QueryGuard, SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import ClubsTable from './ClubsTable';
import { CLUB_WHATSAPP_OVERVIEW, type Overview } from '../queries';

/** The totals the dashboard shows, in order, with the key of each label. */
const TILES: readonly [keyof Overview, string][] = [
  ['clubs_enabled', 'agents.clubWhatsapp.clubsEnabled'],
  ['clubs_paused', 'agents.clubWhatsapp.clubsPaused'],
  ['groups', 'agents.clubWhatsapp.groups'],
  ['pending', 'agents.clubWhatsapp.pending'],
  ['failed', 'agents.clubWhatsapp.failed'],
  ['suppressed', 'agents.clubWhatsapp.suppressed'],
  ['sent_24h', 'agents.clubWhatsapp.sent24h'],
  ['failed_24h', 'agents.clubWhatsapp.failed24h'],
];

function Tile({ label, value }: Readonly<{ label: string; value: number }>) {
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {label}
        </Typography>
        <Typography variant="h5" component="p" sx={{ fontWeight: 800 }}>
          {value}
        </Typography>
      </CardContent>
    </Card>
  );
}

/**
 * The Agents console's home: the club WhatsApp automation's health — whether
 * it is stopped, what runs, waits and fails — and every club's row. Read-only;
 * a club is changed in its own WhatsApp tab in the Clubs console.
 */
export default function AutomationDashboard() {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery(CLUB_WHATSAPP_OVERVIEW, { fetchPolicy: 'cache-and-network' });
  const overview = data?.clubWhatsappOverview;
  return (
    <Stack spacing={3} data-testid="agents-dashboard">
      <SectionCard title={t('agents.clubWhatsapp.title')}>
        <Stack spacing={2}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('agents.clubWhatsapp.hint')}
          </Typography>
          <div>
            <DuncitButton variant="outlined" startIcon={<RefreshIcon />} disabled={loading} onClick={() => refetch()}>
              {t('agents.clubWhatsapp.refresh')}
            </DuncitButton>
          </div>
          <QueryGuard loading={!overview && loading} error={overview ? undefined : error} errorText={error && parseApiError(error)}>
            {overview && (
              <Stack spacing={2}>
                {overview.global_paused ? (
                  <Alert severity="warning" data-testid="agents-stopped">
                    {t('agents.clubWhatsapp.stopped')} {overview.global_reason && t('agents.clubWhatsapp.stoppedReason', { vars: { reason: overview.global_reason } })}
                  </Alert>
                ) : (
                  <Alert severity="success">{t('agents.clubWhatsapp.running')}</Alert>
                )}
                <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' } }}>
                  {TILES.map(([field, label]) => (
                    <Tile key={field} label={t(label)} value={Number(overview[field])} />
                  ))}
                </Box>
              </Stack>
            )}
          </QueryGuard>
        </Stack>
      </SectionCard>
      {overview && (
        <SectionCard title={t('agents.clubWhatsapp.clubsTitle')}>
          <ClubsTable rows={overview.rows} />
        </SectionCard>
      )}
    </Stack>
  );
}

import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, Chip, Stack, Typography } from '@mui/material';
import MonitorHeartIcon from '@mui/icons-material/MonitorHeart';
import ReplayIcon from '@mui/icons-material/Replay';
import { DuncitButton } from '@duncit/buttons';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { PanelBlock, PanelFrame } from './hub/PanelFrame';
import { CLUB_WHATSAPP_STATUS, RETRY_CLUB_WHATSAPP_EVENT } from './queries';
import { TRIGGER_LABEL } from './settings/TriggersField';

/** Problem codes the server sends, each with its own sentence. */
const PROBLEM_LABEL: Readonly<Record<string, string>> = {
  ACCOUNT_DISCONNECTED: 'directory.clubs.whatsapp.accountProblem.ACCOUNT_DISCONNECTED',
  ACCOUNT_REMOVED: 'directory.clubs.whatsapp.accountProblem.ACCOUNT_REMOVED',
};

const when = (iso: string | null | undefined): string => (iso ? formatDateTime(iso) : '—');

/** One count as a tile: its name over the number. */
function CountTile({ label, value, testId }: Readonly<{ label: string; value: number; testId: string }>) {
  return (
    <Box sx={{ flex: 1 }} data-testid={testId}>
      <PanelBlock bare>
        <Typography variant="caption" component="p" sx={{ color: 'text.secondary', fontWeight: 600 }}>
          {label}
        </Typography>
        <Typography variant="h6" component="p" sx={{ fontWeight: 700 }}>
          {value}
        </Typography>
      </PanelBlock>
    </Box>
  );
}

/** What is waiting, what was held back as a repeat, what failed, and when each group may speak again. */
export default function StatusCard({ clubId, bare = false }: Readonly<{ clubId: string; bare?: boolean }>) {
  const { t } = useTranslation();
  const { data, error, refetch } = useQuery(CLUB_WHATSAPP_STATUS, { variables: { clubId }, fetchPolicy: 'cache-and-network' });
  const [retry, { loading: retrying }] = useMutation(RETRY_CLUB_WHATSAPP_EVENT);
  const status = data?.clubWhatsappAutomationStatus;

  const again = async (eventId: string) => {
    await retry({ variables: { clubId, eventId } });
    await refetch();
  };

  return (
    <PanelFrame bare={bare} icon={<MonitorHeartIcon color="primary" />} title={t('directory.clubs.whatsapp.statusTitle')}>
      <Stack spacing={2}>
        {error && <Alert severity="error">{parseApiError(error)}</Alert>}
        {status?.global_paused && <Alert severity="warning">{t('directory.clubs.whatsapp.globalPaused')}</Alert>}
        {status && bare && (
          <Stack direction="row" spacing={1.5}>
            <CountTile label={t('directory.clubs.whatsapp.pending')} value={status.pending} testId="club-wa-pending" />
            <CountTile label={t('directory.clubs.whatsapp.suppressed')} value={status.suppressed} testId="club-wa-suppressed" />
          </Stack>
        )}
        {status && !bare && (
          <Stack direction="row" spacing={1}>
            <Chip label={`${t('directory.clubs.whatsapp.pending')}: ${status.pending}`} />
            <Chip label={`${t('directory.clubs.whatsapp.suppressed')}: ${status.suppressed}`} />
          </Stack>
        )}
        {status?.destinations.map((destination) => (
          <PanelBlock key={destination.destination_id} bare={bare}>
            <Typography variant="subtitle2">{destination.group_name}</Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('directory.clubs.whatsapp.lastSent')}: {when(destination.last_sent_at)} · {t('directory.clubs.whatsapp.nextEligible')}: {when(destination.next_eligible_at)}
            </Typography>
            {destination.account_problem && (
              <Alert severity="warning" sx={{ mt: 1 }}>
                {t(PROBLEM_LABEL[destination.account_problem] ?? destination.account_problem)}
              </Alert>
            )}
            {destination.last_error && !destination.account_problem && (
              <Alert severity="error" sx={{ mt: 1 }}>
                {destination.last_error}
              </Alert>
            )}
          </PanelBlock>
        ))}
        {status && status.failed.length > 0 && (
          <PanelBlock bare={bare}>
            <Typography variant="subtitle2" component="h3">
              {t('directory.clubs.whatsapp.failedTitle')}
            </Typography>
            {status.failed.map((event) => (
              <Stack key={event.id} direction="row" spacing={1} sx={{ alignItems: 'center', mt: 0.5 }}>
                <Typography variant="body2" sx={{ flex: 1 }}>
                  {t(TRIGGER_LABEL[event.trigger])} · {when(event.created_at)}
                </Typography>
                <DuncitButton size="small" startIcon={<ReplayIcon />} disabled={retrying} onClick={() => again(event.id)}>
                  {t('directory.clubs.whatsapp.retry')}
                </DuncitButton>
              </Stack>
            ))}
          </PanelBlock>
        )}
      </Stack>
    </PanelFrame>
  );
}

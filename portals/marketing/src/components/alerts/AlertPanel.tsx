import { Alert, Box, Divider, LinearProgress, List, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import AlertKindsMenu from './AlertKindsMenu';
import AlertRow from './AlertRow';
import AlertSoundMenu from './AlertSoundMenu';
import type { Alerts } from './useAlerts';

interface Props {
  alerts: Alerts;
  /** What was new when the bell was opened. */
  fresh: ReadonlySet<string>;
  onClose: () => void;
}

/** What happened in the last 7 days, newest first, and what the bell does about it. */
export default function AlertPanel({ alerts, fresh, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { feed, error, saving, save } = alerts;
  return (
    <>
      <Stack direction="row" sx={{ alignItems: 'center', px: 2, py: 1 }}>
        <Typography variant="subtitle1" component="h2" sx={{ flex: 1 }}>
          {t('marketing.alerts.title')}
        </Typography>
        {feed && (
          <>
            <AlertSoundMenu prefs={feed.prefs} busy={saving} onSave={save} />
            <AlertKindsMenu off={feed.prefs.off_kinds} busy={saving} onSave={save} />
          </>
        )}
      </Stack>
      <Divider />
      <Box sx={{ overflowY: 'auto', minHeight: 0 }} data-testid="alert-panel">
        {error && (
          <Alert severity="error" sx={{ m: 1 }}>
            {parseApiError(error)}
          </Alert>
        )}
        {!feed && !error && <LinearProgress aria-label={t('marketing.alerts.loading')} />}
        {feed?.items.length === 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
            {t('marketing.alerts.empty')}
          </Typography>
        )}
        <List disablePadding>
          {feed?.items.map((alert) => (
            <AlertRow key={alert.id} alert={alert} fresh={alert.unread || fresh.has(alert.id)} onOpen={onClose} />
          ))}
        </List>
      </Box>
    </>
  );
}

import { fireAndForget, logs } from '@duncit/logs';
import { useQuery } from '@apollo/client/react';
import { Alert, List, ListItem, ListItemText, Paper, Stack, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';
import { Loader, StatusChip } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { CHECK_COLOR, CHECK_KEY_LABEL, CHECK_LABEL, SOURCE_LABEL } from '../copy';
import { GOOGLE_DRIVE_DIAGNOSTICS, type DriveCheck, type DriveDiagnostics } from '../queries';

/** One check: what it found, and what to do when something is wrong. */
function CheckRow({ check }: Readonly<{ check: DriveCheck }>) {
  const { t } = useTranslation();
  return (
    <ListItem disableGutters alignItems="flex-start" data-testid={`drive-check-${check.key}`}>
      <Stack spacing={0.5} sx={{ width: '100%' }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <StatusChip size="small" status={check.status} colorMap={CHECK_COLOR} label={t(CHECK_LABEL[check.status])} />
          <Typography variant="subtitle2">{CHECK_KEY_LABEL[check.key] ? t(CHECK_KEY_LABEL[check.key]) : check.key}</Typography>
        </Stack>
        <ListItemText primary={check.detail} secondary={check.fix ? t('marketing.googleDrive.checkFix', { vars: { fix: check.fix } }) : undefined} slotProps={{ primary: { sx: { overflowWrap: 'anywhere' } } }} />
      </Stack>
    </ListItem>
  );
}

/**
 * Why Drive works or does not, one check at a time — the OAuth client, the
 * service account, the connected accounts, the granted scope, a live token,
 * the Drive API and a listing — each with what to do about it. Read only.
 */
export default function DiagnosticsPanel() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const query = useQuery<{ googleDriveDiagnostics: DriveDiagnostics }>(GOOGLE_DRIVE_DIAGNOSTICS, { fetchPolicy: 'network-only', notifyOnNetworkStatusChange: true });
  const report = query.data?.googleDriveDiagnostics;

  return (
    <Paper variant="outlined" sx={{ p: 2 }} data-testid="drive-diagnostics-panel">
      <Stack spacing={1.5}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Typography variant="subtitle1" component="h3" sx={{ flex: 1 }}>
            {t('marketing.googleDrive.diagnosticsTitle')}
          </Typography>
          <DuncitButton size="small" startIcon={<RefreshIcon />} loading={query.loading} onClick={() => fireAndForget(query.refetch(), logs.portal.marketing, 'googleDrive', 'DiagnosticsPanel')} data-testid="drive-diagnostics-rerun">
            {t('marketing.googleDrive.diagnosticsRerun')}
          </DuncitButton>
        </Stack>
        {query.error && <Alert severity="error">{parseApiError(query.error)}</Alert>}
        {!report && query.loading && <Loader />}
        {report && (
          <>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('marketing.googleDrive.diagnosticsAs', { vars: { source: t(SOURCE_LABEL[report.source]), email: report.account_email || t('marketing.googleDrive.nobody'), at: formatDateTime(report.checked_at) } })}
            </Typography>
            <List dense disablePadding>
              {report.checks.map((check) => (
                <CheckRow key={check.key} check={check} />
              ))}
            </List>
          </>
        )}
      </Stack>
    </Paper>
  );
}

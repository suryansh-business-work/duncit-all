import { useMutation } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import GoogleIcon from '@mui/icons-material/Google';
import LinkOffIcon from '@mui/icons-material/LinkOff';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { useSmartAction } from '../../common/useSmartAction';
import { useReputationCopy } from '../copy';
import { DISCONNECT_GOOGLE, GOOGLE_CONNECT_URL, type GoogleStatus } from '../reputation.documents';
import { connectKey, OWNER_ONLY } from '../reputation.rules';
import Panel from '../Panel';
import GoogleLocations from './GoogleLocations';
import { GOOGLE_REFRESH } from './googleRefresh';

/** One fact about the linked profile: its name on the left, the value on the right. */
function LinkedRow({ label, value, testId }: Readonly<{ label: string; value: string; testId: string }>) {
  return (
    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1.5 }} data-testid={testId}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      <Typography variant="body2" sx={{ fontWeight: 600, textAlign: 'right', wordBreak: 'break-word' }}>
        {value}
      </Typography>
    </Stack>
  );
}

/**
 * The Google link's state in words, the account and location in use, and the
 * owner's buttons: Connect (Google's own sign-in page), Disconnect after a
 * confirmation, and the location to map when the account has several.
 */
export default function GoogleStatusCard({ venueId, status }: Readonly<{ venueId: string; status: GoogleStatus }>) {
  const { t } = useReputationCopy();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const confirm = useConfirm();
  const [connectUrl] = useMutation(GOOGLE_CONNECT_URL);
  const [disconnect] = useMutation(DISCONNECT_GOOGLE, { refetchQueries: GOOGLE_REFRESH });
  const action = useSmartAction(t, 'venueReputation.google.failed', 'reputation.google', OWNER_ONLY);
  const { state } = status;
  const connect = async () => {
    const url = await action.run(async () => (await connectUrl({ variables: { venue_id: venueId } })).data?.venueGoogleConnectUrl);
    if (url) globalThis.location.assign(url);
  };
  const askDisconnect = async () => {
    const ok = await confirm({
      title: t('venueReputation.google.disconnectTitle'),
      message: t('venueReputation.google.disconnectText'),
      confirmLabel: t('venueReputation.google.disconnect'),
      cancelLabel: t('venueReputation.common.cancel'),
      destructive: true,
    });
    if (ok) await action.run(() => disconnect({ variables: { venue_id: venueId } }));
  };
  return (
    <Panel title={t(`venueReputation.google.states.${state}`)} testId="reputation-google">
      <Typography variant="body2">{t(`venueReputation.google.help.${state}`)}</Typography>
      {status.google_email ? <LinkedRow label={t('venueReputation.google.account')} value={status.google_email} testId="reputation-google-account" /> : null}
      {status.location_title ? <LinkedRow label={t('venueReputation.google.location')} value={status.location_title} testId="reputation-google-location" /> : null}
      {status.last_sync_at ? (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('venueReputation.google.lastSync', { vars: { date: formatDateTime(status.last_sync_at) } })}
        </Typography>
      ) : null}
      {status.oauth_ready ? null : (
        <Alert severity="info" data-testid="reputation-google-not-ready">
          {t('venueReputation.google.notReady')}
        </Alert>
      )}
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
        {status.oauth_ready ? (
          <DuncitButton variant="contained" startIcon={<GoogleIcon />} disabled={action.busy} onClick={connect} data-testid="reputation-google-connect">
            {t(connectKey(state))}
          </DuncitButton>
        ) : null}
        {state === 'NOT_CONNECTED' ? null : (
          <DuncitButton color="error" variant="outlined" startIcon={<LinkOffIcon />} disabled={action.busy} onClick={askDisconnect} data-testid="reputation-google-disconnect">
            {t('venueReputation.google.disconnect')}
          </DuncitButton>
        )}
      </Stack>
      {action.error ? (
        <Alert severity="error" role="alert" data-testid="reputation-google-action-error">
          {action.error}
        </Alert>
      ) : null}
      {state === 'CONNECTED' && !status.location_chosen ? <GoogleLocations venueId={venueId} /> : null}
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('venueReputation.google.notEndorsed')}
      </Typography>
    </Panel>
  );
}

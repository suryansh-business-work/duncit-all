import { useState } from 'react';
import { Alert, Chip, Stack, Typography } from '@mui/material';
import QrCode2Icon from '@mui/icons-material/QrCode2';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { waAccountLabel, waConnectionStatusView } from '@duncit/utils';
import type { WaAccount } from '../../../../components/wa-shared/waAccounts.gql';
import PairingCode from './PairingCode';
import QrCode from './QrCode';
import { useLinkQr } from './useLinkQr';
import type { WaAccountsState } from './useWaAccounts';

interface Props {
  account: WaAccount;
  wa: WaAccountsState;
  /** Something else is connected, so linking this one can be given up. */
  canCancel: boolean;
  onLogout: (account: WaAccount) => void;
}

/**
 * Linking one account: its QR is on screen as soon as the gateway has one, with the three steps to
 * scan it, or a code to type for a phone that cannot scan. A session that stalls offers Restart.
 */
export default function LinkPanel({ account, wa, canCancel, onLogout }: Readonly<Props>) {
  const { t } = useTranslation();
  const [withNumber, setWithNumber] = useState(false);
  const run = (restart: boolean) => fireAndForget(wa.start(account.id, restart), logs.portal.crm, 'LinkPanel', 'start');
  const qr = useLinkQr(account, () => run(true));
  const view = waConnectionStatusView(account.status);
  const connecting = account.status === 'CONNECTING';
  const busy = wa.busy !== null;
  const stalled = connecting || account.status === 'ERROR';
  // The gateway holds a failure's reason in memory only, so after it restarts a failed session has none.
  const failedNoReason = account.status === 'ERROR' ? t('crm.tools.sessionFailedNoReason') : null;
  const error = wa.actionError || account.last_error || failedNoReason;
  const label = waAccountLabel(account, t('crmWaGen.accounts.unnamed'));
  const waiting = account.is_linked ? t('crmWaGen.accounts.resuming', { vars: { account: label } }) : t('crmWaGen.accounts.preparing');
  const shown = connecting || busy;

  return (
    <Stack component="section" aria-label={t('crmWaGen.accounts.linkTitle')} spacing={2} data-testid="wa-link-panel">
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography component="h3" sx={{ fontWeight: 800 }}>
          {t('crmWaGen.accounts.linkTitle')}
        </Typography>
        <Chip size="small" label={t(view.labelKey)} color={view.tone} />
      </Stack>
      {error ? <Alert severity="error">{error}</Alert> : null}
      {shown ? (
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} sx={{ alignItems: { xs: 'center', md: 'flex-start' } }}>
          <QrCode qr={qr} waitingText={waiting} />
          <Stack spacing={1.5} sx={{ flex: 1 }}>
            <Stack component="ol" spacing={1} sx={{ m: 0, pl: 2.5 }}>
              <Typography component="li">{t('crmWaGen.accounts.step1')}</Typography>
              <Typography component="li">{t('crmWaGen.accounts.step2')}</Typography>
              <Typography component="li">{t('crmWaGen.accounts.step3')}</Typography>
            </Stack>
            {withNumber ? <PairingCode accountId={account.id} /> : null}
            <DuncitButton size="small" onClick={() => setWithNumber((on) => !on)} disabled={!qr && !withNumber} sx={{ alignSelf: 'flex-start' }}>
              {withNumber ? t('crmWaGen.accounts.withQr') : t('crmWaGen.accounts.withNumber')}
            </DuncitButton>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('crm.tools.helpStepStuck')}
            </Typography>
          </Stack>
        </Stack>
      ) : (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('crmWaGen.accounts.stopped')}
        </Typography>
      )}
      <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        {account.is_linked ? (
          <DuncitButton color="error" disabled={busy} onClick={() => onLogout(account)}>
            {t('crmWaGen.accounts.logoutOf', { vars: { account: label } })}
          </DuncitButton>
        ) : null}
        {canCancel ? (
          <DuncitButton disabled={busy} onClick={() => fireAndForget(wa.cancelLinking(account.id), logs.portal.crm, 'LinkPanel', 'cancel')}>
            {t('crmWaGen.accounts.cancelLinking')}
          </DuncitButton>
        ) : null}
        <DuncitButton
          variant={stalled ? 'outlined' : 'contained'}
          startIcon={stalled ? <RestartAltIcon /> : <QrCode2Icon />}
          loading={busy}
          disabled={busy}
          onClick={() => run(stalled)}
        >
          {stalled ? t('crm.tools.restartConnection') : t('crmWaGen.accounts.start')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}

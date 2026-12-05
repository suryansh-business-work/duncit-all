import { useState } from 'react';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import QrCode2Icon from '@mui/icons-material/QrCode2';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { QueryGuard, StatusChip } from '@duncit/ui';
import { statusLabel } from '../numberColumns';
import LinkQr from './LinkQr';
import PairingCodePanel from './PairingCodePanel';
import { useLinkAccount } from './useLinkAccount';

interface Props {
  /** The account being linked; null keeps the dialog closed. */
  accountId: string | null;
  /** A change is on its way: the buttons wait. */
  busy: boolean;
  onStart: (id: string, restart: boolean) => Promise<unknown>;
  onCancelLinking: (id: string) => Promise<boolean>;
  /** The number is connected. */
  onLinked: () => void;
  onClose: () => void;
}

const TITLE_ID = 'agents-wa-link-title';
const LOG_PAGE = 'OpenwaLink';

/**
 * Linking one WhatsApp number for the bots: its QR as soon as the gateway has one, with the steps to scan
 * it, or a code to type on a phone that cannot scan. A stalled session can be restarted, and an account
 * nobody scanned can be given up. Closing leaves it waiting; it can be continued from its row.
 */
export default function LinkAccountDialog({ accountId, busy, onStart, onCancelLinking, onLinked, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const [withNumber, setWithNumber] = useState(false);
  const link = useLinkAccount(accountId, onLinked);
  const id = accountId ?? '';
  const stalled = link.connecting || link.status === 'ERROR';
  const cancelLinking = async () => {
    if (await onCancelLinking(id)) onClose();
  };

  return (
    <Dialog open={!!accountId} onClose={onClose} fullWidth maxWidth="md" aria-labelledby={TITLE_ID}>
      <DialogTitle id={TITLE_ID}>{t('agents.whatsappBots.link.title')}</DialogTitle>
      <DialogContent>
        <QueryGuard loading={link.loading} error={link.error}>
          <Stack spacing={2}>
            <div>
              <StatusChip status={link.status} label={statusLabel(link.status, t)} />
            </div>
            {link.lastError ? <Alert severity="error">{link.lastError}</Alert> : null}
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} sx={{ alignItems: { xs: 'center', md: 'flex-start' } }}>
              <LinkQr qr={link.qr} waitingText={link.connecting ? t('agents.whatsappBots.link.preparing') : t('agents.whatsappBots.link.stopped')} />
              <Stack spacing={1.5} sx={{ flex: 1 }}>
                <Stack component="ol" spacing={1} sx={{ m: 0, pl: 2.5 }}>
                  <Typography component="li">{t('agents.whatsappBots.link.step1')}</Typography>
                  <Typography component="li">{t('agents.whatsappBots.link.step2')}</Typography>
                  <Typography component="li">{t('agents.whatsappBots.link.step3')}</Typography>
                </Stack>
                {withNumber ? <PairingCodePanel accountId={id} /> : null}
                <DuncitButton size="small" onClick={() => setWithNumber((on) => !on)} sx={{ alignSelf: 'flex-start' }}>
                  {withNumber ? t('crmWaGen.accounts.withQr') : t('crmWaGen.accounts.withNumber')}
                </DuncitButton>
              </Stack>
            </Stack>
          </Stack>
        </QueryGuard>
      </DialogContent>
      <DialogActions>
        <DuncitButton color="error" disabled={busy} onClick={() => fireAndForget(cancelLinking(), logs.portal.agents, LOG_PAGE, 'cancel')}>
          {t('agents.whatsappBots.link.cancelLinking')}
        </DuncitButton>
        <DuncitButton
          variant="outlined"
          startIcon={stalled ? <RestartAltIcon /> : <QrCode2Icon />}
          disabled={busy}
          onClick={() => fireAndForget(onStart(id, stalled), logs.portal.agents, LOG_PAGE, 'start')}
        >
          {stalled ? t('agents.whatsappBots.link.restart') : t('agents.whatsappBots.link.start')}
        </DuncitButton>
        <DuncitButton variant="contained" onClick={onClose}>
          {t('shell.common.close')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}

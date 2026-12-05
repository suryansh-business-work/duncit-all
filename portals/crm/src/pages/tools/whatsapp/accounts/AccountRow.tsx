import { Avatar, Box, Chip, Stack, Typography } from '@mui/material';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { waAccountLabel, waConnectionStatusView, waOnGroupsEngine } from '@duncit/utils';
import type { WaAccount } from '../../../../components/wa-shared/waAccounts.gql';
import type { WaAccountsState } from './useWaAccounts';

interface Props {
  account: WaAccount;
  wa: WaAccountsState;
  onLogout: (account: WaAccount) => void;
}

/** One linked account: who it is, how it is doing, and Disconnect / Reconnect / Log out. */
export default function AccountRow({ account, wa, onLogout }: Readonly<Props>) {
  const { t } = useTranslation();
  const label = waAccountLabel(account, t('crmWaGen.accounts.unnamed'));
  const view = waConnectionStatusView(account.status);
  const connected = account.status === 'CONNECTED';
  const busy = wa.busy !== null;
  const vars = { account: label };
  return (
    <Stack
      component="li"
      direction={{ xs: 'column', sm: 'row' }}
      spacing={1.5}
      sx={{ alignItems: { sm: 'center' }, p: 1.5, border: 1, borderColor: 'divider', borderRadius: 2 }}
      data-testid={`wa-account-${account.id}`}
    >
      <Avatar sx={{ bgcolor: connected ? 'success.main' : 'action.disabledBackground', color: connected ? 'success.contrastText' : 'text.secondary' }}>
        <WhatsAppIcon />
      </Avatar>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography sx={{ fontWeight: 800 }}>{label}</Typography>
          <Chip size="small" label={t(view.labelKey)} color={view.tone} />
          {waOnGroupsEngine(account) ? <Chip size="small" variant="outlined" label={t('crmWaGen.accounts.engineGroups')} /> : null}
        </Stack>
        <Typography variant="caption" sx={{ color: account.last_error ? 'error.main' : 'text.secondary' }}>
          {account.last_error || t('crm.tools.sessionSaved')}
        </Typography>
      </Box>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        {connected ? (
          <DuncitButton
            size="small"
            disabled={busy}
            aria-label={t('crmWaGen.accounts.disconnectOf', { vars })}
            onClick={() => fireAndForget(wa.disconnect(account.id), logs.portal.crm, 'AccountRow', 'disconnect')}
          >
            {t('crm.tools.disconnect')}
          </DuncitButton>
        ) : (
          <DuncitButton
            size="small"
            variant="outlined"
            disabled={busy || account.status === 'CONNECTING'}
            aria-label={t('crmWaGen.accounts.reconnectOf', { vars })}
            onClick={() => fireAndForget(wa.start(account.id, account.status === 'ERROR'), logs.portal.crm, 'AccountRow', 'reconnect')}
          >
            {t('crmWaGen.accounts.reconnect')}
          </DuncitButton>
        )}
        <DuncitButton
          size="small"
          color="error"
          variant="outlined"
          disabled={busy}
          aria-label={t('crmWaGen.accounts.logoutOf', { vars })}
          onClick={() => onLogout(account)}
        >
          {t('crmWaGen.accounts.logout')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}

import { useState } from 'react';
import { Alert, Card, CardContent, Chip, Divider, Stack, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import GroupAddIcon from '@mui/icons-material/GroupAdd';
import { DuncitButton } from '@duncit/buttons';
import { notify } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { WA_GROUPS_ENGINE, waAccountLabel, waAccountsView } from '@duncit/utils';
import type { WaAccount } from '../../../../components/wa-shared/waAccounts.gql';
import AccountRow from './AccountRow';
import LinkPanel from './LinkPanel';
import LogoutDialog from './LogoutDialog';
import { useGroupsEngine } from './useGroupsEngine';
import type { WaAccountsState } from './useWaAccounts';

/**
 * The WhatsApp accounts the CRM works with. With none connected the QR to scan is already there; once
 * one is, it is listed with Log out, and another can be connected beside it.
 */
export default function WhatsAppAccounts({ wa }: Readonly<{ wa: WaAccountsState }>) {
  const { t } = useTranslation();
  const [leaving, setLeaving] = useState<WaAccount | null>(null);
  const groupsEngine = useGroupsEngine();
  const { linking, linked } = waAccountsView(wa.accounts);
  const connected = wa.accounts.filter((account) => account.status === 'CONNECTED').length;
  const nameOf = (account: WaAccount) => waAccountLabel(account, t('crmWaGen.accounts.unnamed'));

  const logout = async (account: WaAccount, addNext: boolean) => {
    const ok = await wa.logout(account.id, addNext);
    setLeaving(null);
    if (ok) notify(t('crmWaGen.accounts.loggedOut', { vars: { account: nameOf(account) } }), 'success');
  };

  return (
    <Card variant="outlined" sx={{ borderRadius: 3 }}>
      <CardContent>
        <Stack spacing={2}>
          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography component="h2" sx={{ fontWeight: 800 }}>
              {t('crmWaGen.accounts.title')}
            </Typography>
            <Chip size="small" color={connected > 0 ? 'success' : 'default'} label={t('crmWaGen.accounts.connected', { count: connected })} />
            {connected > 0 && !linking ? (
              <DuncitButton
                size="small"
                variant="contained"
                startIcon={<AddIcon />}
                loading={wa.busy === 'new'}
                disabled={wa.busy !== null}
                onClick={() => fireAndForget(wa.add(), logs.portal.crm, 'WhatsAppAccounts', 'add')}
                sx={{ ml: 'auto' }}
              >
                {t('crmWaGen.accounts.add')}
              </DuncitButton>
            ) : null}
            {connected > 0 && !linking && groupsEngine ? (
              <Tooltip describeChild title={t('crmWaGen.accounts.addForGroupsHint')}>
                <DuncitButton
                  size="small"
                  variant="outlined"
                  startIcon={<GroupAddIcon />}
                  disabled={wa.busy !== null}
                  onClick={() => fireAndForget(wa.add(WA_GROUPS_ENGINE), logs.portal.crm, 'WhatsAppAccounts', 'addForGroups')}
                >
                  {t('crmWaGen.accounts.addForGroups')}
                </DuncitButton>
              </Tooltip>
            ) : null}
          </Stack>
          {wa.actionError && !linking ? <Alert severity="error">{wa.actionError}</Alert> : null}
          {linked.length > 0 ? (
            <Stack component="ul" spacing={1} sx={{ m: 0, p: 0, listStyle: 'none' }}>
              {linked.map((account) => (
                <AccountRow key={account.id} account={account} wa={wa} onLogout={setLeaving} />
              ))}
            </Stack>
          ) : null}
          {linking && linked.length > 0 ? <Divider /> : null}
          {linking ? <LinkPanel key={linking.id} account={linking} wa={wa} canCancel={connected > 0} onLogout={setLeaving} /> : null}
        </Stack>
      </CardContent>
      <LogoutDialog
        account={leaving ? nameOf(leaving) : null}
        busy={wa.busy !== null}
        onClose={() => setLeaving(null)}
        onLogout={(addNext) => {
          if (leaving) fireAndForget(logout(leaving, addNext), logs.portal.crm, 'WhatsAppAccounts', 'logout');
        }}
      />
    </Card>
  );
}

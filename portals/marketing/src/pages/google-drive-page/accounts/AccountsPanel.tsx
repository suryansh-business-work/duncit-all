import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Paper, Stack, Typography } from '@mui/material';
import AddLinkIcon from '@mui/icons-material/AddLink';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, clientTableFetch } from '@duncit/table';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { GOOGLE_DRIVE_ACCOUNTS, type DriveAccount, type DriveStatus } from '../queries';
import type { DrivePowers } from '../roles';
import { getAccountColumns } from './accountColumns';
import ConnectResult from './ConnectResult';
import { useAccountActions } from './useAccountActions';

const getRowId = (row: DriveAccount) => row.id;
const searchOf = (row: DriveAccount) => row.email;

/** The service account: always there when it is set up, and the fallback when no Google account is the default. */
function ServiceAccountCard({ status, canManage, busy, onUse }: Readonly<{ status: DriveStatus; canManage: boolean; busy: boolean; onUse: () => void }>) {
  const { t } = useTranslation();
  if (!status.service_account_email) return null;
  const inUse = status.source === 'SERVICE_ACCOUNT';
  return (
    <Paper variant="outlined" sx={{ p: 2 }} data-testid="drive-service-account">
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
        <Stack sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="subtitle2">{t('marketing.googleDrive.serviceAccount')}</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }}>
            {status.service_account_email}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t(inUse ? 'marketing.googleDrive.serviceAccountInUse' : 'marketing.googleDrive.serviceAccountFallback')}
          </Typography>
        </Stack>
        {canManage && !inUse && (
          <DuncitButton size="small" disabled={busy} onClick={onUse} data-testid="drive-use-service-account">
            {t('marketing.googleDrive.useServiceAccount')}
          </DuncitButton>
        )}
      </Stack>
    </Paper>
  );
}

/**
 * The Google accounts Drive can be read as. The default one is what every
 * Drive screen, Reel Studio, the Media Library and the MCP tools use; without
 * one, the service account is used and sees only what is shared with it.
 */
export default function AccountsPanel({ powers, status }: Readonly<{ powers: DrivePowers; status: DriveStatus | null }>) {
  const { t } = useTranslation();
  const query = useQuery<{ googleDriveAccounts: DriveAccount[] }>(GOOGLE_DRIVE_ACCOUNTS, { fetchPolicy: 'cache-and-network' });
  const accounts = query.data?.googleDriveAccounts;
  const { connect, makeDefault, remove, busy } = useAccountActions();
  const columns = useMemo(
    () => getAccountColumns(t, { canManage: powers.manage, busy, onDefault: makeDefault, onReconnect: (account) => connect(account.email), onDisconnect: remove }),
    [t, powers.manage, busy, makeDefault, connect, remove],
  );
  const fetchRows = useMemo(() => clientTableFetch(accounts ?? [], searchOf, columns), [accounts, columns]);
  const canConnect = powers.manage && status?.oauth_configured === true;

  return (
    <Stack spacing={2} data-testid="drive-accounts-panel">
      <ConnectResult />
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('marketing.googleDrive.accountsHint')}
      </Typography>
      {status && !status.oauth_configured && (
        <Alert severity="warning" data-testid="drive-oauth-missing">
          {t('marketing.googleDrive.oauthMissing', { vars: { uri: status.redirect_uri } })}
        </Alert>
      )}
      {query.error && <Alert severity="error">{parseApiError(query.error)}</Alert>}
      {status && <ServiceAccountCard status={status} canManage={powers.manage} busy={busy} onUse={() => makeDefault(null)} />}
      {accounts && (
        <DuncitTable<DriveAccount>
          ariaLabel={t('marketing.googleDrive.accountsTable')}
          tableId="marketing-google-drive-accounts"
          columns={columns}
          fetchRows={fetchRows}
          getRowId={getRowId}
          emptyText={t('marketing.googleDrive.noAccounts')}
          searchPlaceholder={t('marketing.googleDrive.searchAccounts')}
          toolbarActions={
            canConnect ? (
              <DuncitButton variant="contained" startIcon={<AddLinkIcon />} disabled={busy} onClick={() => connect()} data-testid="drive-connect">
                {t('marketing.googleDrive.connect')}
              </DuncitButton>
            ) : undefined
          }
        />
      )}
    </Stack>
  );
}

import { Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { dateColumn, type DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import type { Translate } from '@duncit/shell';
import type { DriveAccount } from '../queries';

export interface AccountRowActions {
  canManage: boolean;
  busy: boolean;
  onDefault: (account: DriveAccount) => void;
  onReconnect: (account: DriveAccount) => void;
  onDisconnect: (account: DriveAccount) => void;
}

/** Working, the default, or refused by Google — with Google's reason. */
function AccountState({ account, t }: Readonly<{ account: DriveAccount; t: Translate }>) {
  if (account.last_error) {
    return (
      <Stack spacing={0.25}>
        <StatusChip size="small" status="error" colorMap={{ error: 'error' }} label={t('marketing.googleDrive.accountFailing')} />
        <Typography variant="caption" sx={{ color: 'error.main', overflowWrap: 'anywhere' }}>
          {account.last_error}
        </Typography>
      </Stack>
    );
  }
  if (account.is_default) return <StatusChip size="small" status="default" colorMap={{ default: 'success' }} label={t('marketing.googleDrive.accountDefault')} />;
  return <StatusChip size="small" status="ok" colorMap={{ ok: 'default' }} label={t('marketing.googleDrive.accountConnected')} />;
}

/** Each connected account: its address, whether it works and is the default, when it was connected, and what can be done to it. */
export function getAccountColumns(t: Translate, actions: AccountRowActions): DuncitColumn<DriveAccount>[] {
  const columns: DuncitColumn<DriveAccount>[] = [
    { field: 'email', headerName: t('marketing.googleDrive.colAccount'), type: 'text', flex: 1, minWidth: 220 },
    {
      field: 'is_default',
      headerName: t('marketing.googleDrive.colState'),
      type: 'text',
      width: 260,
      sortable: false,
      filterable: false,
      cellRenderer: (row) => <AccountState account={row} t={t} />,
    },
    dateColumn<DriveAccount>({ field: 'connected_at', headerName: t('marketing.googleDrive.colConnected'), width: 180 }),
  ];
  if (!actions.canManage) return columns;
  columns.push({
    field: 'id',
    headerName: t('marketing.googleDrive.colActions'),
    type: 'actions',
    width: 330,
    cellRenderer: (row) => (
      <Stack direction="row" spacing={1}>
        {!row.is_default && (
          <DuncitButton size="small" disabled={actions.busy} onClick={() => actions.onDefault(row)} data-testid={`drive-account-default-${row.id}`}>
            {t('marketing.googleDrive.makeDefault')}
          </DuncitButton>
        )}
        <DuncitButton size="small" disabled={actions.busy} onClick={() => actions.onReconnect(row)} data-testid={`drive-account-reconnect-${row.id}`}>
          {t('marketing.googleDrive.reconnect')}
        </DuncitButton>
        <DuncitButton size="small" color="error" disabled={actions.busy} onClick={() => actions.onDisconnect(row)} data-testid={`drive-account-disconnect-${row.id}`}>
          {t('marketing.googleDrive.disconnect')}
        </DuncitButton>
      </Stack>
    ),
  });
  return columns;
}

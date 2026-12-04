import { useCallback, useMemo, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useSearchParams } from 'react-router';
import { Alert, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAccess } from '../shared/access';
import AccountDrawer from './AccountDrawer';
import NewAccountDialog, { type AccountPreset } from './NewAccountDialog';
import VaultStatusCard from './VaultStatusCard';
import { buildAccountColumns } from './columns';
import { ACCOUNTS_TABLE, type AccountRow } from './queries';

const getRowId = (row: AccountRow) => row.id;

/** The link an assistant hands a person (simulatorAddAccountLink): ?add=1&application=<key>&environment=<env>. */
const ENTRY_PARAMS = ['add', 'application', 'environment'] as const;

const presetOf = (params: URLSearchParams): AccountPreset | null =>
  params.get('add') === '1' ? { key: params.get('application') ?? '', environment: params.get('environment') ?? '' } : null;

/** Credential Vault: the demo and test accounts sessions sign in with. Nothing here can show what signs them in. */
export default function VaultPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const { can } = useSimulatorAccess();
  const refetchRef = useRef<(() => void) | null>(null);
  const [account, setAccount] = useState<AccountRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [params, setParams] = useSearchParams();
  const preset = can('simulator.credentials.create') ? presetOf(params) : null;
  const fetchRows = useApolloTableFetch<AccountRow>(client, ACCOUNTS_TABLE, 'simulatorAccountsTable');
  const columns = useMemo(() => buildAccountColumns(t), [t]);
  const reload = useCallback(() => refetchRef.current?.(), []);
  const onChanged = useCallback(
    (changed: AccountRow) => {
      setAccount(changed);
      reload();
    },
    [reload],
  );
  const closeNew = useCallback(() => {
    setCreating(false);
    setParams(
      (current) => {
        ENTRY_PARAMS.forEach((name) => current.delete(name));
        return current;
      },
      { replace: true },
    );
  }, [setParams]);

  return (
    <Stack spacing={3}>
      <PageHeader title={t('simulator.nav.vault')} subtitle={t('simulatorAdmin.vault.subtitle')} />
      <Alert severity="info">{t('simulatorAdmin.vault.neverShown')}</Alert>
      {can('simulator.credentials.rotate') && <VaultStatusCard />}
      <DuncitTable<AccountRow>
        ariaLabel={t('simulator.nav.vault')}
        tableId="tech-simulator-vault"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={setAccount}
        refetchRef={refetchRef}
        emptyText={t('simulatorAdmin.vault.empty')}
        defaultSort={{ field: 'label', dir: 'asc' }}
        searchPlaceholder={t('simulatorAdmin.vault.search')}
        toolbarActions={
          can('simulator.credentials.create') && (
            <DuncitButton size="small" variant="contained" startIcon={<AddIcon />} onClick={() => setCreating(true)}>
              {t('simulatorAdmin.vault.add')}
            </DuncitButton>
          )
        }
      />
      {account && <AccountDrawer key={account.id} account={account} onClose={() => setAccount(null)} onChanged={onChanged} />}
      {(creating || preset) && <NewAccountDialog preset={creating ? null : preset} onClose={closeNew} onSaved={reload} />}
    </Stack>
  );
}

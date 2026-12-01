import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import LockResetIcon from '@mui/icons-material/LockReset';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { QueryGuard, SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import Facts from '../../security/Facts';
import { useSimulatorAction } from '../shared/useSimulatorAction';
import { RESEAL_VAULT, VAULT_STATUS } from './queries';

/** How the vault is sealed, and the one button that moves every account to the newest key. */
export default function VaultStatusCard() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { busy, run } = useSimulatorAction('SimulatorVault');
  const { data, loading, error, refetch } = useQuery(VAULT_STATUS, { fetchPolicy: 'cache-and-network' });
  const [reseal] = useMutation(RESEAL_VAULT);
  const status = data?.simulatorVaultStatus;

  const onReseal = async () => {
    const ok = await confirm({ title: t('simulatorAdmin.vault.resealTitle'), message: t('simulatorAdmin.vault.resealBody'), confirmLabel: t('simulatorAdmin.vault.reseal') });
    if (!ok) return;
    const done = await run('reseal', () => reseal(), t('simulatorAdmin.vault.resealed'));
    if (done) await refetch();
  };

  return (
    <SectionCard
      title={t('simulatorAdmin.vault.keyTitle')}
      subtitle={t('simulatorAdmin.vault.keySubtitle')}
      action={
        <DuncitButton size="small" variant="outlined" startIcon={<LockResetIcon />} loading={busy} disabled={!status} onClick={onReseal}>
          {t('simulatorAdmin.vault.reseal')}
        </DuncitButton>
      }
    >
      <QueryGuard loading={loading && !status} error={status ? undefined : error} errorText={error && parseApiError(error)}>
        {status && (
          <Stack spacing={2}>
            <Facts
              items={[
                { label: t('simulatorAdmin.vault.keyId'), value: status.key_id, mono: true },
                { label: t('simulatorAdmin.vault.keyKind'), value: status.dedicated ? t('simulatorAdmin.vault.keyOwn') : t('simulatorAdmin.vault.keyDerived') },
                { label: t('simulatorAdmin.vault.keyAccounts'), value: String(status.accounts) },
                { label: t('simulatorAdmin.vault.keyWaiting'), value: String(status.waiting) },
              ]}
            />
            {status.waiting > 0 && <Alert severity="warning">{t('simulatorAdmin.vault.waitingNote')}</Alert>}
            {!status.dedicated && <Alert severity="info">{t('simulatorAdmin.vault.derivedNote')}</Alert>}
          </Stack>
        )}
      </QueryGuard>
    </SectionCard>
  );
}

import { useState } from 'react';
import { Alert, Box, Stack } from '@mui/material';
import { useConfirm } from '@duncit/dialogs';
import { DetailsDrawer } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import AccountActions from './AccountActions';
import AccountDialogs, { type AccountDialog } from './AccountDialogs';
import AccountFacts from './AccountFacts';
import type { AccountRow } from './queries';
import { useAccountWrites } from './useAccountWrites';

interface Props {
  account: AccountRow;
  onClose: () => void;
  onChanged: (account: AccountRow) => void;
}

interface TestResult {
  ok: boolean;
  text: string;
}

/** One account, what is known about it and what can be done to it. */
export default function AccountDrawer({ account, onClose, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const writes = useAccountWrites();
  const [dialog, setDialog] = useState<AccountDialog | null>(null);
  const [result, setResult] = useState<TestResult | null>(null);

  const onTest = async () => {
    const production = account.environment === 'PRODUCTION';
    const ok = !production || (await confirm({ title: t('simulatorAdmin.vault.testTitle'), message: t('simulatorAdmin.vault.testBody'), confirmLabel: t('simulatorAdmin.vault.test') }));
    if (!ok) return;
    setResult(null);
    const after = await writes.test(account);
    if (!after) return;
    // Only a sign-in that worked moves this time.
    const worked = after.last_success_at !== account.last_success_at;
    setResult(
      worked
        ? { ok: true, text: t('simulatorAdmin.vault.testOk') }
        : { ok: false, text: t('simulatorAdmin.vault.testFailed', { vars: { code: after.last_failure_code || t('simulatorAdmin.vault.noCode') } }) },
    );
    onChanged(after);
  };

  return (
    <>
      <DetailsDrawer open title={account.label} subtitle={account.identifier_hint} closeLabel={t('shell.common.close')} onClose={onClose}>
        <Stack spacing={2}>
          <AccountActions account={account} busy={writes.busy} onOpen={setDialog} onTest={onTest} />
          <Box role="status">{result && <Alert severity={result.ok ? 'success' : 'error'}>{result.text}</Alert>}</Box>
          <AccountFacts account={account} />
        </Stack>
      </DetailsDrawer>
      {dialog && <AccountDialogs open={dialog} account={account} writes={writes} onClose={() => setDialog(null)} onChanged={onChanged} />}
    </>
  );
}

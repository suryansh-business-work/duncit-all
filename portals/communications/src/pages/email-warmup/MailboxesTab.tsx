import { useCallback, useRef, useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import GoogleIcon from '@mui/icons-material/Google';
import DnsIcon from '@mui/icons-material/Dns';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { notify, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import AddSmtpDialog from './add-smtp';
import { useMailboxColumns } from './mailboxColumns';
import { WARMUP_MAILBOXES_TABLE, WARMUP_REMOVE, WARMUP_RUN_NOW, WARMUP_SET_ENABLED, type WarmupMailboxRow } from './queries';
import { useWarmupConnect } from './useWarmupConnect';

const getRowId = (row: WarmupMailboxRow) => row.id;

/** Mailboxes tab: connect Gmail mailboxes, add the SMTP sender, switch each one's warm-up on or off. */
export default function MailboxesTab() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const confirm = useConfirm();
  const refetchRef = useRef<(() => void) | null>(null);
  const refresh = useCallback(() => refetchRef.current?.(), []);
  const [smtpOpen, setSmtpOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const { startConnect, connecting, connectError, clearConnectError } = useWarmupConnect(refresh);
  const fetchRows = useApolloTableFetch<WarmupMailboxRow>(client, WARMUP_MAILBOXES_TABLE, 'emailWarmupMailboxesTable');
  const [setEnabled] = useMutation(WARMUP_SET_ENABLED);
  const [remove] = useMutation(WARMUP_REMOVE);
  const [runNow, running] = useMutation<{ emailWarmupRunNow: number }>(WARMUP_RUN_NOW);

  const act = useCallback(
    async (row: WarmupMailboxRow, work: () => Promise<unknown>, done: string) => {
      setBusyId(row.id);
      try {
        await work();
        notify(done, 'success');
        refresh();
      } catch (err) {
        notify(parseApiError(err), 'error');
      } finally {
        setBusyId(null);
      }
    },
    [refresh]
  );

  const onToggle = useCallback(
    (row: WarmupMailboxRow, enabled: boolean) =>
      act(row, () => setEnabled({ variables: { id: row.id, enabled } }), t(enabled ? 'emailWarmup.started' : 'emailWarmup.paused', { vars: { email: row.email } })),
    [act, setEnabled, t]
  );

  const onRemove = useCallback(
    async (row: WarmupMailboxRow) => {
      const ok = await confirm({
        title: t('emailWarmup.removeTitle', { vars: { email: row.email } }),
        message: t('emailWarmup.removeMessage'),
        confirmLabel: t('emailWarmup.remove'),
        destructive: true,
      });
      if (ok) await act(row, () => remove({ variables: { id: row.id } }), t('emailWarmup.removed', { vars: { email: row.email } }));
    },
    [act, confirm, remove, t]
  );

  const columns = useMailboxColumns({ onToggle, onRemove, busyId });

  const run = async () => {
    try {
      const { data } = await runNow();
      notify(t('emailWarmup.ranNow', { vars: { count: data?.emailWarmupRunNow ?? 0 } }), 'success');
      refresh();
    } catch (err) {
      notify(parseApiError(err), 'error');
    }
  };

  const actions = (
    <Stack direction="row" spacing={1}>
      <DuncitButton variant="contained" startIcon={<GoogleIcon />} loading={connecting} onClick={startConnect}>
        {t('emailWarmup.connectGmail')}
      </DuncitButton>
      <DuncitButton variant="outlined" startIcon={<DnsIcon />} onClick={() => setSmtpOpen(true)}>
        {t('emailWarmup.smtp.open')}
      </DuncitButton>
      <DuncitButton variant="text" startIcon={<PlayArrowIcon />} loading={running.loading} onClick={run}>
        {t('emailWarmup.runNow')}
      </DuncitButton>
    </Stack>
  );

  return (
    <Stack spacing={2}>
      {connectError ? (
        <Alert severity="error" onClose={clearConnectError}>
          {t('emailWarmup.connect.failed', { vars: { reason: connectError } })}
        </Alert>
      ) : null}
      <DuncitTable<WarmupMailboxRow>
        tableId="communications-email-warmup-mailboxes"
        ariaLabel={t('emailWarmup.tab.mailboxes')}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        refetchRef={refetchRef}
        toolbarActions={actions}
        emptyText={t('emailWarmup.noMailboxes')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
        searchPlaceholder={t('emailWarmup.searchMailboxes')}
      />
      <AddSmtpDialog open={smtpOpen} onClose={() => setSmtpOpen(false)} onAdded={refresh} />
    </Stack>
  );
}

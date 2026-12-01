import { useState } from 'react';
import { fireAndForget, logs } from '@duncit/logs';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useJobsStore } from '@/features/background-jobs/jobsStore';
import { useTranslation } from '@/hooks/useTranslation';
import { errorMessage } from '@/utils/errors';
import type { ListTable } from './listSource';

/** The confirm's copy per mode: the portal's question, and where to follow the delete on a phone. */
const COPY = {
  SELECTED: {
    title: 'shell.table.bulkDeleteSelectedTitle',
    message: 'crmApp.listTools.deleteSelectedMessage',
  },
  ALL: {
    title: 'shell.table.bulkDeleteAllTitle',
    message: 'crmApp.listTools.deleteAllMessage',
  },
} as const;

interface Props {
  open: boolean;
  mode: 'SELECTED' | 'ALL';
  table: ListTable;
  label: string;
  /** How many rows go: the server's count for ALL, the ticks for SELECTED. */
  count: number;
  ids: readonly string[];
  onClose: () => void;
  onStarted: () => void;
}

/**
 * "Delete N rows?" — asks first and says how many go, then hands the delete to
 * the server, which works through it in the background.
 */
export function BulkDeleteDialog({
  open,
  mode,
  table,
  label,
  count,
  ids,
  onClose,
  onStarted,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await useJobsStore
        .getState()
        .startBulkDelete({ table: table.name, mode, variables: table.variables, ids, label });
      onStarted();
    } catch (err) {
      setError(errorMessage(err, t('crmApp.common.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ConfirmDialog
      open={open}
      title={t(COPY[mode].title, { count })}
      message={t(COPY[mode].message, { count })}
      confirmLabel={t('shell.table.bulkDeleteConfirm')}
      cancelLabel={t('shell.common.cancel')}
      danger
      busy={busy}
      error={error}
      onConfirm={() => fireAndForget(start(), logs.crmApp, 'crm-app/BulkDelete', 'start')}
      onCancel={() => {
        setError(null);
        onClose();
      }}
      testID="bulk-delete-dialog"
    />
  );
}

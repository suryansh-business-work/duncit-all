import { useCallback, useEffect, useRef, useState } from 'react';
import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { useApolloTableFetch } from '@duncit/table';
import type { BackupSettingsForm } from '../backups/schema';
import {
  CLONE_POSTGRES_DATABASE,
  DELETE_POSTGRES_BACKUP,
  DELETE_POSTGRES_COPY,
  POSTGRES_BACKUPS,
  POSTGRES_BACKUP_STATE,
  POSTGRES_COPIES,
  POSTGRES_STORAGE,
  POSTGRES_TABLE_SIZES,
  REQUEST_POSTGRES_BACKUP_DOWNLOAD,
  RUN_POSTGRES_BACKUP,
  SAVE_POSTGRES_BACKUP_SETTINGS,
  type PostgresBackup,
  type PostgresBackupState,
  type PostgresCopy,
  type PostgresStorage,
  type PostgresTableSize,
} from './queries';

const LOOK_AGAIN_MS = 4000;

/** What the dialog makes a copy of: a backup, or the live database. */
export interface CloneSource {
  backup: string | null;
}

/** Everything the page does. It asks again by itself only while a backup or a copy is being made. */
export function usePostgres() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const confirm = useConfirm();
  const backupsRef = useRef<(() => void) | null>(null);
  const copiesRef = useRef<(() => void) | null>(null);
  const sizesRef = useRef<(() => void) | null>(null);
  const [cloneOf, setCloneOf] = useState<CloneSource | null>(null);

  const storage = useQuery<{ postgresStorage: PostgresStorage }>(POSTGRES_STORAGE, { fetchPolicy: 'cache-and-network' });
  const available = storage.data?.postgresStorage.available ?? false;
  const state = useQuery<PostgresBackupState>(POSTGRES_BACKUP_STATE, { fetchPolicy: 'cache-and-network', skip: !available });
  const job = state.data?.postgresJob ?? null;
  const working = job?.status === 'RUNNING';

  const [runBackup, running] = useMutation(RUN_POSTGRES_BACKUP);
  const [saveSettings, saving] = useMutation(SAVE_POSTGRES_BACKUP_SETTINGS);
  const [removeBackup] = useMutation(DELETE_POSTGRES_BACKUP);
  const [askDownload] = useMutation<{ requestPostgresBackupDownload: { url: string } }>(REQUEST_POSTGRES_BACKUP_DOWNLOAD);
  const [clone, cloning] = useMutation(CLONE_POSTGRES_DATABASE);
  const [removeCopy] = useMutation(DELETE_POSTGRES_COPY);

  const { refetch: refetchState } = state;
  const { refetch: refetchStorage } = storage;
  const refresh = useCallback(async () => {
    [backupsRef, copiesRef, sizesRef].forEach((table) => table.current?.());
    await Promise.all([refetchStorage(), refetchState()]);
  }, [refetchState, refetchStorage]);

  /** Does it, shows it on the page, and says what went wrong when it did. True when it worked. */
  const attempt = useCallback(
    async (work: () => Promise<unknown>, done?: string) => {
      try {
        await work();
        await refresh();
        if (done) notifySuccess(done);
        return true;
      } catch (error) {
        notifyError(error instanceof Error ? error.message : t('tech.postgres.failed'));
        return false;
      }
    },
    [refresh, t],
  );

  useEffect(() => {
    if (!working) return undefined;
    const timer = globalThis.setInterval(() => {
      // A look that fails is followed by the next one.
      refetchState().catch(() => undefined);
    }, LOOK_AGAIN_MS);
    return () => {
      globalThis.clearInterval(timer);
      // What was being made is in one of the tables now.
      [backupsRef, copiesRef].forEach((table) => table.current?.());
      refetchStorage().catch(() => undefined);
    };
  }, [working, refetchState, refetchStorage]);

  const onDownload = useCallback(
    async (row: PostgresBackup) => {
      try {
        const { data } = await askDownload({ variables: { name: row.name } });
        // A link lives for minutes, so it is opened at once and never kept on the page.
        if (data) globalThis.open(data.requestPostgresBackupDownload.url, '_blank', 'noopener');
      } catch (error) {
        notifyError(error instanceof Error ? error.message : t('tech.postgres.failed'));
      }
    },
    [askDownload, t],
  );

  const onDeleteBackup = useCallback(
    async ({ name }: PostgresBackup) => {
      const yes = await confirm({
        title: t('tech.postgres.deleteBackupTitle'),
        message: t('tech.postgres.deleteBackupMessage', { vars: { name } }),
        confirmLabel: t('tech.postgres.deleteBackup'),
        cancelLabel: t('tech.postgres.cancel'),
        destructive: true,
      });
      if (yes) await attempt(() => removeBackup({ variables: { name } }), t('tech.postgres.backupDeleted'));
    },
    [attempt, confirm, removeBackup, t],
  );

  const onDeleteCopy = useCallback(
    async ({ name }: PostgresCopy) => {
      const yes = await confirm({
        title: t('tech.postgres.deleteCopyTitle'),
        message: t('tech.postgres.deleteCopyMessage', { vars: { name } }),
        confirmLabel: t('tech.postgres.deleteCopy'),
        cancelLabel: t('tech.postgres.cancel'),
        destructive: true,
      });
      if (yes) await attempt(() => removeCopy({ variables: { name } }), t('tech.postgres.copyDeleted'));
    },
    [attempt, confirm, removeCopy, t],
  );

  return {
    storage: storage.data?.postgresStorage ?? null,
    loading: storage.loading,
    storageError: storage.error?.message ?? null,
    settings: state.data?.postgresBackupSettings ?? null,
    stateError: state.error?.message ?? null,
    job,
    busy: working || running.loading || cloning.loading,
    saving: saving.loading,
    cloning: cloning.loading,
    cloneOf,
    setCloneOf,
    refresh: () => attempt(() => Promise.resolve()),
    onBackup: () => attempt(() => runBackup()),
    onSaveSettings: (input: BackupSettingsForm) => attempt(() => saveSettings({ variables: { input } }), t('tech.postgres.scheduleSaved')),
    onClone: async (name: string, backup: string | null) => {
      if (await attempt(() => clone({ variables: { input: { name, backup } } }))) setCloneOf(null);
    },
    onDownload,
    onDeleteBackup,
    onDeleteCopy,
    backups: { fetchRows: useApolloTableFetch<PostgresBackup>(client, POSTGRES_BACKUPS, 'postgresBackups'), refetchRef: backupsRef },
    copies: { fetchRows: useApolloTableFetch<PostgresCopy>(client, POSTGRES_COPIES, 'postgresCopies'), refetchRef: copiesRef },
    sizes: { fetchRows: useApolloTableFetch<PostgresTableSize>(client, POSTGRES_TABLE_SIZES, 'postgresTableSizes'), refetchRef: sizesRef },
  };
}

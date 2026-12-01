import { useState } from 'react';
import { fireAndForget, logs } from '@duncit/logs';

import { ActionSheet, type SheetAction } from '@/components/ActionSheet';
import { useJobsStore } from '@/features/background-jobs/jobsStore';
import { useTranslation } from '@/hooks/useTranslation';
import { BulkDeleteDialog } from './BulkDeleteDialog';
import { ChangeLogSheet } from './ChangeLogSheet';
import { ListNoticeDialog } from './ListNoticeDialog';
import {
  downloadList,
  type DownloadFormat,
  type DownloadScope,
  type ListSource,
} from './listSource';
import { TableApiSheet } from './TableApiSheet';

const SCOPE = 'crm-app/ListTools';

type Panel = 'changes' | 'api' | 'deleteAll' | null;

interface Props<Row> {
  source: ListSource<Row>;
  /** The page's own tools, listed first. */
  actions?: readonly SheetAction[];
  title?: string;
  open: boolean;
  onClose: () => void;
  /** Read the list again (a bulk delete was started). */
  onChanged?: () => void;
  testID: string;
}

/**
 * A list's tools in one sheet, the portal grid's toolbar on a phone: download
 * (the rows read so far or every match, CSV or JSON), the change log, the GET
 * API link and "delete all matching" where the server offers it.
 */
export function ListTools<Row>({
  source,
  actions = [],
  title,
  open,
  onClose,
  onChanged,
  testID,
}: Readonly<Props<Row>>) {
  const { t } = useTranslation();
  const [panel, setPanel] = useState<Panel>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const table = source.table;
  const deletable = useJobsStore((s) => (table ? s.deletable.has(table.name) : false));

  const download = async (scope: DownloadScope, format: DownloadFormat) => {
    try {
      const shared = await downloadList(source, scope, format);
      if (!shared) setNotice(t('crmApp.listTools.cannotShare'));
    } catch (error) {
      logs.crmApp.warn(SCOPE, 'download', { error, id: source.id });
      setNotice(t('shell.table.downloadFailed'));
    }
  };
  const downloadAction = (
    scope: DownloadScope,
    format: DownloadFormat,
    label: string,
  ): SheetAction => ({
    key: `download-${scope}-${format}`,
    label,
    icon: format === 'csv' ? 'file-download' : 'data-object',
    disabled: source.total === 0,
    onPress: () => fireAndForget(download(scope, format), logs.crmApp, SCOPE, 'download'),
  });
  const tableActions: SheetAction[] = table
    ? [
        {
          key: 'changes',
          label: t('shell.table.changeLogs'),
          icon: 'history',
          onPress: () => setPanel('changes'),
        },
        {
          key: 'api',
          label: t('shell.table.getApi'),
          icon: 'api',
          onPress: () => setPanel('api'),
        },
      ]
    : [];
  const deleteActions: SheetAction[] = deletable
    ? [
        {
          key: 'delete-all',
          label: t('shell.table.bulkDeleteAll'),
          icon: 'delete-sweep',
          destructive: true,
          disabled: source.total === 0,
          onPress: () => setPanel('deleteAll'),
        },
      ]
    : [];

  return (
    <>
      <ActionSheet
        open={open}
        title={title ?? source.label}
        actions={[
          ...actions,
          downloadAction('loaded', 'csv', t('crmApp.listTools.loadedCsv')),
          downloadAction('loaded', 'json', t('crmApp.listTools.loadedJson')),
          downloadAction('all', 'csv', t('shell.table.downloadAllCsv')),
          downloadAction('all', 'json', t('shell.table.downloadAllJson')),
          ...tableActions,
          ...deleteActions,
        ]}
        onClose={onClose}
        testID={testID}
      />
      {table && panel === 'changes' ? (
        <ChangeLogSheet label={source.label} table={table} onClose={() => setPanel(null)} />
      ) : null}
      {table && panel === 'api' ? (
        <TableApiSheet table={table} onClose={() => setPanel(null)} />
      ) : null}
      {table ? (
        <BulkDeleteDialog
          open={panel === 'deleteAll'}
          mode="ALL"
          table={table}
          label={source.label}
          count={source.total}
          ids={[]}
          onClose={() => setPanel(null)}
          onStarted={() => {
            setPanel(null);
            onChanged?.();
          }}
        />
      ) : null}
      <ListNoticeDialog
        message={notice}
        onClose={() => setNotice(null)}
        testID={`${testID}-notice`}
      />
    </>
  );
}

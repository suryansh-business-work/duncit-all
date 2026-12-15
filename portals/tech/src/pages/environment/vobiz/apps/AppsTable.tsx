import { useMemo, type ReactNode } from 'react';
import EditIcon from '@mui/icons-material/Edit';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { DuncitTable, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { ActionsMenu, StatusChip, type ActionsMenuItem } from '@duncit/ui';
import { SYNC_COLORS, appKey, syncLabel, type Translate } from '../labels';
import type { AppRow } from '../queries';

/** An application saved in Duncit: only these can be tested or pushed. */
export type SavedApp = AppRow & { id: string };

export interface AppActions {
  onEdit: (app: AppRow) => void;
  onTest: (app: SavedApp) => void;
  onPush: (app: SavedApp) => void;
}

interface Props extends AppActions {
  apps: AppRow[];
  toolbarActions: ReactNode;
}

/** Edit for every row; Test and Push only once the application is saved. */
function rowActions(app: AppRow, t: Translate, actions: AppActions): ActionsMenuItem[] {
  const edit = { key: 'edit', label: t('tech.environment.vobiz.edit'), icon: <EditIcon fontSize="small" />, onClick: () => actions.onEdit(app) };
  if (!app.id) return [edit];
  const saved = { ...app, id: app.id };
  return [
    edit,
    { key: 'test', label: t('tech.environment.vobiz.test'), icon: <FactCheckIcon fontSize="small" />, onClick: () => actions.onTest(saved) },
    { key: 'push', label: t('tech.environment.vobiz.push'), icon: <CloudUploadIcon fontSize="small" />, onClick: () => actions.onPush(saved) },
  ];
}

function columnsFor(t: Translate, formatDateTime: (value: string) => string, actions: AppActions): DuncitColumn<AppRow>[] {
  return [
    { field: 'label', headerName: t('tech.environment.vobiz.col.purpose'), type: 'text', sortable: false, minWidth: 150, valueGetter: (a) => a.label },
    { field: 'name', headerName: t('tech.environment.vobiz.col.name'), type: 'text', sortable: false, flex: 1, minWidth: 200, valueGetter: (a) => a.name },
    { field: 'remote_app_id', headerName: t('tech.environment.vobiz.col.remoteId'), type: 'text', sortable: false, minWidth: 170, valueGetter: (a) => a.remote_app_id ?? t('tech.environment.vobiz.notOnVobiz') },
    {
      field: 'sync_status',
      headerName: t('tech.environment.vobiz.col.sync'),
      type: 'text',
      sortable: false,
      width: 150,
      valueGetter: (a) => syncLabel(a.sync_status, t),
      cellRenderer: (a) => <StatusChip status={a.sync_status} colorMap={SYNC_COLORS} label={syncLabel(a.sync_status, t)} title={a.sync_message || undefined} />,
    },
    { field: 'attached_numbers', headerName: t('tech.environment.vobiz.col.numbers'), type: 'text', sortable: false, minWidth: 170, valueGetter: (a) => a.attached_numbers.join(', ') },
    { field: 'last_synced_at', headerName: t('tech.environment.vobiz.col.lastSynced'), type: 'text', sortable: false, width: 180, valueGetter: (a) => (a.last_synced_at ? formatDateTime(a.last_synced_at) : t('tech.environment.vobiz.never')) },
    {
      field: 'actions',
      headerName: t('tech.environment.vobiz.col.actions'),
      type: 'text',
      sortable: false,
      filterable: false,
      width: 90,
      cellRenderer: (a) => <ActionsMenu buttonLabel={t('tech.environment.vobiz.actionsFor', { vars: { name: a.name } })} actions={rowActions(a, t, actions)} />,
    },
  ];
}

const searchOf = (app: AppRow) => [app.label, app.name, app.remote_app_id ?? '', ...app.attached_numbers].join(' ');

/** Every application of this environment, in purpose order: CRM calls, support line, AI calls, then custom ones. */
export default function AppsTable({ apps, toolbarActions, onEdit, onTest, onPush }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const columns = useMemo(() => columnsFor(t, formatDateTime, { onEdit, onTest, onPush }), [t, formatDateTime, onEdit, onTest, onPush]);
  const fetchRows = useMemo(() => clientTableFetch(apps, searchOf, columns), [apps, columns]);
  return (
    <DuncitTable<AppRow>
      ariaLabel={t('tech.environment.vobiz.appsTitle')}
      tableId="tech-vobiz-apps"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={appKey}
      emptyText={t('tech.environment.vobiz.appsEmpty')}
      toolbarActions={toolbarActions}
    />
  );
}

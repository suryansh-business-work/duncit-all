import { useMemo, type MutableRefObject, type ReactNode } from 'react';
import { Chip, Switch, Typography } from '@mui/material';
import { DuncitTable, actionsColumn, type DuncitColumn, type TableFetch } from '@duncit/table';
import type { FeatureFlagRow } from './queries';
import { useTranslation } from '@duncit/app-settings';

type Translate = ReturnType<typeof useTranslation>['t'];

const getFlagRowId = (f: FeatureFlagRow) => f.id;

const renderKey = (f: FeatureFlagRow) => (
  <Typography variant="body2" sx={{
    fontWeight: 600
  }}>{f.key}</Typography>
);

const renderDescription = (f: FeatureFlagRow) => (
  <Typography variant="body2" sx={{
    color: "text.secondary"
  }}>{f.description || '—'}</Typography>
);

const renderType = (f: FeatureFlagRow, t: Translate) =>
  f.is_system ? <Chip size="small" label={t('shell.nav.system')} color="info" /> : <Chip size="small" label={t('tech.featureFlags.custom')} />;
const typeValue = (f: FeatureFlagRow) => (f.is_system ? 'System' : 'Custom');

const enabledValue = (f: FeatureFlagRow) => (f.enabled ? 'Yes' : 'No');
const groupValue = (f: FeatureFlagRow) => f.parent_key ?? '—';
const effectiveValue = (f: FeatureFlagRow) => (f.effective_enabled ? 'Yes' : 'No');

interface Props {
  fetchRows: TableFetch<FeatureFlagRow>;
  refetchRef: MutableRefObject<(() => void) | null>;
  toolbarActions?: ReactNode;
  onToggle: (f: FeatureFlagRow) => void;
  onEdit: (f: FeatureFlagRow) => void;
  onRemove: (f: FeatureFlagRow) => void;
}

export default function FeatureFlagsTable({
  fetchRows,
  refetchRef,
  toolbarActions,
  onToggle,
  onEdit,
  onRemove,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<FeatureFlagRow>[]>(() => {
    const renderEnabled = (f: FeatureFlagRow) => (
      <Switch
        size="small"
        slotProps={{ input: { 'aria-label': t('shell.a11y.fieldOf', { vars: { field: t('tech.featureFlags.enabled'), name: f.name } }), 'data-testid': 'feature-flags-enabled-toggle' } as Record<string, string> }}
        checked={f.enabled}
        onChange={() => onToggle(f)}
      />
    );
    return [
      {
        field: 'enabled',
        headerName: t('tech.featureFlags.enabled'),
        width: 110,
        // The switch edits a stored flag, so the column still sorts and filters on it.
        type: 'boolean',
        cellRenderer: renderEnabled,
        valueGetter: enabledValue,
      },
      {
        // On right now (own switch AND group): computed by the server per row,
        // so it is shown but not sorted or filtered on.
        field: 'effective_enabled',
        headerName: t('tech.featureFlags.onNow'),
        width: 100,
        type: 'text',
        sortable: false,
        filterable: false,
        valueGetter: effectiveValue,
      },
      { field: 'key', headerName: t('tech.featureFlags.key'), flex: 1, minWidth: 160, type: 'text', cellRenderer: renderKey },
      { field: 'parent_key', headerName: t('tech.featureFlags.group'), width: 150, type: 'text', valueGetter: groupValue },
      { field: 'name', headerName: t('shell.common.name'), flex: 1, minWidth: 160, type: 'text' },
      {
        field: 'description',
        headerName: t('shell.common.description'),
        flex: 1.4,
        minWidth: 200,
        type: 'text',
        cellRenderer: renderDescription,
      },
      {
        field: 'is_system',
        headerName: t('shell.common.type'),
        width: 110,
        type: 'boolean',
        cellRenderer: (f: FeatureFlagRow) => renderType(f, t),
        valueGetter: typeValue,
      },
      actionsColumn<FeatureFlagRow>({
        width: 120,
        onEdit,
        onDelete: onRemove,
        delete: { color: 'default', disabled: (f) => f.is_system, disabledTitle: 'System (locked)' },
      }),
    ];
  }, [onEdit, onRemove, onToggle]);

  return (
    <DuncitTable<FeatureFlagRow>
      ariaLabel={t('shell.nav.featureFlags')}
      tableId="tech-feature-flags"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getFlagRowId}
      toolbarActions={toolbarActions}
      emptyText='No feature flags yet. Click "New Flag" to create the first one.'
      defaultSort={{ field: 'key', dir: 'asc' }}
      searchPlaceholder="Search key, name or description"
      refetchRef={refetchRef}
    />
  );
}

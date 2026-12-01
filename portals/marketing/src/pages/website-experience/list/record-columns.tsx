import { Link as RouterLink } from 'react-router';
import { Chip, Link, Stack } from '@mui/material';
import { EM_DASH, dateColumn, rowMenuColumn, type DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import type { Translate } from '@duncit/shell';
import { COMPONENT_LABEL } from '../copy/component-copy';
import { optionsOf, siteNames, SITE_LABEL, STATUS_COLORS, STATUS_LABEL, wordOf } from '../copy/words';
import { ACTION_ICON, ACTION_LABEL, isDestructive } from '../lifecycle/action-copy';
import type { Action } from '../lifecycle/actions';
import { recordPath } from '../paths';
import type { ExperienceRecord } from '../system';
import { SITES, STATUSES, type ComponentType } from '../types';

/** What a list reads of a record beside what every record has. */
export interface ListRow extends ExperienceRecord {
  priority: number;
  components: readonly { type: string; enabled: boolean }[];
  updated_at: string;
}

export interface ColumnContext {
  t: Translate;
  formatDateTime: (date: Date | string) => string;
  path: string;
}

interface MenuContext {
  t: Translate;
  offered: (row: ExperienceRecord) => Action[];
  run: (action: Action, row: ExperienceRecord) => void;
}

/** The name, and that it has changes visitors do not see yet. */
function NameCell<R extends ListRow>({ row, t, path }: Readonly<{ row: R } & Pick<ColumnContext, 't' | 'path'>>) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', height: '100%' }}>
      <Link component={RouterLink} to={recordPath(path, row.id)}>
        {row.name}
      </Link>
      {row.has_unpublished_changes && row.live_version && <Chip size="small" variant="outlined" label={t('marketing.websiteExperience.unpublished')} />}
    </Stack>
  );
}

export function nameAndStatus<R extends ListRow>({ t, path }: ColumnContext): DuncitColumn<R>[] {
  return [
    { field: 'name', headerName: t('shell.common.name'), type: 'text', flex: 1, minWidth: 220, filterable: false, valueGetter: (row) => row.name, cellRenderer: (row) => <NameCell row={row} t={t} path={path} /> },
    {
      field: 'status',
      headerName: t('shell.common.status'),
      type: 'enum',
      options: optionsOf(STATUSES, STATUS_LABEL, t),
      width: 130,
      sortable: false,
      valueGetter: (row) => t(STATUS_LABEL[row.status]),
      cellRenderer: (row) => <StatusChip status={row.status} colorMap={STATUS_COLORS} label={t(STATUS_LABEL[row.status])} />,
    },
  ];
}

export function sitesColumn<R extends ListRow>({ t }: Pick<ColumnContext, 't'>): DuncitColumn<R> {
  return { field: 'sites', headerName: t('marketing.websiteExperience.websites'), type: 'enum', options: optionsOf(SITES, SITE_LABEL, t), width: 240, sortable: false, valueGetter: (row) => siteNames(t, row.sites) };
}

/** What a record shows, found by the type of its components. */
export function componentsColumn<R extends ListRow>(t: Translate, types: readonly ComponentType[]): DuncitColumn<R> {
  return {
    field: 'component_type',
    headerName: t('marketing.websiteExperience.components'),
    type: 'enum',
    options: optionsOf(types, COMPONENT_LABEL, t),
    width: 240,
    sortable: false,
    valueGetter: (row) => componentWords(t, row.components) || EM_DASH,
  };
}

/** What is on in it, each type once. */
export const componentWords = (t: Translate, components: readonly { type: string; enabled: boolean }[]): string =>
  [...new Set(components.filter(({ enabled }) => enabled).map(({ type }) => wordOf(t, COMPONENT_LABEL, type)))].join(', ');

export function priorityAndUpdated<R extends ListRow>({ t, formatDateTime }: ColumnContext): DuncitColumn<R>[] {
  return [
    { field: 'priority', headerName: t('marketing.websiteExperience.priority'), type: 'number', width: 110, filterable: false, hide: true, valueGetter: (row) => row.priority },
    dateColumn<R>({ field: 'updated_at', headerName: t('marketing.websiteExperience.updated'), hide: false, width: 190, formatDate: formatDateTime }),
  ];
}

/** What can be done with a row. */
export function menuColumn<R extends ListRow>({ t, offered, run }: MenuContext): DuncitColumn<R> {
  return rowMenuColumn<R>({
    ariaLabel: (row) => t('marketing.websiteExperience.optionsFor', { vars: { name: row.name } }),
    items: (row) => offered(row).map((action) => ({ key: action, label: t(ACTION_LABEL[action]), icon: ACTION_ICON[action], destructive: isDestructive(action), onClick: () => run(action, row) })),
  });
}

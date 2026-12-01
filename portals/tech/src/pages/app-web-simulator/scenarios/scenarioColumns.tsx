import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import EditIcon from '@mui/icons-material/Edit';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import UnarchiveOutlinedIcon from '@mui/icons-material/UnarchiveOutlined';
import { EM_DASH, rowMenuColumn, type DuncitColumn, type Translate } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { formatDateTime } from '@duncit/app-settings';
import EnvironmentChip from '../shared/EnvironmentChip';
import { ENVIRONMENT_KEY, labelOf, optionsOf } from '../shared/labels';
import { RUN_STATUS_COLOR, RUN_STATUS_KEY, SCENARIO_STATUS_COLOR, SCENARIO_STATUS_KEY } from './labels';
import type { ScenarioRow } from './queries';

export interface ScenarioActions {
  onOpen: (row: ScenarioRow) => void;
  onRun: (row: ScenarioRow) => void;
  onDuplicate: (row: ScenarioRow) => void;
  onArchive: (row: ScenarioRow, archived: boolean) => void;
}

const renderEnvironment = (row: ScenarioRow) => <EnvironmentChip environment={row.environment} />;

function menuItems(t: Translate, actions: ScenarioActions, row: ScenarioRow) {
  const archived = row.status === 'ARCHIVED';
  return [
    { key: 'open', label: t('simulatorStudio.scenarios.open'), icon: <EditIcon fontSize="small" />, onClick: () => actions.onOpen(row) },
    {
      key: 'run',
      label: t('simulatorStudio.scenarios.run'),
      icon: <PlayArrowIcon fontSize="small" />,
      disabled: archived,
      onClick: () => actions.onRun(row),
    },
    {
      key: 'duplicate',
      label: t('simulatorStudio.scenarios.duplicate'),
      icon: <ContentCopyIcon fontSize="small" />,
      onClick: () => actions.onDuplicate(row),
    },
    {
      key: 'archive',
      label: archived ? t('simulatorStudio.scenarios.unarchive') : t('simulatorStudio.scenarios.archive'),
      icon: archived ? <UnarchiveOutlinedIcon fontSize="small" /> : <ArchiveOutlinedIcon fontSize="small" />,
      onClick: () => actions.onArchive(row, !archived),
    },
  ];
}

/** Only what the server can sort and filter on is offered to sort and filter. The menu is for whoever may run automation. */
export function buildScenarioColumns(t: Translate, actions: ScenarioActions, canAutomate: boolean): DuncitColumn<ScenarioRow>[] {
  return [
    { field: 'name', headerName: t('shell.common.name'), flex: 1, minWidth: 200, type: 'text' },
    { field: 'application_key', headerName: t('simulatorStudio.scenarios.application'), width: 150, type: 'text' },
    {
      field: 'environment',
      headerName: t('simulatorStudio.scenarios.environment'),
      width: 140,
      type: 'enum',
      options: optionsOf(ENVIRONMENT_KEY, t),
      cellRenderer: renderEnvironment,
    },
    {
      field: 'status',
      headerName: t('shell.common.status'),
      width: 120,
      type: 'enum',
      options: optionsOf(SCENARIO_STATUS_KEY, t),
      cellRenderer: (row) => (
        <StatusChip status={row.status} colorMap={SCENARIO_STATUS_COLOR} label={labelOf(SCENARIO_STATUS_KEY, row.status, t)} />
      ),
    },
    {
      field: 'role_label',
      headerName: t('simulatorStudio.scenarios.role'),
      width: 140,
      type: 'text',
      sortable: false,
      filterable: false,
      valueGetter: (row) => row.role_label || EM_DASH,
    },
    {
      field: 'record',
      headerName: t('simulatorStudio.scenarios.records'),
      width: 110,
      type: 'boolean',
      sortable: false,
      valueGetter: (row) => (row.record ? t('shell.common.yes') : t('shell.common.no')),
    },
    {
      field: 'runs',
      headerName: t('simulatorStudio.scenarios.passed'),
      width: 120,
      type: 'number',
      filterable: false,
      valueGetter: (row) => t('simulatorStudio.scenarios.passedOf', { vars: { passes: row.passes, runs: row.runs } }),
    },
    {
      field: 'last_run_status',
      headerName: t('simulatorStudio.scenarios.lastRun'),
      width: 130,
      type: 'enum',
      options: optionsOf(RUN_STATUS_KEY, t),
      sortable: false,
      cellRenderer: (row) =>
        row.last_run_status ? (
          <StatusChip status={row.last_run_status} colorMap={RUN_STATUS_COLOR} label={labelOf(RUN_STATUS_KEY, row.last_run_status, t)} />
        ) : (
          EM_DASH
        ),
    },
    {
      field: 'last_run_at',
      headerName: t('simulatorStudio.scenarios.lastRunAt'),
      width: 180,
      type: 'date',
      filterable: false,
      hide: true,
      valueGetter: (row) => (row.last_run_at ? formatDateTime(row.last_run_at) : EM_DASH),
    },
    { field: 'version', headerName: t('simulatorStudio.scenarios.version'), width: 100, type: 'number', filterable: false },
    {
      field: 'owner_name',
      headerName: t('simulatorStudio.scenarios.owner'),
      width: 150,
      type: 'text',
      sortable: false,
      filterable: false,
    },
    {
      field: 'updated_at',
      headerName: t('shell.common.updated'),
      width: 180,
      type: 'date',
      valueGetter: (row) => formatDateTime(row.updated_at),
    },
    ...(canAutomate
      ? [
          rowMenuColumn<ScenarioRow>({
            ariaLabel: (row) => t('simulatorStudio.scenarios.rowMenu', { vars: { name: row.name } }),
            items: (row) => menuItems(t, actions, row),
          }),
        ]
      : []),
  ];
}

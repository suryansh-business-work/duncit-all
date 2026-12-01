import type { DuncitColumn, Translate } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { joinParts, orDash, timeOf } from '../../security/labels';
import EnvironmentChip from '../shared/EnvironmentChip';
import { ACTOR_KEY, ENVIRONMENT_KEY, RESULT_COLOR, RESULT_KEY, labelOf, optionsOf } from '../shared/labels';
import type { LogEvent } from './queries';

// A line about no environment has no chip, rather than one that says nothing.
const renderEnvironment = (row: LogEvent) => (row.environment ? <EnvironmentChip environment={row.environment} /> : null);

/** One log's columns. Only what the server can answer is offered to sort or filter on. */
export function buildLogColumns(t: Translate): DuncitColumn<LogEvent>[] {
  return [
    { field: 'at', headerName: t('simulatorAdmin.logs.at'), width: 190, type: 'date', valueGetter: (row) => timeOf(row.at) },
    { field: 'type', headerName: t('simulatorAdmin.logs.type'), width: 190, type: 'text' },
    {
      field: 'result',
      headerName: t('simulatorAdmin.logs.result'),
      width: 120,
      type: 'enum',
      options: optionsOf(RESULT_KEY, t),
      cellRenderer: (row) => <StatusChip status={row.result} colorMap={RESULT_COLOR} label={labelOf(RESULT_KEY, row.result, t)} />,
      valueGetter: (row) => labelOf(RESULT_KEY, row.result, t),
    },
    {
      field: 'actor_kind',
      headerName: t('simulatorAdmin.logs.actor'),
      width: 190,
      type: 'enum',
      options: optionsOf(ACTOR_KEY, t),
      sortable: false,
      valueGetter: (row) => joinParts([row.actor_name, labelOf(ACTOR_KEY, row.actor_kind, t)], ' · '),
    },
    { field: 'application_key', headerName: t('simulatorAdmin.common.application'), width: 150, type: 'text', valueGetter: (row) => orDash(row.application_key) },
    { field: 'environment', headerName: t('simulatorAdmin.common.environment'), width: 140, type: 'enum', options: optionsOf(ENVIRONMENT_KEY, t), cellRenderer: renderEnvironment },
    { field: 'device_name', headerName: t('simulatorAdmin.logs.device'), width: 160, type: 'text', sortable: false, filterable: false, valueGetter: (row) => orDash(row.device_name) },
    { field: 'operation', headerName: t('simulatorAdmin.logs.operation'), width: 190, type: 'text', sortable: false, filterable: false, valueGetter: (row) => orDash(row.operation) },
    { field: 'duration_ms', headerName: t('simulatorAdmin.logs.duration'), width: 130, type: 'number' },
    { field: 'error_code', headerName: t('simulatorAdmin.logs.errorCode'), width: 170, type: 'text', sortable: false, filterable: false, valueGetter: (row) => orDash(row.error_code) },
    { field: 'message', headerName: t('simulatorAdmin.logs.message'), flex: 1, minWidth: 240, type: 'text', sortable: false, filterable: false, valueGetter: (row) => orDash(row.message) },
  ];
}

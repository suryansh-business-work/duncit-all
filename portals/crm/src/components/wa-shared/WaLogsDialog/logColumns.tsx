import { dateColumn, type DuncitColumn } from '@duncit/table';
import type { Translate } from '@duncit/shell';
import { WA_LOG_SOURCES, waLogLevelView, waLogSourceKey } from '@duncit/utils';
import CodeChip from '../CodeChip';
import type { WaGatewayLogRow } from '../waOps.gql';

const LEVELS = ['ERROR', 'WARNING', 'INFO'] as const;

/** The gateway log's columns; the field names are the server's own sort and filter keys. */
export function buildLogColumns(t: Translate): DuncitColumn<WaGatewayLogRow>[] {
  return [
    {
      field: 'level',
      headerName: t('crmWaGen.logs.colLevel'),
      type: 'enum',
      width: 120,
      options: LEVELS.map((value) => ({ value, label: t(waLogLevelView(value).labelKey) })),
      cellRenderer: (log) => <CodeChip view={waLogLevelView(log.level)} />,
    },
    {
      field: 'source',
      headerName: t('crmWaGen.logs.colSource'),
      type: 'enum',
      width: 150,
      options: WA_LOG_SOURCES.map((value) => ({ value, label: t(waLogSourceKey(value)) })),
      valueGetter: (log) => t(waLogSourceKey(log.source)),
    },
    { field: 'message', headerName: t('crmWaGen.logs.colMessage'), type: 'text', sortable: false, flex: 1, minWidth: 240 },
    { field: 'code', headerName: t('crmWaGen.logs.colCode'), type: 'text', width: 190 },
    { field: 'count', headerName: t('crmWaGen.logs.colCount'), type: 'number', width: 100 },
    dateColumn<WaGatewayLogRow>({ field: 'first_at', headerName: t('crmWaGen.logs.colFirst'), width: 150 }),
    dateColumn<WaGatewayLogRow>({ field: 'last_at', headerName: t('crmWaGen.logs.colLast'), hide: false, width: 150 }),
    {
      // The Open / Handled / All switch above the table is this column's filter.
      field: 'is_open',
      headerName: t('crmWaGen.logs.colStatus'),
      type: 'boolean',
      sortable: false,
      filterable: false,
      width: 120,
      valueGetter: (log) => (log.resolved_at ? t('crmWaGen.logs.handled') : t('crmWaGen.logs.open')),
    },
  ];
}

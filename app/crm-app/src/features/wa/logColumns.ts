import { WA_LOG_SOURCES, waLogLevelView, waLogSourceKey } from '@duncit/utils';

import type { Translate } from '@/i18n/fallback';
import type { WaLog } from './types';
import type { WaColumn } from './useWaTable';
import { waDay } from './when';

const LEVELS = ['ERROR', 'WARNING', 'INFO'] as const;

/** The gateway log's columns, as the portal's: sort and filter keys of the server, and what a download holds. */
export const logColumns = (t: Translate): WaColumn<WaLog>[] => [
  {
    field: 'level',
    label: t('crmWaGen.logs.colLevel'),
    type: 'enum',
    options: LEVELS.map((value) => ({ value, label: t(waLogLevelView(value).labelKey) })),
    value: (log) => log.level,
  },
  {
    field: 'source',
    label: t('crmWaGen.logs.colSource'),
    type: 'enum',
    options: WA_LOG_SOURCES.map((value) => ({ value, label: t(waLogSourceKey(value)) })),
    value: (log) => t(waLogSourceKey(log.source)),
  },
  {
    field: 'message',
    label: t('crmWaGen.logs.colMessage'),
    type: 'text',
    sortable: false,
    value: (log) => log.message,
  },
  { field: 'code', label: t('crmWaGen.logs.colCode'), type: 'text', value: (log) => log.code },
  { field: 'count', label: t('crmWaGen.logs.colCount'), type: 'number', value: (log) => log.count },
  {
    field: 'first_at',
    label: t('crmWaGen.logs.colFirst'),
    type: 'date',
    value: (log) => waDay(t, log.first_at),
  },
  {
    field: 'last_at',
    label: t('crmWaGen.logs.colLast'),
    type: 'date',
    value: (log) => waDay(t, log.last_at),
  },
  {
    // The Open / Handled / All chips are this column's filter.
    field: 'is_open',
    label: t('crmWaGen.logs.colStatus'),
    type: 'boolean',
    sortable: false,
    filterable: false,
    value: (log) => (log.resolved_at ? t('crmWaGen.logs.handled') : t('crmWaGen.logs.open')),
  },
];

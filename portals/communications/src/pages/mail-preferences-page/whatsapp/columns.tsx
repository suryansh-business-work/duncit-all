import type { DuncitColumn } from '@duncit/table';
import { whatsappCategoryCopy, type Translator } from '@duncit/app-settings';
import { changeColumns, renderPerson } from '../change-columns';
import { WA_TRIGGERS } from '../labels';
import type { WaPreferenceLogRow } from '../queries';

/** The WhatsApp change log's columns: the number, then what every preference change carries. */
export function getWaPreferenceLogColumns(t: Translator['t']): DuncitColumn<WaPreferenceLogRow>[] {
  return [
    {
      field: 'destination',
      headerName: t('mailPreference.analytics.columnNumber'),
      type: 'text',
      flex: 1,
      minWidth: 200,
      cellRenderer: (row) => renderPerson(row.user_name, row.destination),
      valueGetter: (row) => row.user_name || row.destination,
    },
    {
      field: 'category',
      headerName: t('mailPreference.analytics.columnCategory'),
      minWidth: 160,
      type: 'text',
      valueGetter: (row) => whatsappCategoryCopy(t, row.category).label,
    },
    ...changeColumns<WaPreferenceLogRow>(t, WA_TRIGGERS),
  ];
}

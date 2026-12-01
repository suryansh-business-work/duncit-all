import type { DuncitColumn } from '@duncit/table';
import { loginDeviceLabel, loginMethodLabel, loginMethodOptions, loginPlaceLabel, loginSurfaceLabel } from '@duncit/utils';
import type { Translate } from '../../../i18n/fallback';
import type { LoginActivityEntry } from '../queries';

/** A cell's words, shared with the Duncit CRM app's Login activity list. */
export {
  loginDeviceLabel as deviceValue,
  loginPlaceLabel as locationValue,
  loginSurfaceLabel as signedInOnValue,
} from '@duncit/utils';

export const loginActivityColumns = (
  t: Translate,
  formatDateTime: (value: string) => string,
): DuncitColumn<LoginActivityEntry>[] => [
  {
    field: 'signed_in_at',
    headerName: t('shell.profile.activity.colWhen'),
    type: 'date',
    minWidth: 190,
    valueGetter: (row) => formatDateTime(row.signed_in_at),
  },
  {
    field: 'provider',
    headerName: t('shell.profile.activity.colMethod'),
    type: 'enum',
    options: loginMethodOptions(t),
    width: 150,
    valueGetter: (row) => loginMethodLabel(t, row.provider),
  },
  {
    field: 'city',
    headerName: t('shell.profile.activity.colLocation'),
    type: 'text',
    flex: 1,
    minWidth: 180,
    valueGetter: (row) => loginPlaceLabel(t, row),
  },
  {
    field: 'browser',
    headerName: t('shell.profile.activity.colDevice'),
    type: 'text',
    flex: 1,
    minWidth: 200,
    valueGetter: (row) => loginDeviceLabel(t, row),
  },
  {
    field: 'origin_host',
    headerName: t('shell.profile.activity.colSignedInOn'),
    type: 'text',
    minWidth: 180,
    valueGetter: (row) => loginSurfaceLabel(t, row),
  },
  {
    field: 'ip',
    headerName: t('shell.profile.activity.colIp'),
    type: 'text',
    minWidth: 150,
    valueGetter: (row) => row.ip ?? t('shell.profile.activity.unknown'),
  },
];

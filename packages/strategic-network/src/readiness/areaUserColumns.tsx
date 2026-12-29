import { Chip, Stack } from '@mui/material';
import { dateColumn, type DuncitColumn } from '@duncit/table';
import type { Translate } from '../i18n';
import type { NearbyAreaUser } from '../types';

/** Why somebody is counted: booked here, picked this area, or both. */
const why = (t: Translate, row: NearbyAreaUser) =>
  [row.booked ? t('strategic.nearby.areaUsers.booked') : '', row.selected ? t('strategic.nearby.areaUsers.selected') : ''].filter(Boolean);

/** Who is in the zone. Every sort and filter is one strategicNearbyAreaUsersTable allows. */
export function areaUserColumns(t: Translate): DuncitColumn<NearbyAreaUser>[] {
  return [
    { field: 'name', headerName: t('strategic.nearby.areaUsers.name'), type: 'text', filterable: false, flex: 1, minWidth: 160 },
    { field: 'username', headerName: t('strategic.nearby.areaUsers.username'), type: 'text', sortable: false, filterable: false, width: 140 },
    { field: 'city', headerName: t('strategic.nearby.areaUsers.city'), type: 'text', width: 120 },
    { field: 'area', headerName: t('strategic.nearby.areaUsers.area'), type: 'text', width: 140 },
    {
      field: 'booked',
      headerName: t('strategic.nearby.areaUsers.booked'),
      type: 'boolean',
      sortable: false,
      minWidth: 220,
      valueGetter: (row) => why(t, row).join(', '),
      cellRenderer: (row) => (
        <Stack direction="row" spacing={0.5}>
          {why(t, row).map((label) => (
            <Chip key={label} size="small" label={label} />
          ))}
        </Stack>
      ),
    },
    { field: 'selected', headerName: t('strategic.nearby.areaUsers.selected'), type: 'boolean', sortable: false, hide: true, width: 160 },
    { field: 'bookings', headerName: t('strategic.nearby.areaUsers.bookings'), type: 'number', width: 130 },
    dateColumn<NearbyAreaUser>({ field: 'last_booked_at', headerName: t('strategic.nearby.areaUsers.lastBooked'), hide: false, width: 150 }),
  ];
}

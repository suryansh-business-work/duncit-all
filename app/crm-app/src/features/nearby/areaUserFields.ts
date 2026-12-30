import { formatDateTime } from '@duncit/datetime';
import type { StrategicTranslate } from '@duncit/utils';

import { toListColumns, type ListField } from '@/components/list-controls';
import type { ListColumn } from '@/features/list-tools';
import type { NearbyAreaUser } from './nearbyTypes';

/** Why somebody is counted: booked here, picked this area, or both. */
export const areaUserWhy = (t: StrategicTranslate, row: NearbyAreaUser): string =>
  [
    row.booked ? t('strategic.nearby.areaUsers.booked') : '',
    row.selected ? t('strategic.nearby.areaUsers.selected') : '',
  ]
    .filter(Boolean)
    .join(', ');

/** The portal table's columns: every sort and filter here is one strategicNearbyAreaUsersTable allows. */
export const areaUserFields = (t: StrategicTranslate): ListField[] => [
  { field: 'name', label: t('strategic.nearby.areaUsers.name'), type: 'text', filterable: false },
  { field: 'city', label: t('strategic.nearby.areaUsers.city'), type: 'text' },
  { field: 'area', label: t('strategic.nearby.areaUsers.area'), type: 'text' },
  {
    field: 'booked',
    label: t('strategic.nearby.areaUsers.booked'),
    type: 'boolean',
    sortable: false,
  },
  {
    field: 'selected',
    label: t('strategic.nearby.areaUsers.selected'),
    type: 'boolean',
    sortable: false,
  },
  { field: 'bookings', label: t('strategic.nearby.areaUsers.bookings'), type: 'number' },
  { field: 'last_booked_at', label: t('strategic.nearby.areaUsers.lastBooked'), type: 'date' },
];

export const areaUserColumns = (
  t: StrategicTranslate,
  fields: readonly ListField[],
): ListColumn<NearbyAreaUser>[] =>
  toListColumns<NearbyAreaUser>(fields, {
    name: (row) => row.name,
    city: (row) => row.city,
    area: (row) => row.area,
    booked: (row) => areaUserWhy(t, row),
    selected: (row) => areaUserWhy(t, row),
    bookings: (row) => row.bookings,
    last_booked_at: (row) => (row.last_booked_at ? formatDateTime(row.last_booked_at) : ''),
  });

import { formatDateTime } from '@duncit/datetime';
import {
  NEARBY_TYPE_KEY,
  NEARBY_TYPES,
  nearbyAddressText,
  nearbyCrmStatus,
  STRATEGIC_ONBOARDING_STATUS_KEY,
  strategicDistanceText,
  strategicRouteText,
  type StrategicTranslate,
} from '@duncit/utils';

import { toListColumns, type ListField } from '@/components/list-controls';
import type { ListColumn } from '@/features/list-tools';
import type { NearbyMap, NearbyMatch } from './nearbyTypes';

const ONBOARDING_STATUSES = ['ONBOARDED', 'IN_PROGRESS', 'NOT_ONBOARDED'] as const;

const asOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }));

/** The portal table's columns: every sort and filter here is one strategicNearbyMatchesTable allows. */
export const nearbyFields = (
  t: StrategicTranslate,
  { crm_statuses, categories }: Pick<NearbyMap, 'crm_statuses' | 'categories'>,
): ListField[] => [
  { field: 'name', label: t('strategic.results.name'), type: 'text', filterable: false },
  {
    field: 'entity_type',
    label: t('strategic.results.type'),
    type: 'enum',
    options: NEARBY_TYPES.map((value) => ({ value, label: t(NEARBY_TYPE_KEY[value]) })),
  },
  { field: 'distance_km', label: t('strategic.nearby.columns.distance'), type: 'number' },
  {
    field: 'crm_status',
    label: t('strategic.nearby.columns.crmStatus'),
    type: 'enum',
    options: asOptions(crm_statuses),
  },
  {
    field: 'in_progress',
    label: t('strategic.nearby.columns.inProgress'),
    type: 'boolean',
    sortable: false,
  },
  {
    field: 'has_contact',
    label: t('strategic.results.contact'),
    type: 'boolean',
    sortable: false,
  },
  {
    field: 'category',
    label: t('strategic.results.category'),
    type: 'enum',
    options: asOptions(categories),
  },
  { field: 'quality_score', label: t('strategic.nearby.columns.quality'), type: 'number' },
  {
    field: 'compatibility_score',
    label: t('strategic.nearby.columns.compatibility'),
    type: 'number',
  },
  {
    field: 'onboarding_status',
    label: t('strategic.anchors.onboarding'),
    type: 'enum',
    options: ONBOARDING_STATUSES.map((value) => ({
      value,
      label: t(STRATEGIC_ONBOARDING_STATUS_KEY[value]),
    })),
  },
  { field: 'city', label: t('strategic.nearby.columns.address'), type: 'text' },
  {
    field: 'driving_minutes',
    label: t('strategic.nearby.columns.driving'),
    type: 'number',
    filterable: false,
  },
  {
    field: 'assigned_to',
    label: t('strategic.nearby.columns.owner'),
    type: 'text',
    sortable: false,
  },
  {
    field: 'last_activity_at',
    label: t('strategic.nearby.columns.lastActivity'),
    type: 'date',
    filterable: false,
  },
];

const yesNo = (t: StrategicTranslate, value: boolean) =>
  value ? t('strategic.nearby.yes') : t('strategic.nearby.no');

/** The same table as a downloaded file has it. */
export const nearbyColumns = (
  t: StrategicTranslate,
  fields: readonly ListField[],
): ListColumn<NearbyMatch>[] =>
  toListColumns<NearbyMatch>(fields, {
    entity_type: (row) => t(NEARBY_TYPE_KEY[row.entity_type]),
    distance_km: (row) => strategicDistanceText(t, row.distance_km, row.distance_approximate),
    crm_status: (row) => nearbyCrmStatus(t, row).label,
    in_progress: (row) => yesNo(t, row.in_progress),
    has_contact: (row) => yesNo(t, row.has_contact),
    onboarding_status: (row) => t(STRATEGIC_ONBOARDING_STATUS_KEY[row.onboarding_status]),
    city: (row) => nearbyAddressText(t, row),
    driving_minutes: (row) => strategicRouteText(t, row.driving),
    last_activity_at: (row) => (row.last_activity_at ? formatDateTime(row.last_activity_at) : ''),
  });

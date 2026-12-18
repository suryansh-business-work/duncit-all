import {
  STRATEGIC_CRM_STATUS_KEY,
  STRATEGIC_ONBOARDING_STATUS_KEY,
  STRATEGIC_TYPE_KEY,
  STRATEGIC_TYPES,
  strategicCapacityText,
  strategicDistanceText,
  strategicPlaceText,
  strategicPriceLines,
  strategicRouteText,
  type StrategicTranslate,
} from '@duncit/utils';

import { toListColumns, type ListField } from '@/components/list-controls';
import type { ListColumn } from '@/features/list-tools';
import type { StrategicResult } from './strategicTypes';

const CRM_STATUSES = ['NEW', 'EXISTING', 'ONBOARDED', 'PENDING'] as const;
const ONBOARDING_STATUSES = ['ONBOARDED', 'IN_PROGRESS', 'NOT_ONBOARDED'] as const;

const optionsOf = <T extends string>(
  t: StrategicTranslate,
  keys: Readonly<Record<T, string>>,
  values: readonly T[],
) => values.map((value) => ({ value, label: t(keys[value]) }));

/** Members for a community, seats or audience for a host or a venue. */
export const strategicSizeText = (t: StrategicTranslate, row: StrategicResult): string =>
  typeof row.member_count === 'number'
    ? t('strategic.results.members', { vars: { count: row.member_count } })
    : strategicCapacityText(t, row.capacity);

export const strategicPriceText = (t: StrategicTranslate, row: StrategicResult): string =>
  strategicPriceLines(t, row.pricing).join(', ') || t('strategic.notKnown');

/** The portal table's columns: every sort and filter here is one strategicResultsTable allows. */
export const strategicResultFields = (t: StrategicTranslate): ListField[] => [
  { field: 'name', label: t('strategic.results.name'), type: 'text', filterable: false },
  {
    field: 'entity_type',
    label: t('strategic.results.type'),
    type: 'enum',
    options: optionsOf(t, STRATEGIC_TYPE_KEY, STRATEGIC_TYPES),
  },
  { field: 'category', label: t('strategic.results.category'), type: 'text' },
  { field: 'distance_km', label: t('strategic.results.distance'), type: 'number' },
  { field: 'driving_minutes', label: t('strategic.results.travel'), type: 'number' },
  { field: 'city', label: t('strategic.results.location'), type: 'text' },
  { field: 'quality_score', label: t('strategic.results.quality'), type: 'number' },
  { field: 'compatibility_score', label: t('strategic.results.compatibility'), type: 'number' },
  {
    field: 'crm_status',
    label: t('strategic.results.crmStatus'),
    type: 'enum',
    options: optionsOf(t, STRATEGIC_CRM_STATUS_KEY, CRM_STATUSES),
  },
  {
    field: 'onboarding_status',
    label: t('strategic.results.onboarding'),
    type: 'enum',
    options: optionsOf(t, STRATEGIC_ONBOARDING_STATUS_KEY, ONBOARDING_STATUSES),
    sortable: false,
  },
];

/** The same table as a downloaded file has it, with what the server neither sorts nor filters. */
export const strategicResultColumns = (t: StrategicTranslate): ListColumn<StrategicResult>[] => [
  ...toListColumns<StrategicResult>(strategicResultFields(t), {
    name: (row) => row.entity.name,
    entity_type: (row) => t(STRATEGIC_TYPE_KEY[row.entity.entity_type]),
    category: (row) => row.entity.category,
    distance_km: (row) => strategicDistanceText(t, row.distance_km, row.distance_approximate),
    driving_minutes: (row) => strategicRouteText(t, row.driving),
    city: (row) => strategicPlaceText(row.entity),
    quality_score: (row) => row.entity.quality_score,
    compatibility_score: (row) => row.compatibility?.score,
    crm_status: (row) => t(STRATEGIC_CRM_STATUS_KEY[row.entity.crm_status]),
    onboarding_status: (row) => t(STRATEGIC_ONBOARDING_STATUS_KEY[row.entity.onboarding_status]),
  }),
  { header: t('strategic.results.events'), value: (row) => row.past_events },
  { header: t('strategic.results.pricing'), value: (row) => strategicPriceText(t, row) },
  { header: t('strategic.results.capacity'), value: (row) => strategicSizeText(t, row) },
  { header: t('strategic.results.evidence'), value: (row) => row.evidence_count },
];

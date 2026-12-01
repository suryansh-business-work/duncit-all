import { formatDate } from '@duncit/datetime';
import {
  CRM_QUALIFICATION_KEY,
  CRM_VERIFICATION_KEY,
  emptyTableDraft,
  tableDraftToFilter,
  tableFilterLabel,
  type TableColumnType,
  type TableFilterDraft,
  type TableFilterValue,
} from '@duncit/utils';

import type { ChoiceOption } from '@/components/ChoiceField';
import type { Translate } from '@/i18n/fallback';
import type { LeadListKind } from './listKinds';

/** Every column the portal's lead table filters by, named as this list edits them. */
export type LeadFilterKey =
  | 'name'
  | 'distance'
  | 'score'
  | 'qualification'
  | 'verification'
  | 'platforms'
  | 'extra'
  | 'email'
  | 'city'
  | 'status'
  | 'priority'
  | 'superCategory'
  | 'assignee'
  | 'followUp'
  | 'created';

/** What a listing is filtered by: one draft per column, as the portal's column filters hold it. */
export type LeadListFilters = Record<LeadFilterKey, TableFilterDraft>;

export const EMPTY_LEAD_FILTERS: LeadListFilters = {
  name: emptyTableDraft('text'),
  distance: emptyTableDraft('number'),
  score: emptyTableDraft('number'),
  qualification: emptyTableDraft('enum'),
  verification: emptyTableDraft('enum'),
  platforms: emptyTableDraft('enum'),
  extra: emptyTableDraft('text'),
  email: emptyTableDraft('text'),
  city: emptyTableDraft('text'),
  status: emptyTableDraft('enum'),
  priority: emptyTableDraft('enum'),
  superCategory: emptyTableDraft('enum'),
  assignee: emptyTableDraft('enum'),
  followUp: emptyTableDraft('date'),
  created: emptyTableDraft('date'),
};

/** One filterable column of a kind: its server field, its label and how it filters. */
export interface LeadFilterField {
  key: LeadFilterKey;
  field: string;
  labelKey: string;
  type: TableColumnType;
}

/** The columns this kind filters by, in the portal table's order. */
export function leadFilterFields(kind: LeadListKind, nearby: boolean): LeadFilterField[] {
  const distance: LeadFilterField[] = nearby
    ? [{ key: 'distance', field: 'distance_km', labelKey: 'crm.nearby.distance', type: 'number' }]
    : [];
  const devices: LeadFilterField[] = kind.matchedUser
    ? [
        {
          key: 'platforms',
          field: 'duncit_platforms',
          labelKey: 'crm.matchedUser.devices',
          type: 'enum',
        },
      ]
    : [];
  const extra: LeadFilterField[] =
    kind.extraField && kind.copy.extraHeader
      ? [{ key: 'extra', field: kind.extraField, labelKey: kind.copy.extraHeader, type: 'text' }]
      : [];
  return [
    { key: 'name', field: kind.nameField, labelKey: kind.copy.nameHeader, type: 'text' },
    ...distance,
    {
      key: 'score',
      field: 'quality_score',
      labelKey: 'crm.leadQuality.columnHeader',
      type: 'number',
    },
    {
      key: 'qualification',
      field: 'quality_qualification',
      labelKey: 'crm.leadQualityTab.qualificationColumn',
      type: 'enum',
    },
    {
      key: 'verification',
      field: 'quality_verification',
      labelKey: 'crm.leadQualityTab.verificationColumn',
      type: 'enum',
    },
    ...devices,
    ...extra,
    { key: 'email', field: 'email', labelKey: 'shell.common.email', type: 'text' },
    { key: 'city', field: 'city', labelKey: 'crm.common.city', type: 'text' },
    { key: 'status', field: 'lead_status', labelKey: 'shell.common.status', type: 'enum' },
    { key: 'priority', field: 'priority', labelKey: 'crm.common.priority', type: 'enum' },
    {
      key: 'superCategory',
      field: 'super_category_id',
      labelKey: 'crm.common.superCategory',
      type: 'enum',
    },
    { key: 'assignee', field: 'assigned_to', labelKey: 'crm.forms.assignedTo', type: 'enum' },
    {
      key: 'followUp',
      field: 'next_follow_up_date',
      labelKey: 'crm.leadList.followUp',
      type: 'date',
    },
    { key: 'created', field: 'created_at', labelKey: 'shell.common.created', type: 'date' },
  ];
}

/** The `TableQueryInput.filters` a set of listing filters sends (only what is set). */
export function toTableFilters(
  filters: LeadListFilters,
  kind: LeadListKind,
  nearby: boolean,
): TableFilterValue[] {
  return leadFilterFields(kind, nearby)
    .map((column) => tableDraftToFilter(column.field, column.type, filters[column.key]))
    .filter((filter): filter is TableFilterValue => filter !== null);
}

/** The pickable values every kind shares: platforms, qualification and verification. */
export function fixedFilterChoices(t: Translate) {
  const asChoices = (labels: Readonly<Record<string, string>>): ChoiceOption[] =>
    Object.entries(labels).map(([value, key]) => ({ value, label: t(key) }));
  return {
    platforms: [
      { value: 'ANDROID', label: t('ui.platforms.android') },
      { value: 'IOS', label: t('ui.platforms.ios') },
      { value: 'WEB', label: t('ui.platforms.web') },
    ],
    qualification: asChoices(CRM_QUALIFICATION_KEY),
    verification: asChoices(CRM_VERIFICATION_KEY),
  };
}

/** Names of the picked values that are stored as ids: a person, a super category. */
export type LeadFilterLabels = Readonly<Record<string, string>>;

/** One applied filter, in words, for its chip. */
export interface LeadFilterChip {
  key: LeadFilterKey;
  label: string;
}

/** Every applied filter, worded as the portal's active-filter chips word it. */
export function leadFilterChips(
  filters: LeadListFilters,
  view: { kind: LeadListKind; nearby: boolean; labels: LeadFilterLabels },
  t: Translate,
): LeadFilterChip[] {
  const fixed: Partial<Record<LeadFilterKey, readonly ChoiceOption[]>> = fixedFilterChoices(t);
  const display = (column: LeadFilterField, value: string) => {
    if (column.type === 'date') return formatDate(new Date(value));
    if (column.type !== 'enum') return value;
    const choice = fixed[column.key]?.find((option) => option.value === value);
    return choice?.label ?? view.labels[value] ?? value;
  };
  return leadFilterFields(view.kind, view.nearby).flatMap((column) => {
    const filter = tableDraftToFilter(column.field, column.type, filters[column.key]);
    if (!filter) return [];
    const label = tableFilterLabel({
      header: t(column.labelKey),
      filter,
      display: (value) => display(column, value),
      t,
    });
    return [{ key: column.key, label }];
  });
}

/** The same filters without one of them: its chip was removed. */
export const withoutFilter = (filters: LeadListFilters, key: LeadFilterKey): LeadListFilters => ({
  ...filters,
  [key]: EMPTY_LEAD_FILTERS[key],
});

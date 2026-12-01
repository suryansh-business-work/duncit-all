import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { XStack, YStack } from 'tamagui';

import { ChoiceField, type ChoiceOption } from '@/components/ChoiceField';
import { DuncitButton } from '@/components/DuncitButton';
import { fixedFilterChoices } from '@/features/leads-list/filterFields';
import type { LeadListKind } from '@/features/leads-list/listKinds';
import { sortFieldsFor } from '@/features/leads-list/listQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import { LeadListRangeFields } from './LeadListRangeFields';
import { LeadListNumberFilter, LeadListTextFilter } from './LeadListValueFilters';
import { makeLeadListFiltersSchema, type LeadListFilterValues } from './lead-list-filters.types';

/** The pickable values of a listing's enum filters (statuses, priorities, people, super categories). */
export interface LeadListFilterOptions {
  statuses: ChoiceOption[];
  priorities: ChoiceOption[];
  users: ChoiceOption[];
  superCategories: ChoiceOption[];
}

interface Props {
  kind: LeadListKind;
  nearby: boolean;
  options: LeadListFilterOptions;
  values: LeadListFilterValues;
  onApply: (values: LeadListFilterValues) => void;
  onClear: () => void;
}

/** Leads listing › Filters: the order and every filter the portal's lead table offers. */
export function LeadListFiltersForm({
  kind,
  nearby,
  options,
  values,
  onApply,
  onClear,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(
    () => formResolver<LeadListFilterValues>(makeLeadListFiltersSchema(t)),
    [t],
  );
  const { control, handleSubmit } = useForm<LeadListFilterValues>({
    defaultValues: values,
    resolver,
    mode: 'onSubmit',
  });
  const choices = useMemo(
    () => ({
      sort: sortFieldsFor(kind, nearby).map((f) => ({ value: f.field, label: t(f.labelKey) })),
      dir: [
        { value: 'asc', label: t('crmApp.leadList.ascending') },
        { value: 'desc', label: t('crmApp.leadList.descending') },
      ],
      ...fixedFilterChoices(t),
    }),
    [kind, nearby, t],
  );

  return (
    <YStack gap="$3">
      <ChoiceField
        control={control}
        name="sortField"
        label={t('crmApp.leadList.sortBy')}
        options={choices.sort}
        testID="filter-sort"
      />
      <ChoiceField
        control={control}
        name="sortDir"
        label={t('crmApp.leadList.order')}
        options={choices.dir}
        testID="filter-dir"
      />
      <LeadListTextFilter
        control={control}
        name="name"
        label={t(kind.copy.nameHeader)}
        testID="filter-name"
      />
      {nearby ? (
        <LeadListNumberFilter
          control={control}
          name="distance"
          label={t('crm.nearby.distance')}
          testID="filter-distance"
        />
      ) : null}
      <LeadListNumberFilter
        control={control}
        name="score"
        label={t('crm.leadQuality.columnHeader')}
        testID="filter-score"
      />
      <ChoiceField
        control={control}
        name="qualification.selected"
        label={t('crm.leadQualityTab.qualificationColumn')}
        options={choices.qualification}
        multiple
        testID="filter-qualification"
      />
      <ChoiceField
        control={control}
        name="verification.selected"
        label={t('crm.leadQualityTab.verificationColumn')}
        options={choices.verification}
        multiple
        testID="filter-verification"
      />
      {kind.matchedUser ? (
        <ChoiceField
          control={control}
          name="platforms.selected"
          label={t('crm.matchedUser.devices')}
          options={choices.platforms}
          multiple
          testID="filter-platform"
        />
      ) : null}
      {kind.extraField && kind.copy.extraHeader ? (
        <LeadListTextFilter
          control={control}
          name="extra"
          label={t(kind.copy.extraHeader)}
          testID="filter-extra"
        />
      ) : null}
      <LeadListTextFilter
        control={control}
        name="email"
        label={t('shell.common.email')}
        testID="filter-email"
      />
      <LeadListTextFilter
        control={control}
        name="city"
        label={t('crm.common.city')}
        testID="filter-city"
      />
      <ChoiceField
        control={control}
        name="status.selected"
        label={t('shell.common.status')}
        options={options.statuses}
        multiple
        testID="filter-status"
      />
      <ChoiceField
        control={control}
        name="priority.selected"
        label={t('crm.common.priority')}
        options={options.priorities}
        multiple
        testID="filter-priority"
      />
      <ChoiceField
        control={control}
        name="superCategory.selected"
        label={t('crm.common.superCategory')}
        options={options.superCategories}
        multiple
        searchLabel={t('crmApp.leadList.searchCategories')}
        testID="filter-super-category"
      />
      <ChoiceField
        control={control}
        name="assignee.selected"
        label={t('crm.forms.assignedTo')}
        options={options.users}
        multiple
        searchLabel={t('crmApp.leadList.searchPeople')}
        testID="filter-assignee"
      />
      <LeadListRangeFields control={control} />
      <XStack gap="$2" justifyContent="flex-end">
        <DuncitButton
          label={t('shell.table.clearAll')}
          onPress={onClear}
          variant="ghost"
          testID="filter-clear"
        />
        <DuncitButton
          label={t('shell.table.apply')}
          onPress={handleSubmit(onApply)}
          testID="filter-apply"
        />
      </XStack>
    </YStack>
  );
}

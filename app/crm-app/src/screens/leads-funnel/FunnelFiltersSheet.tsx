import { useEffect, useMemo } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { XStack, YStack } from 'tamagui';

import { AssigneePicker } from '@/components/AssigneePicker';
import { DateField } from '@/components/DateField';
import { DuncitButton } from '@/components/DuncitButton';
import { OptionPicker } from '@/components/OptionPicker';
import { TextField } from '@/components/TextField';
import {
  NO_FILTERS,
  makeFunnelFiltersSchema,
  type FunnelFilters,
} from '@/features/leads-funnel/funnelFilters';
import { useTranslation } from '@/hooks/useTranslation';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';
import { formResolver } from '@/utils/form-resolver';

interface Props {
  open: boolean;
  filters: FunnelFilters;
  /** crmLeadConfig.lead_sources. */
  sources: readonly string[];
  /** crmLeadConfig.priorities: given on the Leads Dashboard, which filters by priority too. */
  priorities?: readonly string[];
  onApply: (filters: FunnelFilters) => void;
  onClose: () => void;
}

/**
 * The funnel's filters in a sheet, as the portal's filter bar offers them:
 * created from / to (whole days), lead source, city and who the lead is
 * assigned to (and, on the Leads Dashboard, priority). Nothing changes on
 * screen until Apply.
 */
export function FunnelFiltersSheet({
  open,
  filters,
  sources,
  priorities,
  onApply,
  onClose,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => formResolver<FunnelFilters>(makeFunnelFiltersSchema(t)), [t]);
  const { control, handleSubmit, reset, setValue } = useForm<FunnelFilters>({
    resolver,
    defaultValues: filters,
  });
  // Each opening starts from the filters in use, not from a half-edited earlier try.
  useEffect(() => {
    if (open) reset(filters);
  }, [open, filters, reset]);
  const [from, to, assigneeName] = useWatch({ control, name: ['from', 'to', 'assigneeName'] });
  const sourceOptions = useMemo(
    () => sources.map((source) => ({ value: source, label: source })),
    [sources],
  );
  const priorityOptions = useMemo(
    () => priorities?.map((priority) => ({ value: priority, label: priority })),
    [priorities],
  );
  const pickDate = t('crmApp.dashboard.pickDate');

  return (
    <TabSheet
      open={open}
      title={t('crmFunnel.funnel.filters.title')}
      onClose={onClose}
      testID="funnel-filters-sheet"
    >
      <XStack gap="$3">
        <YStack flex={1}>
          <Controller
            control={control}
            name="from"
            render={({ field }) => (
              <DateField
                label={t('crmFunnel.funnel.filters.from')}
                value={field.value}
                onChange={field.onChange}
                maximumDate={to ?? undefined}
                placeholder={pickDate}
                testID="funnel-filter-from"
              />
            )}
          />
        </YStack>
        <YStack flex={1}>
          <Controller
            control={control}
            name="to"
            render={({ field, fieldState }) => (
              <DateField
                label={t('crmFunnel.funnel.filters.to')}
                value={field.value}
                onChange={field.onChange}
                minimumDate={from ?? undefined}
                placeholder={pickDate}
                error={fieldState.error?.message}
                testID="funnel-filter-to"
              />
            )}
          />
        </YStack>
      </XStack>
      <Controller
        control={control}
        name="source"
        render={({ field }) => (
          <OptionPicker
            label={t('crmFunnel.funnel.filters.source')}
            value={field.value}
            options={sourceOptions}
            onChange={field.onChange}
            placeholder={t('crmFunnel.funnel.filters.anySource')}
            noneLabel={t('crmFunnel.funnel.filters.anySource')}
            testID="funnel-filter-source"
          />
        )}
      />
      <TextField
        control={control}
        name="city"
        label={t('crmFunnel.funnel.filters.city')}
        testID="funnel-filter-city"
      />
      <Controller
        control={control}
        name="assigneeId"
        render={({ field }) => (
          <AssigneePicker
            label={t('crmFunnel.funnel.filters.assignee')}
            userId={field.value}
            name={assigneeName}
            onChange={(user) => {
              field.onChange(user?.id ?? '');
              setValue('assigneeName', user?.name ?? '');
            }}
            testID="funnel-filter-assignee"
          />
        )}
      />
      {priorityOptions ? (
        <Controller
          control={control}
          name="priority"
          render={({ field }) => (
            <OptionPicker
              label={t('crmLeadsDash.filters.priority')}
              value={field.value}
              options={priorityOptions}
              onChange={field.onChange}
              placeholder={t('crmLeadsDash.filters.anyPriority')}
              noneLabel={t('crmLeadsDash.filters.anyPriority')}
              testID="funnel-filter-priority"
            />
          )}
        />
      ) : null}
      <XStack gap="$2" justifyContent="flex-end">
        <DuncitButton
          label={t('crmFunnel.funnel.filters.clear')}
          variant="ghost"
          onPress={() => onApply(NO_FILTERS)}
          testID="funnel-filters-clear"
        />
        <DuncitButton
          label={t('crmFunnel.funnel.filters.apply')}
          onPress={handleSubmit(onApply)}
          testID="funnel-filters-apply"
        />
      </XStack>
    </TabSheet>
  );
}

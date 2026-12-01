import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { WA_STAGE_OPTIONS } from '@duncit/utils';

import { ChoiceField } from '@/components/ChoiceField';
import { DuncitButton } from '@/components/DuncitButton';
import { SuggestField } from '@/components/SuggestField';
import { TagsField } from '@/components/TagsField';
import { TextField } from '@/components/TextField';
import type { WaOption } from '@/features/wa/types';
import type { LeadSuggestions } from '@/features/wa-leads/types';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import {
  makeWaBulkEditSchema,
  waBulkEditDefaults,
  type WaBulkEditValues,
} from './wa-bulk-edit.types';

interface Props {
  lists: WaOption[];
  suggestions: LeadSuggestions;
  submitLabel: string;
  busy: boolean;
  error: string | null;
  onSubmit: (values: WaBulkEditValues) => void;
}

/** What changes on every picked lead. A field left empty changes nothing. */
export function WaBulkEditForm({
  lists,
  suggestions,
  submitLabel,
  busy,
  error,
  onSubmit,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => formResolver<WaBulkEditValues>(makeWaBulkEditSchema(t)), [t]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { control, handleSubmit } = useForm<WaBulkEditValues, any, WaBulkEditValues>({
    defaultValues: waBulkEditDefaults,
    resolver,
  });
  const campaign = useWatch({ control, name: 'campaign' });
  const stages = WA_STAGE_OPTIONS.map((s) => ({ value: s.value, label: t(s.labelKey) }));
  return (
    <YStack gap="$4">
      <TagsField
        control={control}
        name="add_tags"
        label={t('crmWaLeads.bulk.addTags')}
        suggestions={suggestions.tags}
        testID="wa-bulk-add-tags"
      />
      <TagsField
        control={control}
        name="remove_tags"
        label={t('crmWaLeads.bulk.removeTags')}
        suggestions={suggestions.tags}
        testID="wa-bulk-remove-tags"
      />
      {lists.length === 0 ? (
        <Text color="$muted">{t('crmWaLeads.lists.noManualLists')}</Text>
      ) : (
        <>
          <ChoiceField
            control={control}
            name="add_list_ids"
            label={t('crmWaLeads.bulk.addLists')}
            options={lists}
            multiple
            testID="wa-bulk-add-lists"
          />
          <ChoiceField
            control={control}
            name="remove_list_ids"
            label={t('crmWaLeads.bulk.removeLists')}
            options={lists}
            multiple
            testID="wa-bulk-remove-lists"
          />
        </>
      )}
      <ChoiceField
        control={control}
        name="stage"
        label={t('crmWa.field.stage')}
        options={stages}
        noneLabel={t('crmWaLeads.bulk.noChange')}
        testID="wa-bulk-stage"
      />
      <SuggestField
        control={control}
        name="user_type"
        label={t('crmWa.field.userType')}
        suggestions={suggestions.userTypes}
        testID="wa-bulk-user-type"
      />
      <SuggestField
        control={control}
        name="city"
        label={t('crmWa.field.city')}
        suggestions={suggestions.cities}
        testID="wa-bulk-city"
      />
      <SuggestField
        control={control}
        name="area"
        label={t('crmWa.field.area')}
        suggestions={suggestions.areas}
        testID="wa-bulk-area"
      />
      <SuggestField
        control={control}
        name="state"
        label={t('crmWa.field.state')}
        suggestions={suggestions.states}
        testID="wa-bulk-state"
      />
      <ChoiceField
        control={control}
        name="campaign"
        label={t('crmWaLeads.bulk.campaign')}
        options={[
          { value: 'EXCLUDE', label: t('crmWaLeads.bulk.exclude') },
          { value: 'INCLUDE', label: t('crmWaLeads.bulk.include') },
        ]}
        noneLabel={t('crmWaLeads.bulk.noChange')}
        testID="wa-bulk-campaign"
      />
      {campaign === 'EXCLUDE' ? (
        <TextField
          control={control}
          name="do_not_campaign_reason"
          label={t('crmWaLeads.edit.reason')}
          hint={t('crmWaLeads.edit.reasonHint')}
          testID="wa-bulk-reason"
        />
      ) : null}
      {error ? (
        <Text color="$danger" role="alert" testID="wa-bulk-error">
          {error}
        </Text>
      ) : null}
      <DuncitButton
        label={submitLabel}
        onPress={handleSubmit(onSubmit)}
        loading={busy}
        fullWidth
        testID="wa-bulk-submit"
      />
    </YStack>
  );
}

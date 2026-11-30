import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { WA_STAGE_OPTIONS } from '@duncit/utils';

import { ChoiceField } from '@/components/ChoiceField';
import { DuncitButton } from '@/components/DuncitButton';
import { ToggleField } from '@/components/settings-editors/ToggleField';
import { SuggestField } from '@/components/SuggestField';
import { TagsField } from '@/components/TagsField';
import { TextField } from '@/components/TextField';
import type { WaOption } from '@/features/wa/types';
import type { LeadSuggestions } from '@/features/wa-leads/types';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import { makeWaLeadEditSchema, type WaLeadEditValues } from './wa-lead-edit.types';

interface Props {
  defaultValues: WaLeadEditValues;
  /** The manual lists a lead can be put in. */
  lists: WaOption[];
  suggestions: LeadSuggestions;
  saving: boolean;
  error: string | null;
  onSubmit: (values: WaLeadEditValues) => void;
}

/** Everything a person may change on one lead: who and where they are, tags, lists, stage, notes and campaigns. */
export function WaLeadEditForm({
  defaultValues,
  lists,
  suggestions,
  saving,
  error,
  onSubmit,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => formResolver<WaLeadEditValues>(makeWaLeadEditSchema(t)), [t]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { control, handleSubmit } = useForm<WaLeadEditValues, any, WaLeadEditValues>({
    defaultValues,
    resolver,
  });
  const excluded = useWatch({ control, name: 'do_not_campaign' });
  const stages = WA_STAGE_OPTIONS.map((s) => ({ value: s.value, label: t(s.labelKey) }));
  const places = [
    { name: 'city', label: t('crmWa.field.city'), suggestions: suggestions.cities },
    { name: 'area', label: t('crmWa.field.area'), suggestions: suggestions.areas },
    { name: 'state', label: t('crmWa.field.state'), suggestions: suggestions.states },
    { name: 'user_type', label: t('crmWa.field.userType'), suggestions: suggestions.userTypes },
    { name: 'language', label: t('crmWa.field.language'), suggestions: suggestions.languages },
  ] as const;
  return (
    <YStack gap="$3" testID="wa-lead-edit-form">
      <TextField
        control={control}
        name="name"
        label={t('crmWa.field.name')}
        testID="wa-edit-name"
      />
      <ChoiceField
        control={control}
        name="stage"
        label={t('crmWa.field.stage')}
        options={stages}
        testID="wa-edit-stage"
      />
      {places.map((place) => (
        <SuggestField
          key={place.name}
          control={control}
          name={place.name}
          label={place.label}
          suggestions={place.suggestions}
          testID={`wa-edit-${place.name}`}
        />
      ))}
      <ChoiceField
        control={control}
        name="list_ids"
        label={t('crmWaLeads.lists.manualLists')}
        options={lists}
        multiple
        testID="wa-edit-lists"
      />
      {lists.length === 0 ? (
        <Text color="$muted" fontSize="$2">
          {t('crmWaLeads.lists.noManualLists')}
        </Text>
      ) : null}
      <TagsField
        control={control}
        name="tags"
        label={t('crmWa.field.tags')}
        hint={t('crmWaLeads.edit.tagsHint')}
        suggestions={suggestions.tags}
        testID="wa-edit-tags"
      />
      <TextField
        control={control}
        name="notes"
        label={t('crmWa.field.notes')}
        multiline
        testID="wa-edit-notes"
      />
      <ToggleField
        control={control}
        name="do_not_campaign"
        label={t('crmWa.field.doNotCampaign')}
        hint={t('crmWaLeads.edit.doNotCampaignHint')}
        testID="wa-edit-exclude"
      />
      {excluded ? (
        <TextField
          control={control}
          name="do_not_campaign_reason"
          label={t('crmWaLeads.edit.reason')}
          hint={t('crmWaLeads.edit.reasonHint')}
          testID="wa-edit-reason"
        />
      ) : null}
      {error ? (
        <Text color="$danger" role="alert" testID="wa-edit-error">
          {error}
        </Text>
      ) : null}
      <DuncitButton
        label={t('shell.common.save')}
        onPress={handleSubmit(onSubmit)}
        loading={saving}
        fullWidth
        testID="wa-edit-save"
      />
    </YStack>
  );
}

import { useController, useFormState, useWatch } from 'react-hook-form';
import { crmEarlierStatuses } from '@duncit/utils';

import { AssigneePicker } from '@/components/AssigneePicker';
import { ChoiceField, type ChoiceOption } from '@/components/ChoiceField';
import { ToggleField } from '@/components/settings-editors/ToggleField';
import { TagsField } from '@/components/TagsField';
import { TextField } from '@/components/TextField';
import { LocationFields } from '@/components/LocationFields';
import { staffLabel } from '@/hooks/useStaffSearch';
import { useTranslation } from '@/hooks/useTranslation';
import { fieldTestId, listOf, textOf, type LeadFieldProps } from './fieldProps';

type TextType = 'text' | 'multiline' | 'link' | 'int' | 'float';

const KEYBOARD = {
  text: 'default',
  multiline: 'default',
  link: 'url',
  int: 'number-pad',
  // Money and rates take decimals.
  float: 'decimal-pad',
} as const;

export function TextControl({ field, control }: Readonly<LeadFieldProps<TextType>>) {
  const { t } = useTranslation();
  return (
    <TextField
      control={control}
      name={field.name}
      label={t(field.labelKey)}
      hint={field.hintKey ? t(field.hintKey) : undefined}
      placeholder={field.placeholderKey ? t(field.placeholderKey) : undefined}
      required={field.required}
      multiline={field.type === 'multiline'}
      keyboardType={KEYBOARD[field.type]}
      testID={fieldTestId(field.name)}
    />
  );
}

/** The list's options, plus any value the lead holds that left the list, so it still shows and can be changed. */
const withHeld = (options: readonly string[], held: readonly string[]): ChoiceOption[] =>
  [...options, ...held.filter((value) => value && !options.includes(value))].map((value) => ({
    value,
    label: value,
  }));

export function ChoiceControl({
  field,
  control,
  lists,
}: Readonly<LeadFieldProps<'choice' | 'multi'>>) {
  const { t } = useTranslation();
  const value = useWatch({ control, name: field.name as never }) as unknown;
  const multiple = field.type === 'multi';
  const held = multiple ? listOf(value) : [textOf(value)];
  const { defaultValues } = useFormState({ control });
  const list = lists.config[field.list];
  const saved = textOf((defaultValues as Record<string, unknown> | undefined)?.[field.name]);
  const forwardOnly = field.type === 'choice' && field.forwardOnly === true;
  return (
    <ChoiceField
      control={control}
      name={field.name}
      label={t(field.labelKey)}
      options={withHeld(list, held)}
      disabledValues={forwardOnly ? crmEarlierStatuses(list, saved) : undefined}
      multiple={multiple}
      noneLabel={field.type === 'choice' && field.allowNone ? t('crmApp.editor.none') : undefined}
      searchLabel={t('crmApp.editor.search')}
      required={field.required}
      testID={fieldTestId(field.name)}
    />
  );
}

export function ToggleControl({ field, control }: Readonly<LeadFieldProps<'toggle'>>) {
  const { t } = useTranslation();
  return (
    <ToggleField
      control={control}
      name={field.name as never}
      label={t(field.labelKey)}
      testID={fieldTestId(field.name)}
    />
  );
}

export function TagsControl({ field, control }: Readonly<LeadFieldProps<'tags'>>) {
  const { t } = useTranslation();
  return (
    <TagsField
      control={control}
      name={field.name as never}
      label={t(field.labelKey)}
      hint={field.hintKey ? t(field.hintKey) : undefined}
      testID={fieldTestId(field.name)}
    />
  );
}

export function LocationControl({ field, control }: Readonly<LeadFieldProps<'location'>>) {
  const { t } = useTranslation();
  return (
    <LocationFields
      control={control}
      cityName="city"
      areaName="area"
      required={field.required}
      hint={field.hintKey ? t(field.hintKey) : undefined}
      testID="lead"
    />
  );
}

/** Who owns the lead: the picked person's id, and their name beside it (older versions and the lists read the name). */
export function AssigneeControl({ field, control }: Readonly<LeadFieldProps<'assignee'>>) {
  const { t } = useTranslation();
  const id = useController({ control, name: 'assigned_user_id' as never });
  const name = useController({ control, name: 'assigned_to' as never });
  return (
    <AssigneePicker
      label={t(field.labelKey)}
      userId={textOf(id.field.value)}
      name={textOf(name.field.value)}
      onChange={(user) => {
        id.field.onChange(user?.id ?? '');
        name.field.onChange(user ? staffLabel(user) : '');
      }}
      testID="lead-assignee"
    />
  );
}

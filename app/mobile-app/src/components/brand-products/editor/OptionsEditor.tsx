import { useState } from 'react';
import { useController, useFieldArray, useFormState, useWatch } from 'react-hook-form';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { Accordion } from '@/components/details/Accordion';
import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { LabeledInput } from '@/components/LabeledInput';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { ListingFormApi } from './useListingForm';

interface RowProps {
  form: ListingFormApi;
  index: number;
  onRemove: () => void;
}

/** One option (Size, Colour): its name and its values, added one at a time. */
function OptionRow({ form, index, onRemove }: Readonly<RowProps>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const { field, fieldState } = useController({
    control: form.control,
    name: `options.${index}.values`,
  });
  const [draft, setDraft] = useState('');
  const testID = `listing-option-${index}`;
  const remove = t('partners.listProductsPage.removeOption');
  const values = field.value;
  const add = () => {
    const value = draft.trim();
    setDraft('');
    if (value && !values.includes(value)) field.onChange([...values, value]);
  };
  return (
    <YStack
      gap={12}
      padding={12}
      borderWidth={1}
      borderColor="$borderColor"
      borderRadius={14}
      testID={testID}
    >
      <FormTextField
        control={form.control}
        name={`options.${index}.name`}
        label={t('partners.listProductsPage.optionName')}
      />
      {values.length > 0 ? (
        <XStack gap={8} flexWrap="wrap">
          {values.map((value) => (
            <XStack
              key={value}
              role="button"
              aria-label={`${t('partners.ecommBrandPage.remove')}, ${value}`}
              tabIndex={0}
              alignItems="center"
              gap={8}
              minHeight={36}
              paddingHorizontal={12}
              borderRadius={999}
              backgroundColor="$soft"
              pressStyle={PRESS_STYLE.control}
              onPress={() => field.onChange(values.filter((item) => item !== value))}
              testID={`${testID}-value-${value}`}
            >
              <Text fontSize={13} fontWeight="600" color="$color">
                {value}
              </Text>
              <MaterialIcons name="close" size={16} color={muted} />
            </XStack>
          ))}
        </XStack>
      ) : null}
      <LabeledInput
        testID={`${testID}-draft`}
        label={t('partners.listProductsPage.values')}
        hint={t('partners.listProductsPage.optionValuesHint')}
        error={fieldState.error?.message}
        value={draft}
        onChangeText={setDraft}
        onSubmitEditing={add}
      />
      <XStack gap={8} flexWrap="wrap">
        <DuncitButton
          label={t('partners.listProductsPage.addValue')}
          variant="outline"
          size="sm"
          disabled={!draft.trim()}
          testID={`${testID}-add`}
          onPress={add}
        />
        <DuncitButton
          label={remove}
          accessibilityLabel={`${remove} ${index + 1}`}
          variant="ghost"
          tone="danger"
          size="sm"
          testID={`${testID}-remove`}
          onPress={onRemove}
        />
      </XStack>
    </YStack>
  );
}

/** What the product varies by; every combination of the values becomes a variant. Web twin: OptionsEditor. */
export function OptionsEditor({ form }: Readonly<{ form: ListingFormApi }>) {
  const { t } = useTranslation();
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'options' });
  const [open, setOpen] = useState(false);
  const options = useWatch({ control: form.control, name: 'options' });
  const { errors } = useFormState({ control: form.control, name: 'options' });
  const invalid = Boolean(errors.options);
  const summary = options
    .filter(({ name, values }) => name && values.length > 0)
    .map(({ name, values }) => `${name}: ${values.join(', ')}`)
    .join(' · ');
  return (
    <Accordion
      testID="listing-options"
      plain
      icon="tune"
      title={t('partners.listProductsPage.optionsTitle')}
      hint={summary || t('partners.listProductsPage.optionsHint')}
      error={invalid}
      open={open || invalid}
      onToggle={() => setOpen((value) => !value)}
    >
      <Text fontSize={12} color="$muted">
        {t('partners.listProductsPage.optionsHint')}
      </Text>
      {fields.map((field, index) => (
        <OptionRow key={field.id} form={form} index={index} onRemove={() => remove(index)} />
      ))}
      <XStack>
        <DuncitButton
          label={t('partners.listProductsPage.addOption')}
          variant="outline"
          size="sm"
          testID="listing-option-add"
          onPress={() => append({ name: '', values: [] })}
        />
      </XStack>
    </Accordion>
  );
}

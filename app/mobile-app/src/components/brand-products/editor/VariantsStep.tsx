import { useFieldArray, useFormState, useWatch } from 'react-hook-form';
import { XStack } from 'tamagui';
import { emptyVariant } from '@duncit/forms/schemas';

import { ChipSelectField } from '@/components/create-pod/ChipSelectField';
import { DuncitButton } from '@/components/DuncitButton';
import { FieldError } from '@/forms/venue-pricing/ControlledTimeField';
import { useTranslation } from '@/hooks/useTranslation';
import { OptionsEditor } from './OptionsEditor';
import type { ListingFormState } from './useListingForm';
import { VariantFields } from './VariantFields';

const NAME = 'variants' as const;

/** The options, then each variant one at a time behind a row of chips. Web twin: VariantTabs. */
export function VariantsStep({ state }: Readonly<{ state: ListingFormState }>) {
  const { t } = useTranslation();
  const { form, setVariant } = state;
  const { control } = form;
  const { fields, append, remove } = useFieldArray({ control, name: NAME });
  const variants = useWatch({ control, name: NAME });
  const { errors } = useFormState({ control, name: NAME });
  // Changing the options can leave fewer variants than the open one's place.
  const open = Math.min(state.variant, fields.length - 1);
  return (
    <>
      <OptionsEditor form={form} />
      <ChipSelectField
        label={t('partners.listProductsPage.stepVariants')}
        hint={t('partners.listProductsPage.variantsHint')}
        options={variants.map((variant, index) => ({
          value: String(index),
          label:
            variant.option_label ||
            t('partners.listProductsPage.variantNumber', { vars: { number: index + 1 } }),
        }))}
        value={String(open)}
        onChange={(next) => setVariant(Number(next))}
        testID="listing-variants"
      />
      <XStack>
        <DuncitButton
          label={t('partners.listProductsPage.addVariant')}
          variant="outline"
          size="sm"
          testID="listing-variant-add"
          onPress={() => {
            append({ ...emptyVariant });
            setVariant(fields.length);
          }}
        />
      </XStack>
      <FieldError
        message={errors.variants?.root?.message ?? errors.variants?.message}
        testID="listing-variants-error"
      />
      <VariantFields
        key={fields[open]?.id}
        form={form}
        index={open}
        canRemove={fields.length > 1}
        onRemove={() => {
          remove(open);
          setVariant(Math.max(0, open - 1));
        }}
      />
    </>
  );
}

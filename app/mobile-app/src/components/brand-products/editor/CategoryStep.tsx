import { useFieldArray, useFormState } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { EMPTY_LISTING_CATEGORY } from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { FieldLabel } from '@/components/Field';
import { CategoryCascadeField } from '@/components/pod-ideas/CategoryCascadeField';
import { FieldError } from '@/forms/venue-pricing/ControlledTimeField';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import type { ListingFormApi } from './useListingForm';

const NAME = 'categories' as const;

/** Every Super → Category → Sub row the product is sold in. Web twin: CategoryRows. */
export function CategoryStep({ form }: Readonly<{ form: ListingFormApi }>) {
  const { t } = useTranslation();
  const { control, trigger } = form;
  const { fields, append, remove, update } = useFieldArray({ control, name: NAME });
  const errors = useFormState({ control, name: NAME }).errors.categories;
  // Once the rows have been refused, each pick re-checks them.
  const recheck = () => {
    if (errors) fireAndForget(trigger(NAME));
  };
  const removeLabel = t('partners.listProductsPage.removeCategory');
  return (
    <YStack gap={16} testID="listing-categories">
      <YStack gap={2}>
        <FieldLabel
          label={t('partners.listProductsPage.categoriesLegend')}
          required
          testID="listing-categories"
        />
        <Text fontSize={12} color="$muted">
          {t('partners.listProductsPage.categoriesHint')}
        </Text>
      </YStack>
      {fields.map((field, row) => (
        <YStack key={field.id} gap={8}>
          <CategoryCascadeField
            idPrefix={`listing-category-${row}`}
            value={{
              super_category_id: field.super_id,
              category_id: field.category_id,
              sub_category_id: field.sub_id,
            }}
            onChange={(scope, labels) => {
              update(row, {
                super_id: scope.super_category_id,
                super_name: labels.super_category_name,
                category_id: scope.category_id,
                category_name: labels.category_name,
                sub_id: scope.sub_category_id,
                sub_name: labels.sub_category_name,
              });
              recheck();
            }}
          />
          <FieldError
            message={errors?.[row]?.message ?? errors?.[row]?.root?.message}
            testID={`listing-category-${row}-error`}
          />
          {fields.length > 1 ? (
            <XStack>
              <DuncitButton
                label={removeLabel}
                accessibilityLabel={`${removeLabel} ${row + 1}`}
                variant="ghost"
                tone="danger"
                size="sm"
                testID={`listing-category-${row}-remove`}
                onPress={() => {
                  remove(row);
                  recheck();
                }}
              />
            </XStack>
          ) : null}
        </YStack>
      ))}
      <XStack>
        <DuncitButton
          label={t('partners.listProductsPage.addCategory')}
          variant="outline"
          size="sm"
          testID="listing-category-add"
          onPress={() => append({ ...EMPTY_LISTING_CATEGORY })}
        />
      </XStack>
    </YStack>
  );
}

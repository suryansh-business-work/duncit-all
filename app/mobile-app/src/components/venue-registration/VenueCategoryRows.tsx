import { useFieldArray, useFormState, type UseFormReturn } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { duplicateCategoryRows, EMPTY_CATEGORY } from '@duncit/utils';
import {
  categoryLimitMessage,
  venueCategoryPaths,
  type RegisterVenueValues,
} from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { FieldLabel } from '@/components/Field';
import { CategoryCascadeField } from '@/components/pod-ideas/CategoryCascadeField';
import { FieldError } from '@/forms/venue-pricing/ControlledTimeField';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

interface Props {
  form: UseFormReturn<RegisterVenueValues, unknown, RegisterVenueValues>;
  locked: boolean;
  /** The server's cap (`venueRegistrationConfig.category_limit`). */
  max: number;
}

/** Every category the venue hosts pods in, primary first; read-only once approved. */
export function VenueCategoryRows({ form, locked, max }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, trigger } = form;
  const name = 'venue_categories' as const;
  const { fields, append, remove, update } = useFieldArray({ control, name });
  const { errors } = useFormState({ control, name });
  const listErrors = errors.venue_categories;
  const duplicates = duplicateCategoryRows(fields);
  const rowError = (row: number) =>
    duplicates.has(row)
      ? t('partners.registerVenuePage.categoryDuplicate')
      : (listErrors?.[row]?.sub_id?.message ?? listErrors?.[row]?.message);
  // Once the rows have been refused, each pick re-checks them.
  const recheck = () => {
    if (listErrors) fireAndForget(trigger(name));
  };

  return (
    <YStack gap={12} testID="venue-categories">
      <YStack gap={2}>
        <FieldLabel
          label={t('partners.registerVenuePage.categoriesLegend')}
          required
          testID="venue-categories"
        />
        <Text fontSize={12} color="$muted">
          {t(
            locked
              ? 'partners.registerVenuePage.lockedAfterApproval'
              : 'partners.registerVenuePage.categoriesHint',
          )}
        </Text>
      </YStack>
      {locked
        ? venueCategoryPaths(fields).map((path) => (
            <Text key={path} fontSize={14} fontWeight="600" color="$color">
              {path}
            </Text>
          ))
        : fields.map((field, row) => (
            <YStack
              key={field.id}
              gap={8}
              role="group"
              aria-label={t('partners.registerVenuePage.categoryRow', { vars: { n: row + 1 } })}
            >
              {fields.length > 1 ? (
                <Text fontSize={12} fontWeight="600" color="$muted">
                  {row === 0
                    ? t('partners.registerVenuePage.categoryPrimary')
                    : t('partners.registerVenuePage.categoryRow', { vars: { n: row + 1 } })}
                </Text>
              ) : null}
              <CategoryCascadeField
                idPrefix={`venue-category-${row}`}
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
              <FieldError message={rowError(row)} testID={`venue-category-${row}-error`} />
              {fields.length > 1 ? (
                <XStack>
                  <DuncitButton
                    testID={`venue-category-${row}-remove`}
                    label={t('partners.registerVenuePage.categoryRemove', { vars: { n: row + 1 } })}
                    variant="ghost"
                    tone="danger"
                    size="sm"
                    onPress={() => {
                      remove(row);
                      recheck();
                    }}
                  />
                </XStack>
              ) : null}
            </YStack>
          ))}
      <FieldError
        message={listErrors?.root?.message ?? listErrors?.message}
        testID="venue-categories-error"
      />
      {locked ? null : (
        <XStack>
          <DuncitButton
            testID="venue-category-add"
            label={t('partners.registerVenuePage.categoryAdd')}
            variant="outline"
            size="sm"
            disabled={fields.length >= max}
            onPress={() => append(EMPTY_CATEGORY)}
          />
        </XStack>
      )}
      {!locked && fields.length >= max ? (
        <Text fontSize={12} color="$muted">
          {categoryLimitMessage(t, max)}
        </Text>
      ) : null}
    </YStack>
  );
}

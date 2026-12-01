import { useEffect, useMemo } from 'react';
import { useWatch } from 'react-hook-form';
import { YStack } from 'tamagui';
import { crmSortManagedOptions } from '@duncit/utils';

import { ChoiceField } from '@/components/ChoiceField';
import { RetryNote } from '@/components/RetryNote';
import { useCategoryOptions } from '@/features/services-offered/useCategoryOptions';
import { CrmAppSubCategoriesDocument } from '@/graphql/leadEditor';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { fieldTestId, listOf, textOf, type LeadFieldProps } from './fieldProps';

const NO_VARS = {};

/** The super category; another one clears the categories picked under the old one. */
export function SuperCategoryControl({
  field,
  control,
  setValue,
  lists,
}: Readonly<LeadFieldProps<'superCategory'>>) {
  const { t } = useTranslation();
  const picked = textOf(useWatch({ control, name: 'super_category_id' as never }));
  return (
    <ChoiceField
      control={control}
      name={field.name}
      label={t(field.labelKey)}
      options={lists.superCategories}
      searchLabel={t('crmApp.editor.search')}
      hint={field.hintKey ? t(field.hintKey) : undefined}
      required={field.required}
      onPick={(option) => {
        if (option?.value === picked) return;
        setValue('category_ids' as never, [] as never, { shouldDirty: true });
        setValue('sub_category_ids' as never, [] as never, { shouldDirty: true });
      }}
      testID={fieldTestId(field.name)}
    />
  );
}

type PickersProps = LeadFieldProps<'categories'> & { superId: string };

/** The categories under the super category, then the sub-categories under the picked ones. */
function CategoryPickers({ control, setValue, superId }: Readonly<PickersProps>) {
  const { t } = useTranslation();
  const fallbackError = t('crmApp.common.loadFailed');
  const watchedIds = useWatch({ control, name: 'category_ids' as never }) as unknown;
  const watchedSubs = useWatch({ control, name: 'sub_category_ids' as never }) as unknown;
  const categoryIds = useMemo(() => listOf(watchedIds), [watchedIds]);
  const subIds = useMemo(() => listOf(watchedSubs), [watchedSubs]);
  const categories = useCategoryOptions('CATEGORY', superId, fallbackError);
  const subs = useGqlQuery(CrmAppSubCategoriesDocument, NO_VARS, {
    skip: categoryIds.length === 0,
    fallbackError,
  });
  const rows = useMemo(() => subs.data?.categories ?? [], [subs.data]);
  const subOptions = useMemo(
    () =>
      crmSortManagedOptions(
        rows.filter((c) => c.is_active && c.parent_id && categoryIds.includes(c.parent_id)),
      ).map((c) => ({ value: c.id, label: c.name })),
    [rows, categoryIds],
  );

  // A sub-category goes when its category is taken out; one this list does not know is left alone.
  useEffect(() => {
    const kept = subIds.filter((id) => {
      const parent = rows.find((row) => row.id === id)?.parent_id;
      return !parent || categoryIds.includes(parent);
    });
    if (kept.length < subIds.length) {
      setValue('sub_category_ids' as never, kept as never, { shouldDirty: true });
    }
  }, [rows, categoryIds, subIds, setValue]);

  return (
    <YStack gap="$3">
      <ChoiceField
        control={control}
        name="category_ids"
        label={t('crm.common.category')}
        options={categories.options}
        multiple
        searchLabel={t('crmApp.editor.search')}
        hint={t('crm.forms.optionalMultiple')}
        testID="lead-category_ids"
      />
      <RetryNote
        error={categories.error}
        onRetry={categories.refetch}
        testID="lead-category_ids-failed"
      />
      {categoryIds.length > 0 ? (
        <ChoiceField
          control={control}
          name="sub_category_ids"
          label={t('crm.common.subCategory')}
          options={subOptions}
          multiple
          searchLabel={t('crmApp.editor.search')}
          hint={t('crm.forms.optionalMultiple')}
          testID="lead-sub_category_ids"
        />
      ) : null}
      <RetryNote error={subs.error} onRetry={subs.refetch} testID="lead-sub_category_ids-failed" />
    </YStack>
  );
}

/** Category and sub-category pickers, once a super category is picked; remounted per super category. */
export function CategoriesControl(props: Readonly<LeadFieldProps<'categories'>>) {
  const superId = textOf(useWatch({ control: props.control, name: 'super_category_id' as never }));
  if (!superId) return null;
  return <CategoryPickers key={superId} {...props} superId={superId} />;
}

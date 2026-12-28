import { useState } from 'react';
import { useWatch } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { LabeledInput } from '@/components/LabeledInput';
import { useTranslation } from '@/hooks/useTranslation';
import type { BrandWizardFormApi } from './useBrandWizardForm';

const MAX_CATEGORIES = 30;

/** The categories the brand sells in; they decide which pods show its products. Web twin: CategoriesStep. */
export function CategoriesStep({
  form,
  locked,
}: Readonly<{ form: BrandWizardFormApi; locked: boolean }>) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const categories = useWatch({ control: form.control, name: 'product_categories' });
  const save = (next: string[]) =>
    form.setValue('product_categories', next, { shouldDirty: true, shouldValidate: true });

  const add = () => {
    const value = draft.trim();
    if (value && !categories.includes(value)) save([...categories, value].slice(0, MAX_CATEGORIES));
    setDraft('');
  };

  return (
    <>
      <Text fontSize={13} color="$muted">
        {t('partners.brandWizard.categories.intro')}
      </Text>
      {locked ? null : (
        <YStack gap={10}>
          <LabeledInput
            testID="brand-wizard-category-input"
            label={t('partners.ecommBrandPage.addACategory')}
            placeholder={t('partners.brandWizard.categories.addPlaceholder')}
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={add}
          />
          <XStack>
            <DuncitButton
              label={t('partners.brandWizard.categories.add')}
              variant="outline"
              size="sm"
              disabled={!draft.trim()}
              testID="brand-wizard-category-add"
              onPress={add}
            />
          </XStack>
        </YStack>
      )}
      {categories.length === 0 ? (
        <Text fontSize={13} color="$muted" testID="brand-wizard-category-empty">
          {t('partners.brandWizard.categories.empty')}
        </Text>
      ) : (
        <YStack gap={8} testID="brand-wizard-category-list">
          {categories.map((category) => (
            <XStack key={category} alignItems="center" gap={10} minHeight={44}>
              <Text flex={1} fontSize={14} color="$color">
                {category}
              </Text>
              {locked ? null : (
                <DuncitButton
                  label={t('partners.ecommBrandPage.remove')}
                  accessibilityLabel={`${t('partners.ecommBrandPage.remove')}, ${category}`}
                  variant="ghost"
                  tone="danger"
                  size="sm"
                  testID={`brand-wizard-category-remove-${category}`}
                  onPress={() => save(categories.filter((item) => item !== category))}
                />
              )}
            </XStack>
          ))}
        </YStack>
      )}
    </>
  );
}

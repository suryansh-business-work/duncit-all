import { useState } from 'react';
import { useWatch } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { DuncitButton } from '@/components/DuncitButton';
import { LabeledInput } from '@/components/LabeledInput';
import { SurfaceCard } from '@/components/SurfaceCard';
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
        <XStack gap={spacing.sm} alignItems="flex-end">
          <YStack flex={1}>
            <LabeledInput
              testID="brand-wizard-category-input"
              label={t('partners.ecommBrandPage.addACategory')}
              placeholder={t('partners.brandWizard.categories.addPlaceholder')}
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={add}
            />
          </YStack>
          <DuncitButton
            label={t('partners.brandWizard.categories.add')}
            variant="soft"
            disabled={!draft.trim()}
            testID="brand-wizard-category-add"
            onPress={add}
          />
        </XStack>
      )}
      {categories.length === 0 ? (
        <Text fontSize={13} color="$muted" testID="brand-wizard-category-empty">
          {t('partners.brandWizard.categories.empty')}
        </Text>
      ) : (
        <SurfaceCard paddingVertical={spacing.xs} testID="brand-wizard-category-list">
          {categories.map((category, index) => (
            <XStack
              key={category}
              alignItems="center"
              gap={spacing.md}
              minHeight={52}
              borderTopWidth={index === 0 ? 0 : 1}
              borderColor="$borderColor"
            >
              <Text flex={1} fontSize={14} fontWeight="700" color="$color">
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
        </SurfaceCard>
      )}
    </>
  );
}

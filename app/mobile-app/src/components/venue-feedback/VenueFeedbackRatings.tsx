import { useController, type Control } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import type { VenueFeedbackCategoryKey, VenueFeedbackFormValues } from '@duncit/utils';

import { Stars } from '@/components/details/ProductReviews/Stars';
import type { MyVenueFeedback } from '@/hooks/useVenueFeedback';
import { useTranslation } from '@/hooks/useTranslation';

const OVERALL_STAR_SIZE = 36;
const CATEGORY_STAR_SIZE = 26;

interface Props {
  control: Control<VenueFeedbackFormValues>;
  /** The categories this venue is rated on — the server's list, nothing more. */
  categories: MyVenueFeedback['categories'];
  disabled: boolean;
}

/** The overall stars (required) and one optional row of stars per category the venue is rated on. */
export function VenueFeedbackRatings({ control, categories, disabled }: Readonly<Props>) {
  const { t } = useTranslation();
  const overall = useController({ control, name: 'overall' });
  const rated = useController({ control, name: 'categories' });
  const overallError = overall.fieldState.error?.message;
  const starLabel = (count: number) =>
    t('venueFeedback.form.star', { vars: { count: String(count) } });
  const rateCategory = (category: VenueFeedbackCategoryKey, rating: number) =>
    rated.field.onChange({ ...rated.field.value, [category]: rating });

  return (
    <YStack gap={12}>
      <YStack gap={6}>
        <Text fontSize={14} fontWeight="600" color="$color">
          {t('venueFeedback.form.overall')}
        </Text>
        <Stars
          value={overall.field.value}
          onChange={overall.field.onChange}
          size={OVERALL_STAR_SIZE}
          label={t('venueFeedback.form.overall')}
          starLabel={starLabel}
          testIDPrefix="venue-feedback-overall"
          disabled={disabled}
        />
        {overallError ? (
          <Text testID="venue-feedback-overall-error" role="alert" fontSize={13} color="$danger">
            {overallError}
          </Text>
        ) : null}
      </YStack>
      {categories.length ? (
        <YStack gap={6}>
          <Text fontSize={14} fontWeight="600" color="$color">
            {t('venueFeedback.form.categories')}
          </Text>
          {categories.map((category) => {
            const label = t(`venueFeedback.categories.${category}`);
            return (
              <XStack
                key={category}
                alignItems="center"
                justifyContent="space-between"
                gap={8}
                minHeight={44}
              >
                <Text fontSize={13} fontWeight="600" color="$color" flexShrink={1}>
                  {label}
                </Text>
                <Stars
                  value={rated.field.value[category] ?? 0}
                  onChange={(rating) => rateCategory(category, rating)}
                  size={CATEGORY_STAR_SIZE}
                  label={label}
                  starLabel={starLabel}
                  testIDPrefix={`venue-feedback-${category}`}
                  disabled={disabled}
                />
              </XStack>
            );
          })}
        </YStack>
      ) : null}
    </YStack>
  );
}

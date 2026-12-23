import { useController, type Control } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import {
  VENUE_FEEDBACK_LIMITS,
  VENUE_FEEDBACK_TAGS,
  type VenueFeedbackFormValues,
  type VenueFeedbackTag,
} from '@duncit/utils';

import { ChoiceChip } from '@/components/brand-orders/ChoiceChip';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  control: Control<VenueFeedbackFormValues>;
}

/**
 * Quick notes a guest can tick. A note saved earlier that this app does not
 * know stays in the list untouched, and counts toward the limit, as it does on
 * the server.
 */
export function VenueFeedbackTags({ control }: Readonly<Props>) {
  const { t } = useTranslation();
  const { field } = useController({ control, name: 'tags' });
  const tags = field.value;
  const toggle = (tag: VenueFeedbackTag) => {
    if (tags.includes(tag)) {
      field.onChange(tags.filter((each) => each !== tag));
      return;
    }
    if (tags.length >= VENUE_FEEDBACK_LIMITS.tagsMax) return;
    field.onChange([...tags, tag]);
  };
  return (
    <YStack gap={8}>
      <Text fontSize={14} fontWeight="600" color="$color">
        {t('venueFeedback.form.tags')}
      </Text>
      <XStack flexWrap="wrap" gap={8}>
        {VENUE_FEEDBACK_TAGS.map((tag) => (
          <ChoiceChip
            key={tag}
            testID={`venue-feedback-tag-${tag}`}
            label={t(`venueFeedback.tags.${tag}`)}
            active={tags.includes(tag)}
            onPress={() => toggle(tag)}
          />
        ))}
      </XStack>
    </YStack>
  );
}

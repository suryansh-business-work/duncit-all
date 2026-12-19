import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import {
  makeStrategicShortlistSchema,
  STRATEGIC_SHORTLIST_LIMITS,
  strategicShortlistDefaults,
  type StrategicShortlistValues,
} from './strategic-shortlist.types';

interface Props {
  onSubmit: (values: StrategicShortlistValues) => Promise<unknown>;
  onCancel: () => void;
}

/** Names a shortlist. Who is on it was picked before. */
export function StrategicShortlistForm({ onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(
    () => formResolver<StrategicShortlistValues>(makeStrategicShortlistSchema(t)),
    [t],
  );
  const { control, handleSubmit, formState } = useForm<StrategicShortlistValues>({
    defaultValues: strategicShortlistDefaults,
    resolver,
  });
  return (
    <YStack gap="$3">
      <TextField
        control={control}
        name="name"
        label={t('strategic.shortlist.name')}
        maxLength={STRATEGIC_SHORTLIST_LIMITS.name}
        required
        testID="shortlist-name"
      />
      <TextField
        control={control}
        name="note"
        label={t('strategic.shortlist.note')}
        maxLength={STRATEGIC_SHORTLIST_LIMITS.note}
        multiline
        testID="shortlist-note"
      />
      <DuncitButton
        label={t('strategic.shortlist.submit')}
        fullWidth
        loading={formState.isSubmitting}
        onPress={handleSubmit((values) => onSubmit(values))}
        testID="shortlist-save"
      />
      <DuncitButton
        label={t('strategic.cancel')}
        variant="ghost"
        fullWidth
        onPress={onCancel}
        testID="shortlist-cancel"
      />
    </YStack>
  );
}

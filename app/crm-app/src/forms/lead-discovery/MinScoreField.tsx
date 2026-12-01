import { useId, useState } from 'react';
import { useController, type Control } from 'react-hook-form';
import { Input, Label, Text, YStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';
import type { LeadDiscoveryValues } from './lead-discovery.types';

/** Blank is no minimum; anything unreadable is NaN, which the schema refuses. */
const toScore = (text: string): number | null => (text.trim() === '' ? null : Number(text));

const shown = (value: number | null) =>
  value === null || Number.isNaN(value) ? '' : String(value);

/**
 * The minimum score, decimals included. What is typed is kept as text beside
 * the number, so a half-typed "72." is not cut back to "72" under the thumb.
 */
export function MinScoreField({ control }: Readonly<{ control: Control<LeadDiscoveryValues> }>) {
  const { t } = useTranslation();
  const id = `min-score-${useId()}`;
  const { field, fieldState } = useController({ control, name: 'min_score' });
  const [typed, setTyped] = useState(() => shown(field.value));
  const error = fieldState.error?.message;
  const label = t('crm.leadResearch.minScore');
  return (
    <YStack gap="$1">
      <Label htmlFor={id} fontWeight="600">
        {label}
      </Label>
      <Input
        id={id}
        value={typed}
        onChangeText={(text) => {
          setTyped(text);
          field.onChange(toScore(text));
        }}
        onBlur={field.onBlur}
        keyboardType="decimal-pad"
        aria-label={label}
        aria-invalid={Boolean(error)}
        borderColor={error ? '$danger' : '$inputBorder'}
        testID="discovery-min-score"
      />
      {error ? (
        <Text color="$danger" fontSize="$2" role="alert" testID="discovery-min-score-error">
          {error}
        </Text>
      ) : (
        <Text color="$muted" fontSize="$2">
          {t('crm.leadResearch.minScoreHint')}
        </Text>
      )}
    </YStack>
  );
}

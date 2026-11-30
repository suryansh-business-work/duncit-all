import {
  useController,
  type Control,
  type FieldPathByValue,
  type FieldValues,
} from 'react-hook-form';
import { XStack, YStack } from 'tamagui';

import { SelectChip } from '@/components/mobile/SelectChip';
import { TextField } from '@/components/TextField';

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: FieldPathByValue<T, string>;
  label: string;
  /** Values already used on other leads, offered while typing. */
  suggestions: readonly string[];
  testID: string;
}

const SHOWN = 6;

/** A text field with the values other leads already use under it, one tap each. */
export function SuggestField<T extends FieldValues>({
  control,
  name,
  label,
  suggestions,
  testID,
}: Readonly<Props<T>>) {
  const { field } = useController({ control, name });
  const typed = String(field.value ?? '');
  const needle = typed.trim().toLowerCase();
  const shown = suggestions
    .filter((item) => item !== typed && item.toLowerCase().includes(needle))
    .slice(0, SHOWN);
  return (
    <YStack gap="$2">
      <TextField control={control} name={name} label={label} testID={testID} />
      {shown.length > 0 ? (
        <XStack flexWrap="wrap" gap="$2" role="radiogroup" aria-label={label}>
          {shown.map((item) => (
            <SelectChip
              key={item}
              label={item}
              selected={false}
              onPress={() => field.onChange(item)}
              testID={`${testID}-option-${item}`}
            />
          ))}
        </XStack>
      ) : null}
    </YStack>
  );
}

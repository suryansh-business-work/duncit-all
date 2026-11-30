import {
  useController,
  type Control,
  type FieldPathByValue,
  type FieldValues,
} from 'react-hook-form';

import { ChipsInput, type ChipsOption } from './ChipsInput';

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: FieldPathByValue<T, string[]>;
  label: string;
  hint?: string;
  /** Words already used, offered while typing. */
  suggestions?: readonly string[];
  disabled?: boolean;
  testID: string;
}

/** The message of a list field: its own, or that of the first value that is wrong. */
function listError(error: unknown): string | undefined {
  if (Array.isArray(error)) return error.map(listError).find(Boolean);
  if (error && typeof error === 'object' && 'message' in error)
    return typeof error.message === 'string' ? error.message : undefined;
  return undefined;
}

/** A form's list of words (tags, opt-out words), with the field's or a word's error under it. */
export function TagsField<T extends FieldValues>({
  control,
  name,
  label,
  hint,
  suggestions = [],
  disabled,
  testID,
}: Readonly<Props<T>>) {
  const { field, fieldState } = useController({ control, name });
  const options: ChipsOption[] = suggestions.map((value) => ({ value, label: value }));
  return (
    <ChipsInput
      label={label}
      value={field.value}
      onChange={field.onChange}
      options={options}
      free
      hint={hint}
      error={listError(fieldState.error)}
      disabled={disabled}
      testID={testID}
    />
  );
}

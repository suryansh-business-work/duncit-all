import {
  useController,
  type Control,
  type FieldError,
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

/** What a list field holds: its own error, or one per value that is wrong. */
type ListError = FieldError | (FieldError | undefined)[] | undefined;

/** The message of a list field: its own, or that of the first value that is wrong. */
const listError = (error: ListError): string | undefined =>
  Array.isArray(error) ? error.map(listError).find(Boolean) : error?.message;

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

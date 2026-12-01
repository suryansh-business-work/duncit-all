import { useState, type Ref } from 'react';
import { Autocomplete, Chip, TextField } from '@mui/material';

interface Props {
  label: string;
  value: readonly string[];
  onChange: (next: string[]) => void;
  /** Values offered while typing; any other text is kept too. */
  options?: readonly string[];
  onBlur?: () => void;
  inputRef?: Ref<HTMLInputElement>;
  error?: string;
  helperText?: string;
  disabled?: boolean;
  testId?: string;
}

/** Trimmed, no blanks, one of each whatever its letter case; the server cleans tags the same way. */
export function cleanChips(values: readonly string[]): string[] {
  const byKey = new Map<string, string>();
  for (const raw of values) {
    const value = raw.trim();
    if (value && !byKey.has(value.toLowerCase())) byKey.set(value.toLowerCase(), value);
  }
  return [...byKey.values()];
}

/** Short texts as chips: type one and press Enter, or pick it from the options. */
export default function WaChipsField({ label, value, onChange, options, onBlur, inputRef, error, helperText, disabled, testId }: Readonly<Props>) {
  const [typed, setTyped] = useState('');

  // Text left in the box counts: nobody should lose a tag for not pressing Enter. A suggestion that
  // was only hovered does not (Autocomplete's autoSelect would add it).
  const leave = () => {
    if (typed.trim()) onChange(cleanChips([...value, typed]));
    setTyped('');
    onBlur?.();
  };

  return (
    <Autocomplete
      multiple
      freeSolo
      disabled={disabled}
      options={[...(options ?? [])]}
      value={[...value]}
      inputValue={typed}
      onInputChange={(_event, next) => setTyped(next)}
      onChange={(_event, next) => onChange(cleanChips(next))}
      onBlur={leave}
      renderValue={(items, getItemProps) =>
        items.map((item, index) => {
          const { key, ...itemProps } = getItemProps({ index });
          return <Chip key={key} {...itemProps} label={item} size="small" variant="outlined" />;
        })
      }
      renderInput={(params) => (
        <TextField {...params} inputRef={inputRef} size="small" label={label} error={!!error} helperText={error ?? helperText ?? ' '} data-testid={testId} />
      )}
    />
  );
}

import type { Control, FieldValues, Path } from 'react-hook-form';
import { MenuItem } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';

interface RhfSelectProps<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  label: string;
  /** Each value with its translation key, in the order the list shows them. */
  options: Readonly<Record<string, string>>;
  hint?: string;
}

/** Choose one of a fixed set of values, each named in the reader's language. */
export default function RhfSelect<T extends FieldValues>({ control, name, label, options, hint }: Readonly<RhfSelectProps<T>>) {
  const { t } = useTranslation();
  return (
    <RhfTextField control={control} name={name} label={label} hint={hint} select>
      {Object.entries(options).map(([value, key]) => (
        <MenuItem key={value} value={value}>
          {t(key)}
        </MenuItem>
      ))}
    </RhfTextField>
  );
}

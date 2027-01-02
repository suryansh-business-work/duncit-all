import type { Control } from 'react-hook-form';
import { Stack } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { optionsOf } from '../../../shared/labels';
import type { Field, FieldValues } from './fields';
import { useLiveForm } from './useLiveForm';

interface FieldProps<I> {
  field: Field<I>;
  control: Control<FieldValues>;
}

function FieldInput<I>({ field, control }: Readonly<FieldProps<I>>) {
  const { t } = useTranslation();
  const { control: shape, name } = field;
  const label = t(field.label);
  const hint = field.hint ? t(field.hint) : undefined;
  const common = { control, name, label, hint, size: 'small' } as const;
  const testId = `simulator-field-${name}`;
  switch (shape.kind) {
    case 'switch':
      return <RhfSwitch control={control} name={name} label={label} hint={hint} />;
    case 'select':
      return <RhfSelect {...common} options={optionsOf(shape.options, t)} data-testid={testId} />;
    case 'color':
      return <RhfTextField {...common} type="color" slotProps={{ htmlInput: { 'data-testid': testId } }} />;
    case 'words':
      return <RhfTextField {...common} multiline={shape.rows > 1} minRows={shape.rows} slotProps={{ htmlInput: { maxLength: shape.max, 'data-testid': testId } }} />;
    default:
      return <RhfTextField {...common} type="number" slotProps={{ htmlInput: { ...shape.range, 'data-testid': testId } }} />;
  }
}

interface Props<I> {
  fields: readonly Field<I>[];
  item: I;
  onChange: (patch: Partial<I>) => void;
}

/** The settings of one thing, written as they are changed. */
export default function ItemForm<I>({ fields, item, onChange }: Readonly<Props<I>>) {
  const { control } = useLiveForm(fields, item, onChange);
  return (
    <Stack component="form" noValidate spacing={0.5} onSubmit={(event) => event.preventDefault()} data-testid="simulator-item-form">
      {fields.map((field) => (
        <FieldInput key={field.name} field={field} control={control} />
      ))}
    </Stack>
  );
}

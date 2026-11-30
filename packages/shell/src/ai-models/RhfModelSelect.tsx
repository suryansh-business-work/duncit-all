import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { ModelSelect, type ModelSelectProps } from './ModelSelect';

type Wired = 'value' | 'onChange' | 'onBlur' | 'error' | 'inputRef';

/** `TOut` is what the form's resolver transforms the values into; the field only reads and writes `T`. */
export interface RhfModelSelectProps<T extends FieldValues, TOut = T> extends Omit<ModelSelectProps, Wired> {
  control: Control<T, unknown, TOut>;
  name: Path<T>;
}

/** `ModelSelect` wired into react-hook-form. */
export function RhfModelSelect<T extends FieldValues, TOut = T>({ control, name, ...rest }: Readonly<RhfModelSelectProps<T, TOut>>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { ref, value, onChange, onBlur }, fieldState }) => (
        <ModelSelect {...rest} inputRef={ref} value={typeof value === 'string' ? value : ''} onChange={onChange} onBlur={onBlur} error={fieldState.error?.message} />
      )}
    />
  );
}

import { Controller, type Control } from 'react-hook-form';
import { TextField, type TextFieldProps } from '@mui/material';
import type { DetailsValues } from '@duncit/earn-meeting';

type TextKey = 'name' | 'email' | 'phone_extension' | 'phone_number' | 'notes';

interface Props extends Omit<TextFieldProps, 'name' | 'value' | 'onChange' | 'onBlur' | 'error' | 'helperText'> {
  control: Control<DetailsValues>;
  name: TextKey;
  /** The live contact check's reason, shown only once the form's own rule is satisfied. */
  liveError?: string | null;
}

/** One Details input wired to the form; its error (the rule's, then the live check's) is tied to it for assistive tech. */
export function ContactField({ control, name, liveError, ...rest }: Readonly<Props>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { ref, ...field }, fieldState }) => {
        const message = fieldState.error?.message ?? liveError;
        return <TextField {...rest} {...field} inputRef={ref} fullWidth error={!!message} helperText={message ?? ' '} />;
      }}
    />
  );
}

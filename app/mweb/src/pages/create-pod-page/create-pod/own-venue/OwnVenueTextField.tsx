import { useController } from 'react-hook-form';
import { TextField, type TextFieldProps } from '@mui/material';
import type { CreatePodForm } from '../create-pod.types';

type Props = TextFieldProps & {
  form: CreatePodForm;
  name: 'own_venue_name' | 'own_venue_address' | 'own_venue_landmark';
};

/** A venue text box that follows the form, so a value filled from a saved or
 * Google venue moves its label out of the way like a typed one. */
export default function OwnVenueTextField({ form, name, helperText, ...props }: Readonly<Props>) {
  const { field, fieldState } = useController({ control: form.control, name });
  const { ref, ...bind } = field;
  return (
    <TextField
      {...props}
      {...bind}
      inputRef={ref}
      data-testid={name}
      fullWidth
      error={!!fieldState.error}
      helperText={fieldState.error?.message ?? helperText}
    />
  );
}

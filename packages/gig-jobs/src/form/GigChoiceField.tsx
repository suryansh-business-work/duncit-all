import { useId, type ReactNode } from 'react';
import { FormControl, FormHelperText, Typography } from '@mui/material';

interface Props {
  label: string;
  /** The error, else this line under the choices. */
  hint?: string;
  error?: string;
  testId: string;
  children: ReactNode;
}

/** A labelled group of tappable choices (chips or tiles) with its error underneath. */
export default function GigChoiceField({ label, hint, error, testId, children }: Readonly<Props>) {
  const id = useId();
  return (
    <FormControl component="div" error={!!error} role="group" aria-labelledby={id} data-testid={testId} sx={{ display: 'block' }}>
      <Typography id={id} variant="subtitle2" component="p" sx={{ mb: 1 }}>
        {label}
      </Typography>
      {children}
      {(error || hint) && <FormHelperText>{error ?? hint}</FormHelperText>}
    </FormControl>
  );
}

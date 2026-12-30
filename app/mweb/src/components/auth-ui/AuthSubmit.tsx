import type { ReactNode } from 'react';
import { auth, radii } from '@duncit/auth-tokens';
import { DuncitButton, type DuncitButtonProps } from '@duncit/buttons';

interface Props extends Omit<DuncitButtonProps, 'variant' | 'children'> {
  children: ReactNode;
  /** The quieter second action of a step. */
  secondary?: boolean;
}

/**
 * The full-width button every auth and checkout sheet ends with. `loading`
 * keeps the label and adds the spinner, so the wait says what it is doing.
 */
export default function AuthSubmit({ children, secondary = false, sx, ...rest }: Readonly<Props>) {
  return (
    <DuncitButton
      type="submit"
      variant={secondary ? 'outlined' : 'contained'}
      color={secondary ? 'inherit' : 'primary'}
      size="large"
      fullWidth
      loadingPosition="start"
      {...rest}
      sx={{ minHeight: auth.fieldHeight, borderRadius: `${radii.lg}px`, fontWeight: 700, ...sx }}
    >
      {children}
    </DuncitButton>
  );
}

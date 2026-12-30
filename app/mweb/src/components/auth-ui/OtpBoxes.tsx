import { useState } from 'react';
import { Box, Stack } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { toDigits } from '@duncit/regex';

export const OTP_LENGTH = 6;
const POSITIONS = Array.from({ length: OTP_LENGTH }, (_, position) => position);

interface Props {
  value: string;
  onChange: (value: string) => void;
  label: string;
  invalid?: boolean;
  disabled?: boolean;
}

/**
 * Six boxes over ONE real input, so paste, autofill from the message and a
 * screen reader all meet an ordinary text box. The input is invisible; the box
 * the next digit lands in carries the focus ring.
 */
export default function OtpBoxes({ value, onChange, label, invalid = false, disabled }: Readonly<Props>) {
  const [focused, setFocused] = useState(false);
  const active = Math.min(value.length, OTP_LENGTH - 1);

  return (
    <Box sx={{ position: 'relative' }}>
      <Stack aria-hidden direction="row" spacing={1}>
        {POSITIONS.map((position) => {
          const current = focused && position === active;
          let borderColor = current ? 'primary.main' : 'divider';
          if (invalid) borderColor = 'error.main';
          return (
            <Box
              key={position}
              data-testid={`otp-box-${position}`}
              data-current={current || undefined}
              sx={{
                flex: 1,
                height: 56,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: current ? 2 : 1,
                borderColor,
                borderRadius: `${radii.md}px`,
                bgcolor: 'background.paper',
                typography: 'h6',
                fontWeight: 800,
              }}
            >
              {value[position] ?? ''}
            </Box>
          );
        })}
      </Stack>
      <Box
        component="input"
        data-testid="field-otp"
        aria-label={label}
        aria-invalid={invalid || undefined}
        inputMode="numeric"
        autoComplete="one-time-code"
        // eslint-disable-next-line jsx-a11y/no-autofocus -- focus moves into the code step the person just asked for (WCAG 2.4.3)
        autoFocus
        value={value}
        disabled={disabled}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
          onChange(toDigits(event.target.value).slice(0, OTP_LENGTH))
        }
        sx={{ position: 'absolute', inset: 0, width: '100%', opacity: 0, border: 0, font: 'inherit' }}
      />
    </Box>
  );
}

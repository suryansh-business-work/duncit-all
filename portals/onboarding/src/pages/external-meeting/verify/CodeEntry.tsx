import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Stack, TextField, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { OTP_6, toDigits } from '@duncit/regex';
import { errorText, fill, type BookingCopy } from '@duncit/earn-meeting';
import type { ProofTimer } from '@duncit/earn-meeting/react';

interface Props {
  copy: BookingCopy;
  /** Where the code went, as the visitor typed it. */
  destination: string;
  /** Echoed by a server with no sender configured (local and test runs only). */
  testCode: string | null;
  timer: ProofTimer;
  onVerify: (code: string) => Promise<void>;
  onResend: () => void;
}

/** Type the 6-digit code that was just sent; a wrong one says so and keeps the field. */
export function CodeEntry({ copy, destination, testCode, timer, onVerify, onResend }: Readonly<Props>) {
  const schema = useMemo(() => z.object({ code: z.string().trim().regex(OTP_6, copy.codeInvalid) }), [copy.codeInvalid]);
  const { control, handleSubmit, setError, formState } = useForm<{ code: string }>({ resolver: zodResolver(schema), defaultValues: { code: '' } });
  const busy = formState.isSubmitting;

  const submit = handleSubmit(async ({ code }) => {
    try {
      await onVerify(code);
    } catch (error) {
      setError('code', { message: errorText(error, copy.genericError) });
    }
  });

  return (
    <Stack component="form" spacing={2} noValidate onSubmit={submit}>
      <Typography variant="body2" role="status" sx={{ color: 'text.secondary' }}>
        {fill(copy.codeSentTo, { destination })}
      </Typography>
      {testCode ? <Typography variant="body2" sx={{ fontWeight: 700 }}>{fill(copy.testCode, { code: testCode })}</Typography> : null}
      <Controller
        control={control}
        name="code"
        render={({ field: { ref, onChange, ...field }, fieldState }) => (
          <TextField
            {...field}
            inputRef={ref}
            label={copy.codeLabel}
            error={!!fieldState.error}
            helperText={fieldState.error?.message ?? ' '}
            autoComplete="one-time-code"
            sx={{ maxWidth: 'xs' }}
            slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 6 } }}
            onChange={(event) => onChange(toDigits(event.target.value))}
          />
        )}
      />
      {timer.expiryText ? (
        <Typography variant="caption" role="timer" sx={{ color: 'text.secondary' }}>
          {timer.expiryText}
        </Typography>
      ) : null}
      <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <DuncitButton type="submit" variant="contained" disabled={busy}>
          {busy ? copy.verifying : copy.verify}
        </DuncitButton>
        <DuncitButton variant="outlined" onClick={onResend} disabled={busy || timer.waiting}>
          {timer.resendText(copy.resend)}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}

import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Link, Stack, Typography } from '@mui/material';
import { OtpExpiry, type OtpTimerView } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import type { PasswordRecoveryLabels } from '@duncit/utils';
import RhfTextField from '../../forms/components/RhfTextField';
import { recoveryCodeSchema, type RecoveryCodeValues } from './recovery.types';

interface Props {
  labels: PasswordRecoveryLabels;
  /** Where the code went, named back to the person who asked for it. */
  destination: string;
  /** How long the code lasts, as the server reported it. */
  expiresInMinutes: number;
  /** Echoed back only while no medium could really carry the code. */
  testCode: string | null;
  busy: boolean;
  resending: boolean;
  /** How long the code still works, and how long until another may be asked for. */
  timer: OtpTimerView;
  onVerify: (otp: string) => void;
  onResend: () => void;
}

const otpInput = { inputMode: 'numeric' as const, maxLength: 6 };

/**
 * Step two: the code.
 *
 * Its own step rather than a box beside the new password, so a wrong code is
 * reported before anybody has typed a password twice — and so the attempt limit
 * behind it is spent on the thing it is protecting.
 */
export default function RecoveryCodeStep({
  labels,
  destination,
  expiresInMinutes,
  testCode,
  busy,
  resending,
  timer,
  onVerify,
  onResend,
}: Readonly<Props>) {
  const {
    control,
    handleSubmit,
    formState: { isValid },
  } = useForm<RecoveryCodeValues, any, RecoveryCodeValues>({
    defaultValues: { otp: '' },
    resolver: zodResolver(recoveryCodeSchema) as unknown as Resolver<
      RecoveryCodeValues,
      any,
      RecoveryCodeValues
    >,
    mode: 'onChange',
  });

  const submit = handleSubmit((values) => onVerify(values.otp));

  return (
    <form noValidate onSubmit={submit}>
      <Stack spacing={2}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {labels.codeSubtitle(destination)}
        </Typography>
        {testCode && <Alert data-testid="recovery-test-code" severity="info">{labels.testCode(testCode)}</Alert>}
        <RhfTextField
          data-testid="recovery-otp"
          control={control}
          name="otp"
          label={labels.codeLabel}
          required
          // eslint-disable-next-line jsx-a11y/no-autofocus -- focus moves into the code step the user just requested (WCAG 2.4.3)
          autoFocus
          autoComplete="one-time-code"
          hint={labels.codeExpiry(expiresInMinutes)}
          size="small"
          slotProps={{ inputLabel: { shrink: true }, htmlInput: otpInput }}
        />
        <OtpExpiry clock={timer.clock} />
        <DuncitButton
          data-testid="recovery-verify-code"
          type="submit"
          variant="contained"
          size="large"
          fullWidth
          disabled={busy || !isValid}
        >
          {busy ? labels.verifying : labels.verify}
        </DuncitButton>
        <Stack direction="row" spacing={0.6} sx={{ justifyContent: 'center' }}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {labels.didntGetIt}
          </Typography>
          <Link
            data-testid="recovery-resend"
            component="button"
            type="button"
            onClick={onResend}
            disabled={resending || timer.waiting}
            underline="hover"
            variant="body2"
          >
            {resending ? labels.resending : timer.resendText(labels.resend)}
          </Link>
        </Stack>
      </Stack>
    </form>
  );
}

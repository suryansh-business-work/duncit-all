import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Link, Stack, Typography } from '@mui/material';
import { OtpExpiry, type OtpTimerView } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import type { ContactChangeLabels } from '@duncit/utils';
import RhfTextField from '../../../forms/components/RhfTextField';
import { contactOtpSchema, type ContactOtpValues } from './contact-change.types';

interface Props {
  labels: ContactChangeLabels;
  /** Where the live code went, named back to the person who asked for it. */
  sentTo: string;
  /** Echoed back only while no transport is wired for this channel. */
  testCode: string | null;
  busy: boolean;
  /** How long the code still works, and how long until another may be asked for. */
  timer: OtpTimerView;
  resending: boolean;
  onResend: () => void;
  onVerify: (otp: string) => void;
  onEditValue: () => void;
}

const otpInput = { inputMode: 'numeric' as const, maxLength: 6 };

/**
 * Step two: the code that proves the value typed in step one.
 *
 * "Change this" goes back rather than closing, because the commonest reason a
 * code never arrives is that the number was wrong — and a dialog that can only
 * be abandoned makes the person start the whole thing again.
 */
export default function ContactOtpStep({
  labels,
  sentTo,
  testCode,
  busy,
  timer,
  resending,
  onResend,
  onVerify,
  onEditValue,
}: Readonly<Props>) {
  const {
    control,
    handleSubmit,
    formState: { isValid },
  } = useForm<ContactOtpValues, any, ContactOtpValues>({
    defaultValues: { otp: '' },
    resolver: zodResolver(contactOtpSchema) as unknown as Resolver<ContactOtpValues, any, ContactOtpValues>,
    mode: 'onChange',
  });

  const submit = handleSubmit((values) => onVerify(values.otp));

  return (
    <form data-testid="contact-otp-step" noValidate onSubmit={submit}>
      <Stack spacing={1.5}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {labels.codeSentTo(sentTo)}
        </Typography>
        {testCode && <Alert data-testid="contact-change-test-code" severity="info">{labels.testCode(testCode)}</Alert>}
        <RhfTextField
          control={control}
          name="otp"
          label={labels.codeLabel}
          size="small"
          required
          autoComplete="one-time-code"
          // eslint-disable-next-line jsx-a11y/no-autofocus -- focus moves into the code step the user just requested (WCAG 2.4.3)
          autoFocus
          slotProps={{ inputLabel: { shrink: true }, htmlInput: otpInput }}
        />
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <OtpExpiry clock={timer.clock} />
          <Link
            data-testid="contact-change-resend"
            component="button"
            type="button"
            onClick={onResend}
            disabled={resending || timer.waiting}
            underline="hover"
            variant="body2"
          >
            {resending ? labels.sending : timer.resendText(labels.resend)}
          </Link>
        </Stack>
        <Stack direction="row" spacing={1}>
          <DuncitButton
            data-testid="contact-change-edit"
            type="button"
            variant="outlined"
            color="inherit"
            onClick={onEditValue}
          >
            {labels.editValue}
          </DuncitButton>
          <DuncitButton
            data-testid="contact-change-verify"
            type="submit"
            variant="contained"
            disabled={busy || !isValid}
          >
            {busy ? labels.verifying : labels.verifyAndSave}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}

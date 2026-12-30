import { useMemo, type ReactNode } from 'react';
import { useController, useForm } from 'react-hook-form';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { buildSignupStepperLabels } from '@duncit/utils';
import { makeContactOtpSchema, type ContactOtpValues } from '@duncit/forms/schemas';

import { FieldErrorText } from '@/components/Field';
import { OtpExpiry } from '@/components/OtpExpiry';
import { OtpResendLink } from '@/components/OtpResendLink';
import type { OtpTimerView } from '@/hooks/useOtpTimer';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import { CODE_LENGTH, OtpBoxes } from './OtpBoxes';

interface Props {
  title: string;
  body: string;
  timer: OtpTimerView;
  /** Echoed back only while no transport can carry a real code. */
  testCode: string | null;
  /** Why the last code, or the account behind it, was refused. */
  error: string | null;
  /** The code is being checked, or the account made. */
  busy: boolean;
  resending: boolean;
  onResend: () => void;
  onComplete: (code: string) => void;
  /** The ways out: another number, the password instead. */
  children?: ReactNode;
}

/**
 * A code step: six boxes that submit themselves on the sixth digit, how long the
 * code lasts, and when another may be asked for. Login and signup share it.
 */
export function CodeEntry({
  title,
  body,
  timer,
  testCode,
  error,
  busy,
  resending,
  onResend,
  onComplete,
  children,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const labels = buildSignupStepperLabels(t);
  const schema = useMemo(() => makeContactOtpSchema(t), [t]);
  const { control, handleSubmit } = useForm<ContactOtpValues, unknown, ContactOtpValues>({
    defaultValues: { otp: '' },
    resolver: formResolver<ContactOtpValues>(schema),
  });
  const { field, fieldState } = useController({ control, name: 'otp' });
  const submit = handleSubmit((values) => onComplete(values.otp));

  const change = (digits: string) => {
    field.onChange(digits);
    if (digits.length === CODE_LENGTH && !busy) submit();
  };
  const shown = fieldState.error?.message ?? error;

  return (
    <YStack testID="code-entry" gap={12}>
      <Text role="heading" fontSize={18} fontWeight="700" color="$color">
        {title}
      </Text>
      <Text fontSize={14} color="$muted">
        {body}
      </Text>
      {testCode ? (
        <Text testID="code-test" fontSize={13} fontWeight="600" color="$color">
          {labels.testCode(testCode)}
        </Text>
      ) : null}
      <OtpBoxes
        value={field.value}
        onChange={change}
        label={t('mweb.quickAuth.codeLabel')}
        hasError={Boolean(shown)}
      />
      {shown ? <FieldErrorText testID="code-error">{shown}</FieldErrorText> : null}
      {busy ? (
        <XStack testID="code-busy" alignItems="center" gap={8} aria-busy>
          <Spinner size="small" color="$primary" />
          <Text fontSize={13} color="$muted">
            {labels.verifying}
          </Text>
        </XStack>
      ) : null}
      <XStack justifyContent="space-between" alignItems="center" gap={12}>
        <OtpExpiry clock={timer.clock} />
        <OtpResendLink
          testID="code-resend"
          timer={timer}
          label={labels.resend}
          busyLabel={labels.sending}
          busy={resending}
          onResend={onResend}
        />
      </XStack>
      {children}
    </YStack>
  );
}

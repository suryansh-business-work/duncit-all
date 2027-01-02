import { formResolver } from '../../utils/form-resolver';
import { useForm } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import type { PasswordRecoveryLabels } from '@duncit/utils';

import { FormTextField } from '@/components/FormTextField';
import { OtpExpiry } from '@/components/OtpExpiry';
import { OtpResendLink } from '@/components/OtpResendLink';
import { PrimaryButton } from '@/components/PrimaryButton';
import {
  recoveryCodeSchema,
  type RecoveryCodeValues,
} from '@/forms/password-recovery/password-recovery.types';
import type { OtpTimerView } from '@/hooks/useOtpTimer';

interface Props {
  labels: PasswordRecoveryLabels;
  /** Where the code went, named back to the person who asked for it. */
  destination: string;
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

/**
 * Step two: the code. Tamagui twin of mWeb's <RecoveryCodeStep/>.
 *
 * Its own step rather than a box beside the new password, so a wrong code is
 * reported before anybody has typed a password twice.
 */
export function RecoveryCodeStep({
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
    resolver: formResolver<RecoveryCodeValues>(recoveryCodeSchema),
    mode: 'onChange',
  });

  const submit = handleSubmit((values) => onVerify(values.otp));

  return (
    <YStack gap={16}>
      <Text fontSize={14} color="$muted">
        {labels.codeSubtitle(destination)}
      </Text>
      {testCode ? (
        <Text fontSize={13} fontWeight="600" color="$color" testID="recovery-test-code">
          {labels.testCode(testCode)}
        </Text>
      ) : null}
      <FormTextField
        control={control}
        name="otp"
        label={labels.codeLabel}
        keyboardType="number-pad"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        digitsOnly
        maxLength={6}
        required
      />
      <Text fontSize={12} color="$muted">
        {labels.codeExpiry(expiresInMinutes)}
      </Text>
      <OtpExpiry clock={timer.clock} />
      <PrimaryButton
        testID="recovery-verify-code"
        label={busy ? labels.verifying : labels.verify}
        loading={busy}
        disabled={busy || !isValid}
        onPress={submit}
      />
      <XStack gap={4} justifyContent="center" alignItems="center">
        <Text fontSize={14} color="$muted">
          {labels.didntGetIt}
        </Text>
        <OtpResendLink
          testID="recovery-resend"
          timer={timer}
          label={labels.resend}
          busyLabel={labels.resending}
          busy={resending}
          onResend={onResend}
        />
      </XStack>
    </YStack>
  );
}

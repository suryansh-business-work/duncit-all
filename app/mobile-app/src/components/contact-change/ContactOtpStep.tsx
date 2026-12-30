import { formResolver } from '../../utils/form-resolver';
import { useForm } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import type { ContactChangeLabels } from '@duncit/utils';

import { FormTextField } from '@/components/FormTextField';
import { OtpExpiry } from '@/components/OtpExpiry';
import { OtpResendLink } from '@/components/OtpResendLink';
import { PrimaryButton } from '@/components/PrimaryButton';
import {
  contactOtpSchema,
  type ContactOtpValues,
} from '@/forms/contact-change/contact-change.types';
import type { OtpTimerView } from '@/hooks/useOtpTimer';
import { PRESS_STYLE } from '@duncit/buttons-native';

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

/**
 * Step two: the code that proves the value typed in step one. Tamagui twin of
 * mWeb's <ContactOtpStep/>.
 *
 * "Change this" goes back rather than closing, because the commonest reason a
 * code never arrives is that the number was wrong — and a sheet that can only
 * be abandoned makes the person start the whole thing again.
 */
export function ContactOtpStep({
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
    resolver: formResolver<ContactOtpValues>(contactOtpSchema),
    mode: 'onChange',
  });

  const submit = handleSubmit((values) => onVerify(values.otp));

  return (
    <YStack gap={12}>
      <Text fontSize={14} color="$muted">
        {labels.codeSentTo(sentTo)}
      </Text>
      {testCode ? (
        <Text fontSize={13} fontWeight="600" color="$color" testID="contact-change-test-code">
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
      <XStack justifyContent="space-between" alignItems="center">
        <OtpExpiry clock={timer.clock} />
        <OtpResendLink
          testID="contact-change-resend"
          timer={timer}
          label={labels.resend}
          busyLabel={labels.sending}
          busy={resending}
          onResend={onResend}
        />
      </XStack>
      <XStack gap={12}>
        <YStack flex={1}>
          <XStack
            testID="contact-change-edit"
            role="button"
            aria-label={labels.editValue}
            tabIndex={0}
            onPress={onEditValue}
            height={52}
            alignItems="center"
            justifyContent="center"
            borderRadius={999}
            backgroundColor="$soft"
            pressStyle={PRESS_STYLE.control}
          >
            <Text fontSize={15} fontWeight="600" color="$color">
              {labels.editValue}
            </Text>
          </XStack>
        </YStack>
        <YStack flex={1}>
          <PrimaryButton
            testID="contact-change-verify"
            label={busy ? labels.verifying : labels.verifyAndSave}
            loading={busy}
            disabled={busy || !isValid}
            onPress={submit}
          />
        </YStack>
      </XStack>
    </YStack>
  );
}

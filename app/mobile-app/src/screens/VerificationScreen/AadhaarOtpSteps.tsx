import type { ReactNode } from 'react';
import type { Control } from 'react-hook-form';
import {
  otpStepCopy,
  type DocumentNumberValues,
  type OtpStepProps,
  type OtpValues,
} from '@duncit/verification';
import { Text, XStack, YStack } from 'tamagui';

import { spacing } from '@duncit/auth-tokens';
import { FormTextField } from '@/components/FormTextField';
import { useTranslation } from '@/hooks/useTranslation';

import { KycPill } from './KycPill';

interface OtpStepViewProps extends OtpStepProps {
  control: Control<OtpValues>;
  /** A line under the "sent to" status, such as the test code. */
  note?: ReactNode;
}

interface NumberStepProps {
  control: Control<DocumentNumberValues>;
  busy: boolean;
  onSubmit: () => void;
  /** The "Upload Aadhaar card instead" switch. */
  footer: ReactNode;
}

/** Step 1: the Aadhaar number, then Send OTP — mWeb's AadhaarNumberStep in Tamagui. */
export function AadhaarNumberStep({ control, busy, onSubmit, footer }: Readonly<NumberStepProps>) {
  const { t } = useTranslation();
  return (
    <YStack gap={12} testID="verification-aadhaar-otp-number-step">
      <Text fontSize={12} color="$muted">
        {t('verification.aadhaarOtpNote')}
      </Text>
      <FormTextField
        control={control}
        name="value"
        label={t('verification.aadhaarNumber')}
        placeholder={t('verification.aadhaarPlaceholder')}
        keyboardType="number-pad"
        required
      />
      <XStack>
        <KycPill
          testID="verification-aadhaar-send-otp"
          label={busy ? t('verification.sendingOtp') : t('verification.sendOtp')}
          busy={busy}
          onPress={onSubmit}
        />
      </XStack>
      {footer}
    </YStack>
  );
}

/** Step 2: the six-digit OTP, then Verify — or back to the first step. */
export function AadhaarOtpStep(props: Readonly<OtpStepViewProps>) {
  const { control, busy, sentTo, onSubmit, onChangeNumber, note } = props;
  const { testIdPrefix, sentKey, backKey } = otpStepCopy(props);
  const { t } = useTranslation();
  return (
    <YStack gap={12} testID={`${testIdPrefix}-otp-step`}>
      <Text testID={`${testIdPrefix}-otp-sent`} role="status" fontSize={14} color="$color">
        {t(sentKey)} {sentTo}
      </Text>
      {note}
      <FormTextField
        control={control}
        name="otp"
        label={t('verification.otpLabel')}
        placeholder={t('verification.otpPlaceholder')}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={6}
        required
      />
      <XStack gap={spacing.sm} flexWrap="wrap">
        <KycPill
          testID={`${testIdPrefix}-verify-otp`}
          label={busy ? t('verification.verifyingOtp') : t('verification.verifyOtp')}
          busy={busy}
          onPress={onSubmit}
        />
        <KycPill
          testID={`${testIdPrefix}-change-number`}
          label={t(backKey)}
          disabled={busy}
          onPress={onChangeNumber}
        />
      </XStack>
    </YStack>
  );
}

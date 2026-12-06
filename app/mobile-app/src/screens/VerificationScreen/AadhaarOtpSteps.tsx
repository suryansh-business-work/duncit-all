import type { ReactNode } from 'react';
import type { Control } from 'react-hook-form';
import type { DocumentNumberValues, OtpValues } from '@duncit/verification';
import { Text, XStack, YStack } from 'tamagui';

import { FormTextField } from '@/components/FormTextField';
import { useTranslation } from '@/hooks/useTranslation';

import { KycPill } from './KycPill';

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

interface OtpStepProps {
  control: Control<OtpValues>;
  busy: boolean;
  /** The Aadhaar the OTP went to, as XXXX XXXX 1234. */
  sentTo: string;
  onSubmit: () => void;
  onChangeNumber: () => void;
}

/** Step 2: the six-digit OTP, then Verify — or back to the number. */
export function AadhaarOtpStep({
  control,
  busy,
  sentTo,
  onSubmit,
  onChangeNumber,
}: Readonly<OtpStepProps>) {
  const { t } = useTranslation();
  return (
    <YStack gap={12} testID="verification-aadhaar-otp-step">
      <Text testID="verification-aadhaar-otp-sent" role="status" fontSize={14} color="$color">
        {t('verification.otpSent')} {sentTo}
      </Text>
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
      <XStack gap={10} flexWrap="wrap">
        <KycPill
          testID="verification-aadhaar-verify-otp"
          label={busy ? t('verification.verifyingOtp') : t('verification.verifyOtp')}
          busy={busy}
          onPress={onSubmit}
        />
        <KycPill
          testID="verification-aadhaar-change-number"
          label={t('verification.changeNumber')}
          disabled={busy}
          onPress={onChangeNumber}
        />
      </XStack>
    </YStack>
  );
}

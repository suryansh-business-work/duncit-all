import type { Translate } from '@/i18n/fallback';
import { useState } from 'react';
import { Text, YStack } from 'tamagui';

import { OtpExpiry } from '@/components/OtpExpiry';
import { OtpResendLink } from '@/components/OtpResendLink';
import { PrimaryButton } from '@/components/PrimaryButton';
import {
  CurrentPasswordForm,
  NewPasswordForm,
  type CurrentPasswordValues,
  type NewPasswordValues,
} from '@/forms/change-password';
import {
  MobileChangePasswordWithOtpDocument,
  MobileRequestPasswordChangeOtpDocument,
} from '@/graphql/account';
import { graphqlRequest } from '@/services/graphql.client';
import { SecuritySheet } from './SecuritySheet';
import { useOtpTimer } from '@/hooks/useOtpTimer';
import { useTranslation } from '@/hooks/useTranslation';

export interface ChangePasswordDialogProps {
  open: boolean;
  /** Whether the account already HAS a password — see the section's note. */
  hasPassword: boolean;
  onClose: () => void;
  onChanged: () => void;
}

interface RequestStepProps {
  hasPassword: boolean;
  loading: boolean;
  errorMessage: string | null;
  onSubmit: (values: CurrentPasswordValues) => Promise<void>;
  onSendCode: () => void;
}

const errMsg = (e: unknown, t: Translate) =>
  e instanceof Error ? e.message : t('mweb.account.somethingWentWrong');

/**
 * Step one, in the two shapes it takes.
 *
 * An account with a password proves it here. A Google-signup account has none
 * to prove, so the only thing left to ask for is the code itself.
 */
function RequestStep({
  hasPassword,
  loading,
  errorMessage,
  onSubmit,
  onSendCode,
}: Readonly<RequestStepProps>) {
  const { t } = useTranslation();

  if (hasPassword) {
    return (
      <YStack gap={12}>
        <Text fontSize={13.5} color="$muted">
          {t('mweb.changePassword.currentPasswordStepHint')}
        </Text>
        <CurrentPasswordForm loading={loading} errorMessage={errorMessage} onSubmit={onSubmit} />
      </YStack>
    );
  }

  return (
    <YStack gap={12}>
      <Text fontSize={13.5} color="$muted">
        {t('mweb.changePassword.createStepHint')}
      </Text>
      {errorMessage ? (
        <Text fontSize={14} color="$danger" testID="create-password-error" role="alert">
          {errorMessage}
        </Text>
      ) : null}
      <PrimaryButton
        testID="change-password-send-code"
        label={t('mweb.account.sendCode')}
        loading={loading}
        onPress={onSendCode}
      />
    </YStack>
  );
}

/** Two-step password sheet (Tamagui) — RN twin of mWeb's dialog: prove the
 * current password (or, with none, just ask for the code) → OTP + new password. */
export function ChangePasswordDialog({
  open,
  hasPassword,
  onClose,
  onChanged,
}: Readonly<ChangePasswordDialogProps>) {
  const { t } = useTranslation();
  const [step, setStep] = useState<1 | 2>(1);
  const [currentPassword, setCurrentPassword] = useState('');
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useOtpTimer();
  const [loading, setLoading] = useState(false);

  const close = () => {
    setStep(1);
    setCurrentPassword('');
    setInfo(null);
    setError(null);
    setLoading(false);
    onClose();
  };

  // An empty password means there is none to send: the server reads that as the
  // create path rather than a wrong current password.
  const sendOtp = async (password: string) => {
    setLoading(true);
    setError(null);
    try {
      const input = password ? { current_password: password } : {};
      const res = await graphqlRequest(
        MobileRequestPasswordChangeOtpDocument,
        { input },
        { auth: true },
      );
      timer.sent(res.requestPasswordChangeOtp);
      setCurrentPassword(password);
      setStep(2);
      setInfo(t('mweb.changePassword.otpSentToYourEmail'));
    } finally {
      setLoading(false);
    }
  };

  const send = (password: string) =>
    sendOtp(password).catch((e) => {
      // "Too soon": the code already emailed still works, so its box opens all the same.
      if (timer.refused(e)) {
        setCurrentPassword(password);
        setStep(2);
      }
      setError(errMsg(e, t));
    });

  const handleChange = async (values: NewPasswordValues) => {
    if (values.new_password === currentPassword) {
      setError(t('mweb.changePassword.mustDifferFromCurrent'));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await graphqlRequest(
        MobileChangePasswordWithOtpDocument,
        { input: { otp: values.otp, new_password: values.new_password } },
        { auth: true },
      );
      onChanged();
      close();
    } catch (e) {
      setError(errMsg(e, t));
    } finally {
      setLoading(false);
    }
  };

  const title = hasPassword ? t('mweb.account.changePassword') : t('mweb.account.createPassword');

  return (
    <SecuritySheet open={open} title={title} testID="change-password-dialog" onClose={close}>
      {step === 1 ? (
        <RequestStep
          hasPassword={hasPassword}
          loading={loading}
          errorMessage={error}
          onSubmit={(values) => send(values.current_password)}
          onSendCode={() => send('')}
        />
      ) : (
        <YStack gap={12}>
          <Text fontSize={13.5} color="$accent" testID="change-password-info" role="status">
            {info}
          </Text>
          <NewPasswordForm loading={loading} errorMessage={error} onSubmit={handleChange} />
          <OtpExpiry clock={timer.clock} />
          <OtpResendLink
            testID="change-password-resend"
            timer={timer}
            label={t('mweb.account.resendOtp')}
            busyLabel={t('mweb.account.resendOtp')}
            busy={loading}
            onResend={() => send(currentPassword)}
          />
        </YStack>
      )}
    </SecuritySheet>
  );
}

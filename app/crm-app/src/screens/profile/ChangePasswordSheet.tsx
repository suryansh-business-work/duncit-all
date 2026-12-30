import { useState } from 'react';
import { Text } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { OtpExpiry } from '@/components/OtpExpiry';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import {
  CurrentPasswordForm,
  NewPasswordForm,
  type NewPasswordValues,
} from '@/forms/change-password';
import {
  CrmAppChangePasswordWithOtpDocument,
  CrmAppRequestPasswordChangeOtpDocument,
} from '@/graphql/profile';
import { useOtpTimer } from '@/hooks/useOtpTimer';
import { useTranslation } from '@/hooks/useTranslation';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';
import { errorMessage } from '@/utils/errors';

interface Props {
  /** False for an account created through Google: it has none to prove. */
  hasPassword: boolean;
  onClose: () => void;
  onChanged: () => void;
}

const SCOPE = 'crm-app/ChangePasswordSheet';

/**
 * Change (or, with none yet, create) the password: prove the current one, a
 * code is emailed, then the code and the new password — the two steps the
 * portal, mWeb and the member app take.
 */
export function ChangePasswordSheet({ hasPassword, onClose, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const [step, setStep] = useState<1 | 2>(1);
  const [current, setCurrent] = useState('');
  const timer = useOtpTimer();
  const [sending, setSending] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // No password at all is the create path: the server reads "none sent" as an
  // account that has no password, never as a wrong one.
  const sendCode = async (password: string) => {
    setError(null);
    setCodeSent(false);
    setSending(true);
    try {
      const res = await gqlRequest(CrmAppRequestPasswordChangeOtpDocument, {
        input: password ? { current_password: password } : {},
      });
      timer.sent(res.requestPasswordChangeOtp);
      setCurrent(password);
      setStep(2);
      setCodeSent(true);
    } catch (err) {
      haptics.error();
      // "Too soon": the code already emailed still works, so its box opens all the same.
      if (timer.refused(err)) {
        setCurrent(password);
        setStep(2);
      }
      setError(errorMessage(err, t('shell.profile.genericError')));
    } finally {
      setSending(false);
    }
  };

  const change = async ({ otp, new_password }: NewPasswordValues) => {
    setCodeSent(false);
    setError(null);
    if (new_password === current) {
      setError(t('shell.profile.security.mustDiffer'));
      return;
    }
    try {
      await gqlRequest(CrmAppChangePasswordWithOtpDocument, { input: { otp, new_password } });
    } catch (err) {
      haptics.error();
      setError(errorMessage(err, t('shell.profile.genericError')));
      return;
    }
    haptics.success();
    onChanged();
  };

  const send = (password: string) => fireAndForget(sendCode(password), logs.crmApp, SCOPE, 'send');

  return (
    <TabSheet
      open
      title={
        hasPassword
          ? t('shell.profile.security.changePassword')
          : t('shell.profile.security.createPassword')
      }
      onClose={onClose}
      testID="change-password"
    >
      {codeSent ? (
        <StatusBox
          tone="success"
          message={t('shell.profile.security.codeSent')}
          testID="change-password-notice"
        />
      ) : null}
      {step === 1 ? (
        <Text color="$muted">
          {hasPassword
            ? t('shell.profile.security.currentStepHint')
            : t('shell.profile.security.createStepHint')}
        </Text>
      ) : null}
      {step === 1 && hasPassword ? (
        <CurrentPasswordForm
          onSubmit={({ current_password }) => sendCode(current_password)}
          error={error}
        />
      ) : null}
      {step === 1 && !hasPassword ? (
        <>
          <DuncitButton
            label={t('shell.profile.security.sendCode')}
            onPress={() => send('')}
            loading={sending}
            fullWidth
            testID="change-password-send-code"
          />
          {error ? (
            <Text color="$danger" role="alert" testID="change-password-error">
              {error}
            </Text>
          ) : null}
        </>
      ) : null}
      {step === 2 ? (
        <>
          <NewPasswordForm onSubmit={change} error={error} />
          <OtpExpiry clock={timer.clock} />
          <Text color="$muted" textAlign="center">
            {t('shell.profile.security.noCode')}
          </Text>
          <DuncitButton
            label={timer.resendText(t('shell.profile.security.resendCode'))}
            onPress={() => send(current)}
            variant="ghost"
            loading={sending}
            disabled={timer.waiting}
            fullWidth
            testID="change-password-resend"
          />
        </>
      ) : null}
    </TabSheet>
  );
}

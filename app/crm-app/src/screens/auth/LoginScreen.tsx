import { useState } from 'react';

import { LoginForm, type LoginFormValues } from '@/forms/login';
import { useOtpTimer } from '@/hooks/useOtpTimer';
import { useTranslation } from '@/hooks/useTranslation';
import { NoCrmAccessError, useAuthStore } from '@/stores/auth.store';
import { useWorkspaceStore } from '@/stores/workspace.store';
import { errorMessage } from '@/utils/errors';
import { AuthAlert } from './AuthAlert';
import { AuthLayout } from './AuthLayout';
import { DemoLink, DemoNotice } from './DemoWorkspace';
import { OtpLoginPanel } from './OtpLoginPanel';

/** Sign in as on the CRM portal's login card: e-mail and password, or an emailed code. */
export function LoginScreen() {
  const { t } = useTranslation();
  const signIn = useAuthStore((s) => s.signIn);
  const requestLoginCode = useAuthStore((s) => s.requestLoginCode);
  const signInWithCode = useAuthStore((s) => s.signInWithCode);
  const demo = useWorkspaceStore((s) => s.demo) !== null;
  const [error, setError] = useState<string | null>(null);
  const timer = useOtpTimer();
  const [otpError, setOtpError] = useState<string | null>(null);

  const word = (err: unknown) =>
    err instanceof NoCrmAccessError
      ? t('crmApp.login.noAccess')
      : errorMessage(err, t('crmApp.login.failed'));

  const submit = async ({ email, password }: LoginFormValues) => {
    setError(null);
    try {
      await signIn(email.trim(), password);
    } catch (err) {
      setError(word(err));
    }
  };

  const requestCode = async (email: string) => {
    setOtpError(null);
    try {
      timer.sent(await requestLoginCode(email));
      return true;
    } catch (err) {
      setOtpError(word(err));
      // "Too soon" means a code is already out, so its box opens.
      return timer.refused(err);
    }
  };

  const submitCode = async (email: string, code: string) => {
    setOtpError(null);
    try {
      await signInWithCode(email, code);
    } catch (err) {
      setOtpError(word(err));
    }
  };

  return (
    <AuthLayout title={t('session.login.heading')}>
      {demo ? <DemoNotice /> : null}
      {error ? <AuthAlert message={error} testID="login-error" /> : null}
      {/* A form of its own on each side: nothing typed for one workspace is left in the other. */}
      <LoginForm key={demo ? 'demo' : 'live'} onSubmit={submit} />
      {/* The demo workspace sends no mail, so it takes a password only. */}
      {demo ? null : (
        <>
          <OtpLoginPanel
            timer={timer}
            onRequestCode={requestCode}
            onSubmitCode={submitCode}
            error={otpError}
          />
          <DemoLink />
        </>
      )}
    </AuthLayout>
  );
}

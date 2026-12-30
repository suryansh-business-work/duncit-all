import { useCallback, useState } from 'react';
import {
  recoveryLookup,
  type ContactDraft,
  type PasswordRecoveryChannel,
  type RecoveryHandoff,
} from '@duncit/utils';

import { useCodeRequest, type CodeRequestOutcome } from '@/hooks/useCodeRequest';
import { loginWithOtp, requestLoginOtp } from '@/services/auth.service';

/**
 * Continue with OTP: the shared send-a-code half out of `useCodeRequest`, plus
 * the one step only sign-in has — a correct code flips the auth gate through
 * `onAuthed`, so the flow ends at the code step. Twin of mWeb's
 * src/pages/login-page/useOtpLogin.ts (rule 27).
 */
export function useOtpLogin(
  onAuthed: (token: string, surveyCompleted: boolean) => void,
  fallbackMessage: string,
  /** The channel and boxes the step before this one already holds. */
  initial: Readonly<RecoveryHandoff>,
) {
  const [verifying, setVerifying] = useState(false);

  const send = useCallback(
    async (
      channel: PasswordRecoveryChannel,
      draft: Readonly<ContactDraft>,
    ): Promise<CodeRequestOutcome> => requestLoginOtp(recoveryLookup(channel, draft)),
    [],
  );

  const flow = useCodeRequest(send, fallbackMessage, initial);
  const { state, fail } = flow;

  const submitCode = useCallback(
    async (otp: string) => {
      setVerifying(true);
      try {
        const result = await loginWithOtp(recoveryLookup(state.channel, state.draft), otp);
        onAuthed(result.token, result.surveyCompleted);
      } catch (e) {
        fail(e);
      } finally {
        setVerifying(false);
      }
    },
    [fail, onAuthed, state.channel, state.draft],
  );

  return {
    state,
    error: flow.error,
    notFound: flow.notFound,
    notSent: flow.notSent,
    testCode: flow.testCode,
    timer: flow.timer,
    busy: { requesting: flow.requesting, verifying },
    sendCode: flow.sendCode,
    submitCode,
  };
}

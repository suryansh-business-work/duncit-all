import { useMutation } from '@apollo/client/react';
import { useOtpTimer } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';

import { REQUEST_LOGIN_OTP, type LoginChannel } from '../../../graphql/account';
import { useStoreT } from '../../../i18n';
import { contactInput } from './otp-sign-in.types';

/** Asking was refused only because a code is already out: it still works, so its box may open. */
export class CodeAlreadyOut extends Error {}

/** Asking for a sign-in code, the first time and again, with the clocks that say when it may be. */
export function useLoginCode() {
  const { t } = useStoreT();
  const timer = useOtpTimer();
  const [requestOtp, { loading }] = useMutation(REQUEST_LOGIN_OTP);

  /** Resolves the test code (null when one was really sent); throws the reason when none went out. */
  const send = async (channel: LoginChannel, contact: string): Promise<string | null> => {
    const { data } = await requestOtp({ variables: { input: contactInput(channel, contact) } }).catch((err: unknown) => {
      const reason = parseApiError(err, t('ecommStore.auth.failed'));
      throw timer.refused(err) ? new CodeAlreadyOut(reason) : new Error(reason);
    });
    const result = data?.requestLoginOtp;
    if (!result?.registered) throw new Error(t('ecommStore.auth.notRegistered'));
    if (!result.sent) throw new Error(t('ecommStore.auth.codeNotSent'));
    timer.sent(result);
    return result.test_code;
  };

  return { send, sending: loading, timer };
}

export type LoginCode = ReturnType<typeof useLoginCode>;

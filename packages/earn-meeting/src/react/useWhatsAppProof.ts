import { useCallback, useEffect, useState } from 'react';
import { otpRetryAfterSeconds } from '@duncit/utils';
import { errorText } from '../api';
import type { BookingCopy } from '../copy';
import { useProofTimer } from './useProofTimer';
import { requestWhatsAppCode, verifyWhatsAppCode } from '../verification';

interface SendState {
  sending: boolean;
  error: string | null;
  testCode: string | null;
}

/**
 * The WhatsApp proof, asked only when the visitor also creates their account:
 * the same signup code the apps' signup sends. It goes out as soon as the step
 * opens (and again on `send`); a number or email already registered is refused
 * here, before any code is typed.
 */
export function useWhatsAppProof(graphqlUrl: string, phoneExtension: string, phoneNumber: string, email: string, copy: BookingCopy, onVerified: (whatsappToken: string) => void) {
  const [state, setState] = useState<SendState>({ sending: true, error: null, testCode: null });

  const timer = useProofTimer(copy);
  const { sent, refused } = timer;

  const send = useCallback(() => {
    setState({ sending: true, error: null, testCode: null });
    requestWhatsAppCode(graphqlUrl, { phone_extension: phoneExtension, phone_number: phoneNumber }, email, copy.genericError)
      .then((answer) => {
        sent(answer);
        setState({ sending: false, error: null, testCode: answer.dev_otp });
      })
      .catch((error: unknown) => {
        refused(error);
        // "Too soon" means a code went to this number moments ago: show its box, not a dead end.
        const alreadySent = otpRetryAfterSeconds(error) !== null;
        setState({ sending: false, error: alreadySent ? null : errorText(error, copy.genericError), testCode: null });
      });
  }, [graphqlUrl, phoneExtension, phoneNumber, email, copy.genericError, sent, refused]);

  useEffect(send, [send]);

  const verify = async (otp: string) => {
    onVerified(await verifyWhatsAppCode(graphqlUrl, { phone_extension: phoneExtension, phone_number: phoneNumber }, otp, copy.genericError));
  };

  return { ...state, timer, send, verify, destination: `${phoneExtension} ${phoneNumber}` };
}

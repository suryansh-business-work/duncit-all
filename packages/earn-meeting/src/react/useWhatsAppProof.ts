import { useCallback, useEffect, useState } from 'react';
import { errorText } from '../api';
import type { BookingCopy } from '../copy';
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

  const send = useCallback(() => {
    setState({ sending: true, error: null, testCode: null });
    requestWhatsAppCode(graphqlUrl, { phone_extension: phoneExtension, phone_number: phoneNumber }, email, copy.genericError)
      .then((testCode) => setState({ sending: false, error: null, testCode }))
      .catch((error: unknown) => setState({ sending: false, error: errorText(error, copy.genericError), testCode: null }));
  }, [graphqlUrl, phoneExtension, phoneNumber, email, copy.genericError]);

  useEffect(send, [send]);

  const verify = async (otp: string) => {
    onVerified(await verifyWhatsAppCode(graphqlUrl, { phone_extension: phoneExtension, phone_number: phoneNumber }, otp, copy.genericError));
  };

  return { ...state, send, verify, destination: `${phoneExtension} ${phoneNumber}` };
}

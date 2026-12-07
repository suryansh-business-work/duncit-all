import { useCallback, useEffect, useState } from 'react';
import { errorText, gqlRequest, REQUEST_WHATSAPP_OTP, VERIFY_WHATSAPP_OTP, type BookingCopy } from '@duncit/earn-meeting';
import { LoadState } from '../LoadState';
import { CodeEntry } from './CodeEntry';

interface Props {
  graphqlUrl: string;
  phoneExtension: string;
  phoneNumber: string;
  email: string;
  copy: BookingCopy;
  onVerified: (whatsappToken: string) => void;
}

interface SendState {
  sending: boolean;
  error: string | null;
  testCode: string | null;
}

/**
 * The WhatsApp proof, asked only when the visitor also creates their account:
 * the same signup code the apps' signup sends. It goes out as soon as this
 * step opens; a number or email already registered is refused here, before
 * any code is typed.
 */
export function WhatsAppStep({ graphqlUrl, phoneExtension, phoneNumber, email, copy, onVerified }: Readonly<Props>) {
  const [state, setState] = useState<SendState>({ sending: true, error: null, testCode: null });

  const send = useCallback(() => {
    setState({ sending: true, error: null, testCode: null });
    gqlRequest<{ requestSignupWhatsAppOtp: { dev_otp: string | null } }>(
      graphqlUrl,
      REQUEST_WHATSAPP_OTP,
      { phone_extension: phoneExtension, phone_number: phoneNumber, email },
      copy.genericError,
    )
      .then((data) => setState({ sending: false, error: null, testCode: data.requestSignupWhatsAppOtp.dev_otp }))
      .catch((error: unknown) => setState({ sending: false, error: errorText(error, copy.genericError), testCode: null }));
  }, [graphqlUrl, phoneExtension, phoneNumber, email, copy.genericError]);

  useEffect(send, [send]);

  if (state.sending || state.error) {
    return <LoadState loading={state.sending} error={state.error} onRetry={send} loadingLabel={copy.sending} retryLabel={copy.retry} />;
  }

  const verify = async (otp: string) => {
    const phone = { phone_extension: phoneExtension, phone_number: phoneNumber };
    const data = await gqlRequest<{ verifySignupWhatsAppOtp: { whatsapp_token: string } }>(graphqlUrl, VERIFY_WHATSAPP_OTP, { ...phone, otp }, copy.genericError);
    onVerified(data.verifySignupWhatsAppOtp.whatsapp_token);
  };

  return <CodeEntry copy={copy} destination={`${phoneExtension} ${phoneNumber}`} testCode={state.testCode} onVerify={verify} onResend={send} />;
}

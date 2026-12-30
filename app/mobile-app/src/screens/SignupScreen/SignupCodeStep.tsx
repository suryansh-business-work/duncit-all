import { useEffect, useState } from 'react';

import { CodeEntry, SendingCode } from '@/components/auth-code';
import { AuthLink } from '@/components/auth-link';
import { useOtpTimer } from '@/hooks/useOtpTimer';
import { useTranslation } from '@/hooks/useTranslation';
import {
  requestSignupWhatsAppOtp,
  verifySignupWhatsAppOtp,
  type ContactLookup,
} from '@/services/auth.service';
import { contactLabel } from '@/utils/contact-lookup';
import { toErrorMessage } from '@/utils/errors';

interface Props {
  contact: ContactLookup;
  /** True while the proof is being spent on the account. */
  creating: boolean;
  /** Why the account the proof was spent on was refused. */
  refusal: string | null;
  /** The proof of the number, on its way to the account. */
  onVerified: (whatsappToken: string) => void;
  onEdit: () => void;
}

/**
 * The WhatsApp code that ends a signup by number. Both calls are public: there
 * is no account yet, and leaving this step leaves nothing behind.
 */
export function SignupCodeStep({
  contact,
  creating,
  refusal,
  onVerified,
  onEdit,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const timer = useOtpTimer();
  const [error, setError] = useState<string | null>(null);
  const [testCode, setTestCode] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [proving, setProving] = useState(false);
  const destination = contactLabel(contact);

  const send = async () => {
    setError(null);
    setSending(true);
    try {
      const answer = await requestSignupWhatsAppOtp(contact.phoneExtension, contact.phoneNumber);
      timer.sent(answer.answer);
      setTestCode(answer.testCode);
      setSent(true);
    } catch (e) {
      timer.refused(e);
      setError(toErrorMessage(e, t('mweb.auth.somethingWentWrong')));
    } finally {
      setSending(false);
    }
  };

  // The number was typed a moment ago, so the code goes out by itself.
  useEffect(() => {
    send();
    // Once per mount — the number cannot change while this step is showing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const prove = async (code: string) => {
    setError(null);
    setProving(true);
    try {
      onVerified(await verifySignupWhatsAppOtp(contact.phoneExtension, contact.phoneNumber, code));
    } catch (e) {
      setError(toErrorMessage(e, t('mweb.auth.somethingWentWrong')));
    } finally {
      setProving(false);
    }
  };

  if (!sent && !error) return <SendingCode destination={destination} channel="PHONE" />;

  return (
    <CodeEntry
      title={t('mweb.quickAuth.whatsappCodeSent')}
      body={t('mweb.quickAuth.codeSignupBody', { vars: { destination } })}
      timer={timer}
      testCode={testCode}
      error={error ?? refusal}
      busy={proving || creating}
      resending={sending}
      onResend={() => {
        send();
      }}
      onComplete={(code) => {
        prove(code);
      }}
    >
      <AuthLink
        testID="signup-edit-number"
        label={`${t('mweb.quickAuth.wrongNumber')} ${t('mweb.quickAuth.edit')}`}
        onPress={onEdit}
      />
    </CodeEntry>
  );
}

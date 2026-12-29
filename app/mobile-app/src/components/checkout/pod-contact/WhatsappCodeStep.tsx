import { useCallback, useEffect, useState } from 'react';

import { CodeEntry } from '@/components/auth-code';
import { AuthLink } from '@/components/auth-link';
import { useNumberVerification } from '@/hooks/useNumberVerification';
import { useOtpTimer } from '@/hooks/useOtpTimer';
import { useTranslation } from '@/hooks/useTranslation';
import { useMeStore } from '@/stores/me.store';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

interface Props {
  destination: string;
  onVerified: () => void;
  onChangeNumber: () => void;
}

/** A code to the WhatsApp number already on the account, sent on arrival. */
export function WhatsappCodeStep({ destination, onVerified, onChangeNumber }: Readonly<Props>) {
  const { t } = useTranslation();
  const reload = useCallback(() => useMeStore.getState().refetch(), []);
  const { busyField, request, confirm } = useNumberVerification(reload);
  const timer = useOtpTimer();
  const [testCode, setTestCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const send = async () => {
    setError(null);
    setSending(true);
    try {
      const answer = await request('WHATSAPP');
      timer.sent(answer);
      setTestCode(answer.test_code ?? null);
    } catch (e) {
      timer.refused(e);
      setError(toErrorMessage(e));
    } finally {
      setSending(false);
    }
  };
  const verify = async (otp: string) => {
    setError(null);
    try {
      await confirm('WHATSAPP', otp);
      onVerified();
    } catch (e) {
      setError(toErrorMessage(e));
    }
  };

  // Once, on arrival; another is asked for with Resend.
  useEffect(() => {
    fireAndForget(send());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- send is stable in effect
  }, []);

  return (
    <CodeEntry
      title={t('mweb.quickAuth.whatsappCodeTitle')}
      body={t('mweb.quickAuth.codeSignupBody', { vars: { destination } })}
      timer={timer}
      testCode={testCode}
      error={error}
      busy={busyField !== null && !sending}
      resending={sending}
      onResend={() => fireAndForget(send())}
      onComplete={(otp) => fireAndForget(verify(otp))}
    >
      <AuthLink
        testID="pod-change-whatsapp"
        label={t('mweb.quickAuth.changeNumber')}
        onPress={onChangeNumber}
      />
    </CodeEntry>
  );
}

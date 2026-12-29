import { useEffect } from 'react';
import { Text, YStack } from 'tamagui';
import { buildOtpLoginLabels } from '@duncit/utils';

import { CodeEntry, SendingCode } from '@/components/auth-code';
import { AuthLink } from '@/components/auth-link';
import { useTranslation } from '@/hooks/useTranslation';
import type { ContactLookup } from '@/services/auth.service';
import { useAuthStore } from '@/stores/auth.store';
import { contactLabel } from '@/utils/contact-lookup';
import { useOtpLogin } from './useOtpLogin';

interface Props {
  contact: ContactLookup;
  onChange: () => void;
  onUsePassword: () => void;
  onSignup: () => void;
}

/**
 * Sign-in with a code, sent as the step opens: on WhatsApp for a number, by mail
 * for an address. The sixth digit signs in.
 */
export function CodeStep({ contact, onChange, onUsePassword, onSignup }: Readonly<Props>) {
  const { t } = useTranslation();
  const labels = buildOtpLoginLabels(t);
  const authenticate = useAuthStore((s) => s.authenticate);
  const draft = {
    email: contact.email,
    extension: contact.phoneExtension,
    number: contact.phoneNumber,
  };
  const otp = useOtpLogin(authenticate, t('mweb.auth.somethingWentWrong'), {
    channel: contact.channel,
    draft,
  });
  const send = () => {
    otp.sendCode(draft);
  };
  // The first code goes out by itself as the step opens.
  useEffect(() => {
    send();
    // Once per mount — the contact cannot change while this step is showing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const byPhone = contact.channel === 'PHONE';
  const destination = contactLabel(contact);
  const changeLabel = byPhone ? t('mweb.quickAuth.changeNumber') : t('mweb.quickAuth.change');
  const usePassword = (
    <AuthLink
      testID="login-use-password"
      label={t('mweb.quickAuth.usePasswordInstead')}
      onPress={onUsePassword}
    />
  );
  const change = <AuthLink testID="login-change" label={changeLabel} onPress={onChange} />;

  if (otp.notFound || otp.notSent) {
    return (
      <YStack testID="login-code-blocked" gap={12}>
        <Text role="alert" fontSize={14} color="$color">
          {otp.notFound ? labels.notFound : labels.notSent}
        </Text>
        {otp.notFound ? (
          <AuthLink
            testID="login-create-account"
            label={t('mweb.quickAuth.createAccount')}
            onPress={onSignup}
          />
        ) : (
          usePassword
        )}
        {change}
      </YStack>
    );
  }

  if (otp.state.step !== 'CODE' && !otp.error) {
    return <SendingCode destination={destination} channel={contact.channel} />;
  }

  return (
    <CodeEntry
      title={byPhone ? t('mweb.quickAuth.whatsappCodeSent') : t('mweb.quickAuth.codeLabel')}
      body={t('mweb.quickAuth.codeLoginBody', { vars: { destination } })}
      timer={otp.timer}
      testCode={otp.testCode}
      error={otp.error}
      busy={otp.busy.verifying}
      resending={otp.busy.requesting}
      onResend={send}
      onComplete={(code) => {
        otp.submitCode(code);
      }}
    >
      {usePassword}
      {change}
    </CodeEntry>
  );
}

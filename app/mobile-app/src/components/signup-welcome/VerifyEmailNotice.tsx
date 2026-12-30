import { useState } from 'react';
import { Text, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';

import { EmailVerificationSection } from '@/components/account/EmailVerificationSection';
import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { useTranslation } from '@/hooks/useTranslation';
import { useMeStore } from '@/stores/me.store';
import { useSignupWelcomeStore } from '@/stores/signup-welcome.store';
import { fireAndForget } from '@/utils/fire-and-forget';

/**
 * A new account made with an email address: it is in, and this asks it to
 * verify the address when it likes. Nothing waits for it.
 */
export function VerifyEmailNotice() {
  const { t } = useTranslation();
  const email = useSignupWelcomeStore((s) => s.verifyEmail);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  if (!email) return null;

  const verified = () => {
    setOpen(false);
    setDone(true);
    fireAndForget(useMeStore.getState().refetch());
  };

  if (done) {
    return (
      <Text testID="verify-email-done" role="status" fontSize={14} color="$success">
        {t('mweb.common.emailVerified')}
      </Text>
    );
  }

  return (
    <YStack
      testID="verify-email-notice"
      gap={8}
      padding={16}
      borderRadius={radii.lg}
      backgroundColor="$infoSoft"
    >
      <Text role="heading" fontSize={15} fontWeight="700" color="$color">
        {t('mweb.quickAuth.verifyNoticeTitle')}
      </Text>
      <Text fontSize={13} color="$color">
        {t('mweb.quickAuth.verifyNoticeBody', { vars: { email } })}
      </Text>
      <DuncitButton
        testID="verify-email-action"
        variant="outline"
        label={t('mweb.quickAuth.verifyNoticeAction')}
        onPress={() => setOpen(true)}
      />
      {open ? (
        <DuncitDialog
          open
          testID="verify-email-dialog"
          title={t('mweb.quickAuth.verifyNoticeTitle')}
          closeLabel={t('mweb.auth.close')}
          onClose={() => setOpen(false)}
        >
          <EmailVerificationSection email={email} verified={false} onVerified={verified} autoSend />
        </DuncitDialog>
      ) : null}
    </YStack>
  );
}

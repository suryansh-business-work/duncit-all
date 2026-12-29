import { Text, YStack } from 'tamagui';

import { EmailVerificationSection } from '@/components/account/EmailVerificationSection';
import { ChangeContactSheet } from '@/components/contact-change/ChangeContactSheet';
import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { useTranslation } from '@/hooks/useTranslation';
import type { PodContactGate } from './usePodContactGate';
import { WhatsappCodeStep } from './WhatsappCodeStep';

/** The one sheet open over the pod checkout: the WhatsApp question, or the
 * step that proves a contact. */
export function PodContactSheet({ gate }: Readonly<{ gate: PodContactGate }>) {
  const { t } = useTranslation();
  const { me, sheet } = gate;
  if (!me || !sheet) return null;
  const whatsapp = [me.whatsapp_extension, me.whatsapp_number].filter(Boolean).join(' ');

  // No address, or no number, to send a code to: the profile's own change flow
  // takes one and proves it.
  if (sheet === 'WHATSAPP_NUMBER' || (sheet === 'EMAIL' && !me.email)) {
    return (
      <ChangeContactSheet
        channel={sheet === 'EMAIL' ? 'EMAIL' : 'WHATSAPP'}
        snapshot={me}
        onClose={gate.close}
        onSaved={gate.verified}
      />
    );
  }

  const titles = {
    ASK: t('mweb.checkout.whatsappAskTitle'),
    WHATSAPP_CODE: t('mweb.checkout.verifyOnWhatsapp'),
    EMAIL: t('mweb.checkout.verifyMyEmail'),
  };

  return (
    <DuncitDialog
      open
      testID="pod-contact-sheet"
      title={titles[sheet]}
      closeLabel={t('mweb.auth.close')}
      onClose={gate.close}
    >
      {sheet === 'ASK' ? (
        <YStack gap={12}>
          {whatsapp ? (
            <Text testID="pod-whatsapp-number" fontSize={15} fontWeight="700" color="$color">
              {whatsapp}
            </Text>
          ) : null}
          <DuncitButton
            testID="pod-whatsapp-yes"
            label={t('mweb.checkout.yesVerifyWhatsapp')}
            onPress={gate.verifyWhatsapp}
            size="lg"
            fullWidth
          />
          <DuncitButton
            testID="pod-whatsapp-no"
            variant="outline"
            label={t('mweb.checkout.noEmailOnly')}
            onPress={gate.declineWhatsapp}
            size="lg"
            fullWidth
          />
        </YStack>
      ) : null}
      {sheet === 'WHATSAPP_CODE' ? (
        <WhatsappCodeStep
          destination={whatsapp}
          onVerified={gate.verified}
          onChangeNumber={gate.changeWhatsapp}
        />
      ) : null}
      {sheet === 'EMAIL' ? (
        <EmailVerificationSection
          email={me.email}
          verified={false}
          onVerified={gate.verified}
          autoSend
        />
      ) : null}
    </DuncitDialog>
  );
}

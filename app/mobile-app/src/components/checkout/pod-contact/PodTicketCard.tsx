import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { radii } from '@duncit/auth-tokens';

import { DuncitButton } from '@/components/DuncitButton';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { PodContactGate } from './usePodContactGate';

interface Props {
  gate: PodContactGate;
  /** The payment is being opened. */
  paying: boolean;
}

/** Neither contact is proved: the two ways to prove one, right above Pay. */
function OneStep({ gate }: Readonly<{ gate: PodContactGate }>) {
  const { t } = useTranslation();
  return (
    <YStack
      testID="pod-contact-needed"
      gap={12}
      padding={16}
      borderRadius={radii.lg}
      borderWidth={1}
      borderColor="$warning"
      backgroundColor="$surface"
    >
      <YStack gap={4}>
        <Text role="heading" fontSize={16} fontWeight="700" color="$color">
          {t('mweb.checkout.oneStepTitle')}
        </Text>
        <Text fontSize={13} color="$muted">
          {t('mweb.checkout.oneStepBody')}
        </Text>
      </YStack>
      <DuncitButton
        testID="pod-verify-whatsapp"
        label={t('mweb.checkout.verifyOnWhatsapp')}
        onPress={gate.verifyWhatsapp}
        fullWidth
      />
      <DuncitButton
        testID="pod-verify-email"
        variant="outline"
        label={t('mweb.checkout.verifyMyEmail')}
        onPress={gate.verifyEmail}
        fullWidth
      />
    </YStack>
  );
}

/** Where this ticket will be sent, or what has to happen first. */
export function PodTicketCard({ gate, paying }: Readonly<Props>) {
  const { t } = useTranslation();
  const { success } = useThemeColors();
  const { me, emailOnly } = gate;
  if (!me) return null;
  const byEmail = me.is_email_verified;
  const byWhatsapp = Boolean(me.whatsapp_verified_at);
  if (!byEmail && !byWhatsapp) return <OneStep gate={gate} />;

  const destination = byEmail
    ? (me.email ?? '')
    : [me.whatsapp_extension, me.whatsapp_number].filter(Boolean).join(' ');
  const note = byEmail ? 'mweb.checkout.emailVerifiedNote' : 'mweb.checkout.whatsappVerifiedNote';

  return (
    <YStack
      testID="pod-ticket-card"
      gap={8}
      padding={16}
      borderRadius={radii.lg}
      backgroundColor="$surface"
    >
      <XStack gap={12} alignItems="flex-start">
        <MaterialIcons name="check-circle" size={20} color={success} />
        <YStack flex={1} gap={4}>
          <Text fontSize={14} fontWeight="700" color="$color">
            {t('mweb.checkout.ticketGoesTo', { vars: { destination } })}
          </Text>
          <Text fontSize={13} color="$muted">
            {t(emailOnly && !byWhatsapp ? 'mweb.checkout.emailOnlyNote' : note)}
          </Text>
        </YStack>
      </XStack>
      {byWhatsapp || emailOnly ? null : (
        <Text
          testID="pod-want-whatsapp"
          role="button"
          tabIndex={0}
          onPress={gate.verifyWhatsapp}
          pressStyle={PRESS_STYLE.inline}
          paddingVertical={8}
          fontSize={13}
          fontWeight="700"
          color="$accent"
        >
          {t('mweb.checkout.wantWhatsapp')}
        </Text>
      )}
      {paying ? (
        <XStack testID="pod-opening-payment" role="status" alignItems="center" gap={8}>
          <Spinner size="small" color="$primary" />
          <Text fontSize={13} color="$muted">
            {t('mweb.checkout.openingPayment')}
          </Text>
        </XStack>
      ) : null}
    </YStack>
  );
}

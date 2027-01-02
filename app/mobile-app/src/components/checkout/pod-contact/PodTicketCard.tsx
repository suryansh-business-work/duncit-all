import type { ReactNode } from 'react';
import { FontAwesome, MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { radii } from '@duncit/auth-tokens';

import { DuncitButton } from '@/components/DuncitButton';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { PodContactGate } from './usePodContactGate';
import { TEXT_TARGET } from '@/utils/hit-slop';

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

/** One place the ticket goes: its icon, the address or number, and that it is verified. */
function Destination({
  icon,
  value,
  testID,
}: Readonly<{ icon: ReactNode; value: string; testID: string }>) {
  const { t } = useTranslation();
  const { success } = useThemeColors();
  return (
    <XStack testID={testID} alignItems="center" gap={12} minHeight={32}>
      <YStack width={24} alignItems="center">
        {icon}
      </YStack>
      <Text flex={1} fontSize={14} color="$color">
        {value}
      </Text>
      <MaterialIcons
        name="check-circle"
        size={18}
        color={success}
        accessibilityLabel={t('mweb.contactChange.verified')}
      />
    </XStack>
  );
}

/** Which words head the card: email, WhatsApp, or both. */
const headingFor = (byEmail: boolean, byWhatsapp: boolean) => {
  if (byEmail && byWhatsapp) return 'mweb.checkout.ticketOnBoth';
  return byEmail ? 'mweb.checkout.ticketOnEmail' : 'mweb.checkout.ticketOnWhatsapp';
};

/** Where this ticket will be sent, every verified contact with its icon, or what has to happen first. */
export function PodTicketCard({ gate, paying }: Readonly<Props>) {
  const { t } = useTranslation();
  const { accent, success } = useThemeColors();
  const { me, emailOnly } = gate;
  if (!me) return null;
  const byEmail = Boolean(me.is_email_verified);
  const byWhatsapp = Boolean(me.whatsapp_verified_at);
  if (!byEmail && !byWhatsapp) return <OneStep gate={gate} />;

  return (
    <YStack
      testID="pod-ticket-card"
      gap={8}
      padding={16}
      borderRadius={radii.lg}
      backgroundColor="$surface"
    >
      <Text fontSize={14} fontWeight="700" color="$color">
        {t(headingFor(byEmail, byWhatsapp))}
      </Text>
      {byEmail ? (
        <Destination
          testID="pod-ticket-email"
          icon={<MaterialIcons name="mail-outline" size={22} color={accent} />}
          value={me.email ?? ''}
        />
      ) : null}
      {byWhatsapp ? (
        <Destination
          testID="pod-ticket-whatsapp"
          icon={<FontAwesome name="whatsapp" size={22} color={success} />}
          value={[me.whatsapp_extension, me.whatsapp_number].filter(Boolean).join(' ')}
        />
      ) : null}
      {emailOnly && !byWhatsapp ? (
        <Text fontSize={13} color="$muted">
          {t('mweb.checkout.emailOnlyNote')}
        </Text>
      ) : null}
      {byWhatsapp || emailOnly ? null : (
        <Text
          testID="pod-want-whatsapp"
          role="button"
          tabIndex={0}
          onPress={gate.verifyWhatsapp}
          pressStyle={PRESS_STYLE.inline}
          fontSize={13}
          fontWeight="700"
          color="$accent"
          {...TEXT_TARGET}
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

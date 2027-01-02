import { Linking } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { VenueChatContactLink } from '@/components/chat/VenueChatContactLink';
import { DuncitButton } from '@/components/DuncitButton';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { mailtoUrl, telUrl } from '@/utils/pod-pending';

/** One of the two filled buttons that reach a party, sharing the row. */
function ReachButton({
  icon,
  label,
  name,
  url,
  testID,
}: Readonly<{ icon: 'call' | 'mail'; label: string; name: string; url: string; testID: string }>) {
  const { color } = useThemeColors();
  return (
    <YStack flex={1}>
      <DuncitButton
        testID={testID}
        label={label}
        accessibilityLabel={`${label} ${name}`}
        onPress={() => fireAndForget(Linking.openURL(url))}
        variant="soft"
        tone="neutral"
        fullWidth
        icon={<MaterialIcons name={icon} size={18} color={color} />}
      />
    </YStack>
  );
}

/** A party's phone and email as tappable links with Call and Email under them,
 * or that neither is on record. */
export function VenueChatContactLinks({
  phone,
  email,
  name,
  testIDPrefix,
}: Readonly<{ phone: string; email: string; name: string; testIDPrefix: string }>) {
  const { t } = useTranslation();
  const tel = phone.trim();
  const mail = email.trim();
  if (!tel && !mail) {
    return (
      <Text testID={`${testIDPrefix}-no-contact`} fontSize={13} color="$muted">
        {t('availability.offers.chat.noContact')}
      </Text>
    );
  }
  return (
    <YStack gap={2}>
      {tel ? (
        <VenueChatContactLink kind="phone" value={tel} testID={`${testIDPrefix}-phone`} />
      ) : null}
      {mail ? (
        <VenueChatContactLink kind="email" value={mail} testID={`${testIDPrefix}-email`} />
      ) : null}
      <XStack gap={8}>
        {tel ? (
          <ReachButton
            icon="call"
            label={t('availability.offers.chat.call')}
            name={name}
            url={telUrl(tel)}
            testID={`${testIDPrefix}-call`}
          />
        ) : null}
        {mail ? (
          <ReachButton
            icon="mail"
            label={t('availability.offers.chat.contactEmail')}
            name={name}
            url={mailtoUrl(mail)}
            testID={`${testIDPrefix}-mail`}
          />
        ) : null}
      </XStack>
    </YStack>
  );
}

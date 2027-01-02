import { Linking } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { gigContactLinks, type GigContact } from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import type { GigIconName } from './gigIcons';

interface ActionProps {
  icon: GigIconName;
  label: string;
  url: string;
  testID: string;
  /** The mail button is the icon alone; its label is still what is read out. */
  iconOnly?: boolean;
}

function Action({ icon, label, url, testID, iconOnly = false }: Readonly<ActionProps>) {
  const { color } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={label}
      onPress={() => fireAndForget(Linking.openURL(url))}
      flex={iconOnly ? undefined : 1}
      width={iconOnly ? 44 : undefined}
      height={44}
      borderRadius={22}
      alignItems="center"
      justifyContent="center"
      gap={8}
      backgroundColor="$soft"
      pressStyle={PRESS_STYLE.control}
    >
      <MaterialIcons name={icon} size={18} color={color} />
      {iconOnly ? null : (
        <Text fontSize={13} fontWeight="700" color="$color">
          {label}
        </Text>
      )}
    </XStack>
  );
}

/** One-tap call, WhatsApp and mail; a detail the contact lacks draws no button. mWeb twin: GigContactActions. */
export function GigContactActions({
  contact,
  testID,
}: Readonly<{ contact: GigContact; testID: string }>) {
  const { t } = useTranslation();
  const links = gigContactLinks(contact);

  return (
    <XStack gap={8}>
      {links.call ? (
        <Action
          icon="call"
          label={t('gigJobs.contact.call')}
          url={links.call}
          testID={`${testID}-call`}
        />
      ) : null}
      {links.whatsapp ? (
        <Action
          icon="chat"
          label={t('gigJobs.contact.whatsapp')}
          url={links.whatsapp}
          testID={`${testID}-whatsapp`}
        />
      ) : null}
      {links.email ? (
        <Action
          icon="mail-outline"
          label={t('gigJobs.contact.email')}
          url={links.email}
          testID={`${testID}-email`}
          iconOnly
        />
      ) : null}
    </XStack>
  );
}

import { Linking } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import type { ProfileMe } from '@/hooks/useProfile';
import { useThemeColors } from '@/hooks/useThemeColors';

/** The member's own links; a tap opens one. */
export function ProfileLinksList({ links }: Readonly<{ links: ProfileMe['profile_links'] }>) {
  const { accent } = useThemeColors();
  return (
    <YStack gap={4} paddingBottom={8}>
      {links.map((link) => (
        <XStack
          key={link.url}
          role="link"
          aria-label={link.label}
          tabIndex={0}
          onPress={() => {
            /* istanbul ignore next -- an OS-level open failure has no user-facing recovery */
            Linking.openURL(link.url).catch(() => undefined);
          }}
          alignItems="center"
          gap={12}
          minHeight={48}
          pressStyle={PRESS_STYLE.row}
        >
          <MaterialIcons name="open-in-new" size={18} color={accent} />
          <Text fontSize={14} fontWeight="700" color="$accent">
            {link.label}
          </Text>
        </XStack>
      ))}
    </YStack>
  );
}

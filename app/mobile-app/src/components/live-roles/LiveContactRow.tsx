import { Linking } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing, typography } from '@duncit/auth-tokens';

import { DuncitButton } from '@/components/DuncitButton';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import type { LiveContact } from '@/utils/live-roles';
import { telUrl } from '@/utils/pod-pending';

interface Props {
  testID: string;
  /** What they are on this pod: Host, Venue, Club admin. */
  caption: string;
  contact: LiveContact | null | undefined;
}

/** One person to reach about a live pod. No Call button without a number on file. */
export function LiveContactRow({ testID, caption, contact }: Readonly<Props>) {
  const { t } = useTranslation();
  const { primary } = useThemeColors();
  if (!contact) return null;
  const call = t('mweb.liveRoles.call');
  return (
    <XStack testID={testID} alignItems="center" gap={spacing.md}>
      <YStack flex={1}>
        <Text fontSize={typography.size.min} fontWeight="600" color="$muted">
          {caption}
        </Text>
        <Text fontSize={typography.size.body} fontWeight="600" color="$color">
          {contact.name}
        </Text>
      </YStack>
      {contact.phone ? (
        <DuncitButton
          testID={`${testID}-call`}
          label={call}
          accessibilityLabel={`${call} ${contact.name}`}
          variant="outline"
          size="sm"
          icon={<MaterialIcons name="call" size={16} color={primary} />}
          onPress={() => fireAndForget(Linking.openURL(telUrl(contact.phone!)))}
        />
      ) : null}
    </XStack>
  );
}

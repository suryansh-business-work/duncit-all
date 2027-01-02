import { Linking } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing, typography } from '@duncit/auth-tokens';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import type { LiveContact } from '@/utils/live-roles';
import { telUrl } from '@/utils/pod-pending';

const AVATAR = 38;

interface Props {
  testID: string;
  /** What they are on this pod: Host, Venue, Club admin. */
  caption: string;
  contact: LiveContact | null | undefined;
  /** On a page of cards the row is its own card. */
  boxed?: boolean;
}

/** One person to reach about a live pod. No Call button without a number on file. */
export function LiveContactRow({ testID, caption, contact, boxed = false }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!contact) return null;
  const call = t('mweb.liveRoles.call');
  return (
    <XStack
      testID={testID}
      alignItems="center"
      gap={spacing.md}
      padding={boxed ? spacing.lg : 0}
      borderRadius={radii.lg}
      backgroundColor={boxed ? '$surface' : 'transparent'}
    >
      <YStack
        width={AVATAR}
        height={AVATAR}
        borderRadius={radii.pill}
        alignItems="center"
        justifyContent="center"
        backgroundColor="$soft"
        aria-hidden
      >
        <Text fontSize={typography.size.body} fontWeight="800" color="$primary">
          {contact.name.charAt(0).toUpperCase()}
        </Text>
      </YStack>
      <YStack flex={1}>
        <Text fontSize={typography.size.min} color="$muted">
          {caption}
        </Text>
        <Text fontSize={typography.size.body} fontWeight="800" color="$color">
          {contact.name}
        </Text>
      </YStack>
      {contact.phone ? (
        <DuncitButton
          testID={`${testID}-call`}
          label={call}
          accessibilityLabel={`${call} ${contact.name}`}
          variant="outline"
          tone="neutral"
          size="sm"
          radius={radii.md}
          onPress={() => fireAndForget(Linking.openURL(telUrl(contact.phone!)))}
        />
      ) : null}
    </XStack>
  );
}

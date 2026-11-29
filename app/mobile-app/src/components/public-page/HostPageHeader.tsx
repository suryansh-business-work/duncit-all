import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { AppImage } from '@/components/AppImage';
import type { HostPageProfile } from '@/hooks/useHostPage';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  host: HostPageProfile;
  name: string;
}

/** Who the host is: photo, name, @handle, city and bio (each only when set).
 * mWeb twin: host-page/HostPageHeader. */
export function HostPageHeader({ host, name }: Readonly<Props>) {
  const { t } = useTranslation();
  const { onPrimary, muted } = useThemeColors();
  return (
    <YStack testID="host-page-profile" alignItems="center" gap={6}>
      <YStack
        width={88}
        height={88}
        borderRadius={44}
        overflow="hidden"
        backgroundColor="$primary"
        alignItems="center"
        justifyContent="center"
      >
        {host.profile_photo ? (
          <AppImage
            testID="host-page-avatar"
            accessibilityLabel={t('publicPage.hostPage.avatarAlt', { vars: { name } })}
            source={{ uri: host.profile_photo }}
            style={{ width: '100%', height: '100%' }}
            resizeMode="cover"
          />
        ) : (
          <Text fontSize={34} fontWeight="600" color={onPrimary}>
            {name.charAt(0).toUpperCase()}
          </Text>
        )}
      </YStack>
      <Text fontSize={12} fontWeight="600" color="$muted" textTransform="uppercase">
        {t('publicPage.hostPage.eyebrow')}
      </Text>
      <Text testID="host-page-name" role="heading" fontSize={22} fontWeight="600" color="$color">
        {name}
      </Text>
      <Text testID="host-page-username" fontSize={14} fontWeight="500" color="$muted">
        @{host.username}
      </Text>
      {host.city ? (
        <XStack alignItems="center" gap={4}>
          <MaterialIcons name="place" size={16} color={muted} />
          <Text testID="host-page-city" fontSize={14} color="$muted">
            {host.city}
          </Text>
        </XStack>
      ) : null}
      {host.bio ? (
        <Text
          testID="host-page-bio"
          fontSize={14}
          color="$color"
          textAlign="center"
          paddingHorizontal={8}
        >
          {host.bio}
        </Text>
      ) : null}
    </YStack>
  );
}

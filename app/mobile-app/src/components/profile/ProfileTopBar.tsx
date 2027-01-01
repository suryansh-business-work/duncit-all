import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { ProfileHandleLink } from '@/components/profile/ProfileHandleLink';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

function BarButton({
  testID,
  icon,
  label,
  onPress,
}: Readonly<{
  testID: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  label: string;
  onPress: () => void;
}>) {
  const { color } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="button"
      aria-label={label}
      tabIndex={0}
      onPress={onPress}
      width={48}
      height={48}
      alignItems="center"
      justifyContent="center"
      borderRadius={24}
      pressStyle={PRESS_STYLE.ghost}
    >
      <MaterialIcons name={icon} size={22} color={color} />
    </XStack>
  );
}

/** Back, the member's @handle (a tap copies its link) and Profile settings. */
export function ProfileTopBar({
  username,
  onBack,
  onSettings,
}: Readonly<{ username: string | null; onBack: () => void; onSettings: () => void }>) {
  const { t } = useTranslation();
  return (
    <XStack alignItems="center" paddingHorizontal={8} paddingVertical={8}>
      <BarButton
        testID="profile-back"
        icon="arrow-back"
        label={t('mweb.common.goBack')}
        onPress={onBack}
      />
      <XStack testID="profile-title" flex={1} justifyContent="center">
        <ProfileHandleLink username={username} fallback={t('mweb.profile.screenTitle')} />
      </XStack>
      <BarButton
        testID="profile-settings"
        icon="settings"
        label={t('mweb.profile.profileSettings')}
        onPress={onSettings}
      />
    </XStack>
  );
}

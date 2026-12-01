import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { roleSummary } from '@duncit/utils';

import { LeadAvatar } from '@/components/LeadAvatar';
import { SURFACE } from '@/components/surface';
import { MOBILE } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';
import { useAuthStore } from '@/stores/auth.store';

/** Who is signed in and with which role; a press opens their profile, as the portal's avatar menu does. */
export function MoreProfileCard({ onPress }: Readonly<{ onPress: () => void }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);
  const name = [user?.first_name, user?.last_name].filter(Boolean).join(' ');
  const shown = name || t('crmApp.login.title');
  // The first role and how many more there are, as under the portal's avatar.
  const roles = roleSummary(user?.roles);
  return (
    <XStack
      {...SURFACE}
      padding="$4"
      gap="$3"
      alignItems="center"
      role="button"
      aria-label={[shown, t('shell.profile.title')].join(', ')}
      onPress={onPress}
      pressStyle={{ backgroundColor: '$hover' }}
      testID="more-profile"
    >
      <LeadAvatar
        name={name || user?.email || t('crmApp.login.title')}
        photo={user?.profile_photo}
        size={52}
      />
      <YStack flex={1} gap="$0.5">
        <Text fontSize="$6" fontWeight="800" numberOfLines={1}>
          {shown}
        </Text>
        {user?.email ? (
          <Text color="$muted" numberOfLines={1}>
            {user.email}
          </Text>
        ) : null}
        {roles ? (
          <Text color="$accentText" fontSize="$2" fontWeight="700" numberOfLines={1}>
            {roles}
          </Text>
        ) : null}
      </YStack>
      <MaterialIcons
        name="chevron-right"
        size={MOBILE.icon}
        color={theme.muted?.val}
        accessibilityElementsHidden
      />
    </XStack>
  );
}

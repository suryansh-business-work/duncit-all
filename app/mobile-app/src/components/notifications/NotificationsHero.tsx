import { MaterialIcons } from '@expo/vector-icons';
import { Text } from 'tamagui';

import { spacing } from '@duncit/auth-tokens';

import { SurfaceCard } from '@/components/SurfaceCard';
import { AppSwitch } from '@/components/AppSwitch';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  enabled: boolean;
  onToggle: (next: boolean) => void;
}

/** The allow-notifications switch, in one calm card. mWeb twin:
 * notifications-screen/NotificationsHero. */
export function NotificationsHero({ enabled, onToggle }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  return (
    <SurfaceCard
      testID="notifications-hero"
      flexDirection="row"
      alignItems="center"
      gap={12}
      marginHorizontal={spacing.screen}
      marginBottom={12}
      paddingVertical={10}
    >
      <MaterialIcons name="notifications-none" size={22} color={muted} />
      <Text flex={1} fontSize={14} fontWeight="600" color="$color">
        Allow notifications
      </Text>
      <AppSwitch
        testID="notifications-allow-switch"
        aria-label={t('mweb.notifications.allowNotifications')}
        value={enabled}
        onValueChange={onToggle}
      />
    </SurfaceCard>
  );
}

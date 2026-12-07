import Constants from 'expo-constants';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useLogout } from '@/hooks/useLogout';
import { useMe } from '@/hooks/useMe';
import { useThemeColors } from '@/hooks/useThemeColors';
import type { RootStackParamList } from '@/navigation/types';
import { fireAndForget } from '@/utils/fire-and-forget';
import { VenueTabScreen } from '@venue/components/VenueTabScreen';
import { useVenueCopy } from '@venue/i18n/useVenueCopy';

type AccountRoute = 'Account' | 'Verification' | 'Wallet' | 'Support';
type AccountIcon = 'manage-accounts' | 'verified-user' | 'account-balance-wallet' | 'support-agent';

/** The account tab's rows: where each goes, what it says, its glyph. */
export const ACCOUNT_ROWS: readonly { route: AccountRoute; labelKey: string; icon: AccountIcon }[] =
  [
    { route: 'Account', labelKey: 'venueApp.account.profile', icon: 'manage-accounts' },
    { route: 'Verification', labelKey: 'mweb.studioOptions.verification', icon: 'verified-user' },
    { route: 'Wallet', labelKey: 'mweb.studioOptions.withdrawal', icon: 'account-balance-wallet' },
    { route: 'Support', labelKey: 'venueApp.account.help', icon: 'support-agent' },
  ];

/**
 * Who is signed in and the account's own pages — profile settings (with
 * language, privacy and account deletion), verification, withdrawals and help,
 * all the member app's screens — then the app version and sign out.
 */
export function AccountTabScreen() {
  const { t } = useVenueCopy();
  const { accent, muted } = useThemeColors();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const me = useMe().data?.me;
  const logout = useLogout();
  const version = Constants.expoConfig?.version ?? '';

  return (
    <VenueTabScreen testID="venue-account-screen">
      <YStack gap={4}>
        <Text role="heading" fontSize={24} fontWeight="700" color="$color">
          {t('venueApp.account.title')}
        </Text>
        {me ? (
          <Text testID="venue-account-name" fontSize={14} color="$muted">
            {me.full_name || me.username}
          </Text>
        ) : null}
      </YStack>
      <SurfaceCard>
        <YStack>
          {ACCOUNT_ROWS.map((row) => (
            <XStack
              key={row.route}
              testID={`venue-account-${row.route}`}
              role="button"
              aria-label={t(row.labelKey)}
              tabIndex={0}
              onPress={() => navigation.navigate(row.route)}
              pressStyle={PRESS_STYLE.row}
              alignItems="center"
              gap={14}
              paddingVertical={14}
            >
              <MaterialIcons name={row.icon} size={22} color={accent} />
              <Text flex={1} fontSize={15} fontWeight="600" color="$color">
                {t(row.labelKey)}
              </Text>
              <MaterialIcons name="chevron-right" size={20} color={muted} />
            </XStack>
          ))}
        </YStack>
      </SurfaceCard>
      <DuncitButton
        testID="venue-account-sign-out"
        label={t('venueApp.account.signOut')}
        variant="outline"
        tone="danger"
        onPress={() => fireAndForget(logout())}
      />
      <Text testID="venue-account-version" fontSize={12} color="$muted" textAlign="center">
        {t('venueApp.account.version', { vars: { version } })}
      </Text>
    </VenueTabScreen>
  );
}

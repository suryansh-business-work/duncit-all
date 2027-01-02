import { Animated } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { XStack } from 'tamagui';

import { useBarSlide } from '@/components/BottomNav';
import { BOTTOM_NAV_BASE_HEIGHT } from '@/hooks/useBottomNavSpace';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

/** The host-only floating Create Pod button — extracted from HomeFeed for the
 * 200-line cap. The gate (hosts only) is behaviour and stays with the caller.
 * It takes the bottom menu's place while the menu is out of the way. */
export function CreatePodFab({
  bottom,
  onPress,
}: Readonly<{ bottom: number; onPress: () => void }>) {
  const { onPrimary } = useThemeColors();
  const { t } = useTranslation();
  const slide = useBarSlide(BOTTOM_NAV_BASE_HEIGHT);
  return (
    <Animated.View style={[{ position: 'absolute', right: spacing.screen, bottom }, slide.style]}>
      <XStack
        testID="home-create-pod-fab"
        role="button"
        aria-label={t('mweb.home.hostCtaButton')}
        tabIndex={0}
        onPress={onPress}
        width={56}
        height={56}
        borderRadius={28}
        alignItems="center"
        justifyContent="center"
        backgroundColor="$primary"
        shadowColor="#000000"
        shadowOpacity={0.25}
        shadowRadius={12}
        shadowOffset={{ width: 0, height: 6 }}
        pressStyle={PRESS_STYLE.control}
      >
        <MaterialIcons name="add" size={28} color={onPrimary} />
      </XStack>
    </Animated.View>
  );
}

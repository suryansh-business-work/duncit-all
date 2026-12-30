import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, Theme, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { auth, radii } from '@duncit/auth-tokens';

import { useTranslation } from '@/hooks/useTranslation';

const { scrim } = auth.hero;

/**
 * The login screen's way back to the slider, which otherwise shows only once.
 * It sits over the clear top of the hero photo, so it carries the scrim behind
 * its words. mWeb twin: components/intro/IntroLink.
 */
export function IntroLink({ onPress }: Readonly<{ onPress: () => void }>) {
  const { t } = useTranslation();
  const { top } = useSafeAreaInsets();
  return (
    <Theme name="dark">
      <XStack
        testID="login-intro"
        role="button"
        tabIndex={0}
        onPress={onPress}
        position="absolute"
        top={top + 12}
        right={16}
        zIndex={2}
        minHeight={44}
        paddingHorizontal={16}
        alignItems="center"
        borderRadius={radii.pill}
        backgroundColor={scrim.ground}
        pressStyle={PRESS_STYLE.inline}
      >
        <Text fontSize={14} fontWeight="700" color="$color">
          {t('mweb.intro.gettingStarted')}
        </Text>
      </XStack>
    </Theme>
  );
}

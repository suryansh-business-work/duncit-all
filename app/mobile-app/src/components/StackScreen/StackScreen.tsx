import type { ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { AppBackground } from '@/components/AppBackground';
import { AppHeader } from '@/components/AppHeader';
import { InfoTip } from '@/components/InfoTip';
import { useGoBack } from '@/hooks/useGoBack';
import { KeyboardScreen } from '@/components/KeyboardScreen';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface StackScreenProps {
  title: string;
  testID: string;
  children: ReactNode;
  right?: ReactNode;
  /** Render the full app header (logo · bell · avatar) above the back bar —
   * used by the studio dashboards so the header shows in every role (B4-3). */
  header?: boolean;
  /** Sits right after the title's words, where the ⓘ needs more than `info`'s one line. */
  titleAfter?: ReactNode;
  /** What the screen is for, behind an ⓘ beside the title (`studioMenu.info.*`). */
  info?: string;
  /** A plain back arrow with the title in the middle, as on your profile. */
  centred?: boolean;
  /** What the back arrow does when a screen has pages of its own to step out of. */
  onBack?: () => void;
}

/** Shared scaffold for pushed (stack) screens: the app ground + a back-bar with
 * the title (and optional right action). The calm inner-page header: a 40px
 * round surface back button, the title at 17/600 — centred when a right action
 * balances it — and no subtitle. mWeb twin: components/StudioPageHeader. */
export function StackScreen({
  title,
  testID,
  children,
  right,
  header = false,
  info,
  titleAfter,
  centred = false,
  onBack,
}: Readonly<StackScreenProps>) {
  const goBack = useGoBack();
  const { color: ink } = useThemeColors();
  const { t } = useTranslation();
  const titleAlign = right || centred ? 'center' : 'left';
  const beside = info ? (
    <InfoTip title={title} text={info} testID={`${testID}-info`} />
  ) : (
    titleAfter
  );

  return (
    <YStack flex={1} testID={testID}>
      <AppBackground />
      {/* `bottom` as well as `top`: a pushed screen has no floating tab bar to
          reserve that strip, and the edge-to-edge window Expo SDK 54 forces on
          Android paints the navigation bar over the app — without this the last
          row of every stack screen is clipped by it. (Tab screens deliberately
          stay top-only; their content already reserves the strip through
          `useBottomNavSpace`, so adding it here too would double it.) */}
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1 }}>
        {header ? <AppHeader /> : null}
        <XStack alignItems="center" gap={12} paddingHorizontal={spacing.screen} paddingVertical={8}>
          <XStack
            testID={`${testID}-back`}
            role="button"
            aria-label={t('mweb.common.goBack')}
            tabIndex={0}
            hitSlop={2}
            onPress={onBack ?? goBack}
            width={40}
            height={40}
            alignItems="center"
            justifyContent="center"
            borderRadius={20}
            borderWidth={centred ? 0 : 1}
            borderColor="$cardBorder"
            backgroundColor={centred ? 'transparent' : '$surface'}
            pressStyle={PRESS_STYLE.control}
          >
            <MaterialIcons name="arrow-back" size={20} color={ink} />
          </XStack>
          {/* The screen's name — a heading, so a screen reader can jump to it
              and knows which page it has landed on. */}
          <Text
            testID={`${testID}-title`}
            // No empty heading while a screen is still finding out what to call itself.
            role={title ? 'heading' : undefined}
            flex={beside ? undefined : 1}
            flexShrink={1}
            fontSize={17}
            fontWeight="600"
            color="$color"
            textAlign={titleAlign}
            numberOfLines={1}
          >
            {title}
          </Text>
          {beside ? <XStack flex={1}>{beside}</XStack> : null}
          {right}
          {/* As wide as the back button, so the title sits in the true middle. */}
          {centred && !right ? <XStack width={40} /> : null}
        </XStack>
        <KeyboardScreen rise>{children}</KeyboardScreen>
      </SafeAreaView>
    </YStack>
  );
}

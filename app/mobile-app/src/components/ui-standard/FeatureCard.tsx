import type { ReactNode } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { YStack } from 'tamagui';
import { withAlpha } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';

import { UI_RADIUS, UI_SPACE } from './tokens';

interface Props {
  testID?: string;
  /** The right-hand art (a photo, an illustration). Left out: the text takes the full width. */
  media?: ReactNode;
  /** How much of the card the art covers, from the right. */
  mediaWidth?: `${number}%`;
  /** How much of the card the text may use while art is shown. */
  contentWidth?: `${number}%`;
  minHeight?: number;
  /** The accent wash from the left (the Host card); off = the plain surface. */
  tinted?: boolean;
  children: ReactNode;
}

/**
 * The standard's large card: the surface with 20px corners, text on the left
 * and optional art on the right that fades into the card (no hard edge), so
 * the text always sits on the plain surface — AA contrast whatever the art.
 * The caller's buttons stay separate controls (the card itself is not one).
 * mWeb twin: the Home `.card.host` / `.card.near` cards.
 */
export function FeatureCard({
  testID,
  media,
  mediaWidth = '52%',
  contentWidth = '64%',
  minHeight = 124,
  tinted = false,
  children,
}: Readonly<Props>) {
  const { surface, primary } = useThemeColors();
  return (
    <YStack
      testID={testID}
      marginHorizontal={UI_SPACE.gutter}
      minHeight={minHeight}
      paddingVertical={16}
      paddingHorizontal={20}
      justifyContent="center"
      borderRadius={UI_RADIUS.card}
      borderWidth={1}
      borderColor="$cardBorder"
      backgroundColor="$surface"
      overflow="hidden"
    >
      {media ? (
        <YStack
          testID={testID ? `${testID}-media` : undefined}
          aria-hidden
          position="absolute"
          top={0}
          right={0}
          bottom={0}
          width={mediaWidth}
        >
          {media}
          {/* The art's left edge melts into the card behind the text. */}
          <LinearGradient
            colors={[surface, withAlpha(surface, 0)]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 0.45, y: 0.5 }}
            style={{ position: 'absolute', top: 0, left: 0, bottom: 0, right: 0 }}
          />
        </YStack>
      ) : null}
      {tinted ? (
        // The mockup's accent wash, over the art too, so its fade never shows an edge.
        <LinearGradient
          testID={testID ? `${testID}-tint` : undefined}
          pointerEvents="none"
          colors={[withAlpha(primary, 0.3), withAlpha(primary, 0)]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 0.7, y: 0.5 }}
          style={{ position: 'absolute', top: 0, left: 0, bottom: 0, right: 0 }}
        />
      ) : null}
      <YStack width={media ? contentWidth : '100%'} gap={4}>
        {children}
      </YStack>
    </YStack>
  );
}

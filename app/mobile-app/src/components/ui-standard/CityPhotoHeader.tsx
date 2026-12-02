import type { ReactNode } from 'react';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { YStack } from 'tamagui';
import { withAlpha } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';

import { UI_SIZE, UI_SPACE } from './tokens';

interface Props {
  /** The selected city's photo (Location › image). Without one the header is the plain ground. */
  photo?: string | null;
  testID?: string;
  children: ReactNode;
}

/**
 * The standard's header shell over a city photo: the photo fills the top
 * right and melts into the page ground — down and to the left — so the brand,
 * tagline and pills always sit on (nearly) the plain ground: AA contrast in
 * every theme and mode, whatever the photo. The screen keeps its content below
 * the status bar; the photo alone reaches up under it, edge to edge. mWeb twin: the Home `.hero` /
 * `.city` layer.
 */
export function CityPhotoHeader({ photo, testID, children }: Readonly<Props>) {
  const { background } = useThemeColors();
  const { top: statusBar } = useSafeAreaInsets();
  const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
  return (
    <YStack
      testID={testID}
      position="relative"
      paddingHorizontal={UI_SPACE.gutter}
      paddingTop={8}
      paddingBottom={UI_SPACE.cluster}
    >
      {photo ? (
        <YStack
          testID={testID ? `${testID}-photo` : undefined}
          aria-hidden
          position="absolute"
          top={-statusBar}
          right={0}
          width="70%"
          height={UI_SIZE.heroPhotoHeight + statusBar}
          overflow="hidden"
        >
          <Image source={{ uri: photo }} contentFit="cover" accessible={false} style={fill} />
          {/* Down into the ground… */}
          <LinearGradient
            colors={[withAlpha(background, 0.18), withAlpha(background, 0.45), background]}
            locations={[0, 0.6, 0.98]}
            style={fill}
          />
          {/* …and to the left, under the brand. */}
          <LinearGradient
            colors={[background, withAlpha(background, 0)]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 0.55, y: 0.5 }}
            style={fill}
          />
        </YStack>
      ) : null}
      {children}
    </YStack>
  );
}

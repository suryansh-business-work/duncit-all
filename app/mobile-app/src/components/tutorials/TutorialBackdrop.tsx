import { StyleSheet } from 'react-native';
import { YStack } from 'tamagui';

import { AppImage } from '@/components/AppImage';

const BACKDROP_BLUR = 28;

/** A foggy copy of the video's cover behind it, so a screen of another shape
 * shows no bare black bands. mWeb twin: LearningBackdrop. */
export function TutorialBackdrop({ uri }: Readonly<{ uri: string }>) {
  return (
    <YStack testID="tutorial-backdrop" position="absolute" top={0} right={0} bottom={0} left={0}>
      <AppImage source={{ uri }} style={StyleSheet.absoluteFill} blurRadius={BACKDROP_BLUR} />
      <YStack
        position="absolute"
        top={0}
        right={0}
        bottom={0}
        left={0}
        backgroundColor="$background"
        opacity={0.5}
      />
    </YStack>
  );
}

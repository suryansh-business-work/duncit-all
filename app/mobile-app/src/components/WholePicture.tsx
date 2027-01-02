import { StyleSheet } from 'react-native';
import { POD_COVER_RATIO } from '@duncit/utils';
import { YStack } from 'tamagui';

import { AppImage } from '@/components/AppImage';

const BACKDROP_BLUR = 24;

interface Props {
  uri: string;
  /** What the picture shows; omitted when the card around it already says. */
  accessibilityLabel?: string;
  testID?: string;
  onError?: () => void;
}

/**
 * A picture shown whole, never cut: over a soft copy of itself, so one that is
 * not the box's shape has no bare bands. Fills its parent, which sets the shape
 * and hides overflow. mWeb twin: WholePicture.
 */
export function WholePicture({ uri, accessibilityLabel, testID, onError }: Readonly<Props>) {
  return (
    <>
      <AppImage source={{ uri }} style={StyleSheet.absoluteFill} blurRadius={BACKDROP_BLUR} />
      <AppImage
        testID={testID}
        source={{ uri }}
        style={StyleSheet.absoluteFill}
        resizeMode="contain"
        accessibilityLabel={accessibilityLabel}
        onError={onError}
      />
    </>
  );
}

/** A pod's photo across its container: the 16:9 box with the whole picture in it. */
export function PodCoverBox({
  uri,
  testID,
  radius = 18,
  marginBottom,
}: Readonly<{ uri: string; testID?: string; radius?: number; marginBottom?: number }>) {
  return (
    <YStack
      aspectRatio={POD_COVER_RATIO}
      borderRadius={radius}
      overflow="hidden"
      marginBottom={marginBottom}
    >
      <WholePicture uri={uri} testID={testID} />
    </YStack>
  );
}

import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MEDIA_SCRIM, MEDIA_SCRIM_FADE } from '@duncit/utils';

/**
 * The dark ground for a block of white words along the foot of a photo or
 * video: solid behind the whole block however tall it grows, then fading out
 * above it. The first child of that block. mWeb twin: theme/mediaScrim.
 */
export function MediaScrim({ testID }: Readonly<{ testID?: string }>) {
  return (
    <View testID={testID} style={[StyleSheet.absoluteFill, styles.scrim]}>
      <LinearGradient colors={[MEDIA_SCRIM.clear, MEDIA_SCRIM.text]} style={styles.fade} />
      <View style={[StyleSheet.absoluteFill, styles.ground]} />
    </View>
  );
}

const styles = StyleSheet.create({
  ground: { backgroundColor: MEDIA_SCRIM.text },
  // Behind the block's words, and never in the way of a tap.
  scrim: { zIndex: -1, pointerEvents: 'none' },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: -MEDIA_SCRIM_FADE,
    height: MEDIA_SCRIM_FADE,
  },
});

import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';

import { AppImage } from '@/components/AppImage';
import { useThemeColors } from '@/hooks/useThemeColors';

const SIZE = 56;
const IMAGE_STYLE = { width: SIZE, height: SIZE, borderRadius: radii.xs } as const;

/** A pod row's cover: its photo, or the event glyph when it has none.
 * mWeb twin: components/PodThumb. */
export function PodThumb({ url, testID }: Readonly<{ url?: string | null; testID?: string }>) {
  const { muted } = useThemeColors();
  if (url) {
    return <AppImage testID={testID} source={{ uri: url }} style={IMAGE_STYLE} />;
  }
  return (
    <YStack
      testID={testID}
      width={SIZE}
      height={SIZE}
      borderRadius={radii.xs}
      alignItems="center"
      justifyContent="center"
      backgroundColor="$soft"
    >
      <MaterialIcons name="event" size={20} color={muted} />
    </YStack>
  );
}

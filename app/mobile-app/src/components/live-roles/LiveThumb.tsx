import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { imageSourceUrl } from '@duncit/utils';

import { AppImage } from '@/components/AppImage';
import { useThemeColors } from '@/hooks/useThemeColors';

/** Asked of the image server at three times the drawn size, for dense screens. */
const SOURCE_WIDTH = 160;

/** A live pod's picture, square; the calendar mark where it has none. */
export function LiveThumb({
  url,
  size,
}: Readonly<{ url: string | null | undefined; size: number }>) {
  const { muted } = useThemeColors();
  const uri = imageSourceUrl(url, SOURCE_WIDTH);
  return (
    <YStack
      width={size}
      height={size}
      borderRadius={radii.xs}
      overflow="hidden"
      alignItems="center"
      justifyContent="center"
      backgroundColor="$soft"
    >
      {uri ? (
        <AppImage
          testID="live-thumb"
          source={{ uri }}
          style={{ width: size, height: size }}
          resizeMode="cover"
        />
      ) : (
        <MaterialIcons name="event" size={size / 2} color={muted} />
      )}
    </YStack>
  );
}

import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';

import { AppImage } from '@/components/AppImage';

interface Props {
  /** The badge artwork from the server. Empty when the badge has none. */
  uri?: string | null;
  width: number;
  height?: number;
  /** Trophy colour, for a badge with no artwork. */
  iconColor: string;
}

/** A badge's artwork exactly as the server sends it: whole, never cut to a circle.
 * Tamagui twin of mWeb's <BadgeArt/>. */
export function BadgeArt({ uri, width, height = width, iconColor }: Readonly<Props>) {
  if (uri) {
    return <AppImage source={{ uri }} style={{ width, height }} resizeMode="contain" />;
  }
  return (
    <YStack
      width={width}
      height={width}
      borderRadius={width / 2}
      alignItems="center"
      justifyContent="center"
      backgroundColor="$soft"
    >
      <MaterialIcons name="emoji-events" size={Math.round(width * 0.46)} color={iconColor} />
    </YStack>
  );
}

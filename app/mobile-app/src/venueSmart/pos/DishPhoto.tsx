import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';

import { radii } from '@duncit/auth-tokens';
import { AppImage } from '@/components/AppImage';
import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  /** The dish's first photo; none, or one that no longer loads, shows a plain mark. */
  url: string | null | undefined;
  testID: string;
}

/** A dish's photo across its tile. The tile already says the name, so the picture is decoration. */
export function DishPhoto({ url, testID }: Readonly<Props>) {
  const { muted } = useThemeColors();
  const [broken, setBroken] = useState(false);
  return (
    <YStack
      width="100%"
      aspectRatio={16 / 9}
      borderRadius={radii.xs}
      overflow="hidden"
      backgroundColor="$soft"
      alignItems="center"
      justifyContent="center"
    >
      {url && !broken ? (
        <AppImage
          testID={testID}
          source={{ uri: url }}
          recyclingKey={url}
          style={{ width: '100%', height: '100%' }}
          onError={() => setBroken(true)}
        />
      ) : (
        <MaterialIcons name="restaurant" size={24} color={muted} />
      )}
    </YStack>
  );
}

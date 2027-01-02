import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';

import { radii } from '@duncit/auth-tokens';
import { AppImage } from '@/components/AppImage';
import { useThemeColors } from '@/hooks/useThemeColors';

const THUMB_STYLE = { width: 96, height: 54, borderRadius: radii.xs };

/**
 * A pod's 16:9 cover thumbnail. A pod with no still — or one whose image fails
 * to load — shows the event glyph on the soft fill instead. mWeb twin:
 * host-manage-page/PodThumb.
 */
export function PodThumb({ uri }: Readonly<{ uri?: string }>) {
  const { accent } = useThemeColors();
  const [failed, setFailed] = useState(false);

  if (uri && !failed) {
    return (
      <AppImage
        testID="pod-thumb"
        source={{ uri }}
        style={THUMB_STYLE}
        resizeMode="contain"
        recyclingKey={uri}
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <YStack
      testID="pod-thumb-fallback"
      width={THUMB_STYLE.width}
      height={THUMB_STYLE.height}
      borderRadius={THUMB_STYLE.borderRadius}
      alignItems="center"
      justifyContent="center"
      backgroundColor="$soft"
    >
      <MaterialIcons name="event" size={24} color={accent} />
    </YStack>
  );
}

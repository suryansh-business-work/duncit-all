import { XStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { AppImage } from '@/components/AppImage';

const FILL = { width: '100%', height: '100%' } as const;

interface PhotoProps {
  uri: string;
  label: string;
  size: { width?: number; height: number };
  onPress: () => void;
}

/** One photo of the dish — a button into the image viewer. */
export function FoodItemPhoto({ uri, label, size, onPress }: Readonly<PhotoProps>) {
  return (
    <XStack
      role="button"
      tabIndex={0}
      aria-label={label}
      onPress={onPress}
      {...size}
      borderRadius={radii.xs}
      overflow="hidden"
      backgroundColor="$soft"
      pressStyle={PRESS_STYLE.surface}
    >
      <AppImage source={{ uri }} style={FILL} resizeMode="cover" />
    </XStack>
  );
}

import type { ComponentProps } from 'react';
import { radii } from '@duncit/auth-tokens';
import { MEDIA_SCRIM } from '@duncit/utils';
import { StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Text, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { AppImage, type AppImageProps } from '@/components/AppImage';

interface Props {
  testID: string;
  label: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  image: AppImageProps['source'];
  onPress: () => void;
}

/** Dark enough for the white icon on top and the label in the lower half, whatever the photo. */
const SHADE = [MEDIA_SCRIM.control, MEDIA_SCRIM.text] as const;
const SHADE_STOPS = [0, 0.4] as const;

/**
 * A way into another part of the app, as a small photo card: the icon on top,
 * its name at the foot. Tiles share a row equally. mWeb twin:
 * ui-standard/PhotoTile.
 */
export function PhotoTile({ testID, label, icon, image, onPress }: Readonly<Props>) {
  return (
    <YStack
      testID={testID}
      role="button"
      aria-label={label}
      tabIndex={0}
      onPress={onPress}
      flex={1}
      flexBasis={0}
      minWidth={0}
      height={136}
      borderRadius={radii.xs}
      overflow="hidden"
      backgroundColor="$soft"
      pressStyle={PRESS_STYLE.surface}
    >
      <AppImage source={image} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={SHADE} locations={SHADE_STOPS} style={StyleSheet.absoluteFill} />
      <YStack flex={1} zIndex={1} justifyContent="space-between" padding={12}>
        <MaterialIcons name={icon} size={24} color="white" />
        <Text fontSize={13} lineHeight={16} fontWeight="600" color="white" numberOfLines={3}>
          {label}
        </Text>
      </YStack>
    </YStack>
  );
}

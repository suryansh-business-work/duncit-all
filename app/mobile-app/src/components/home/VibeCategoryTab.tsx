import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Text, YStack } from 'tamagui';

import { AppImage } from '@/components/AppImage';
import { SquareTile, UI_SIZE } from '@/components/ui-standard';
import { useThemeColors } from '@/hooks/useThemeColors';

type IconName = ComponentProps<typeof MaterialIcons>['name'];

/** The chip's icon circle, and the glyph inside it. */
const CIRCLE = 24;
const GLYPH = 16;
/** A category picture inside a tile. */
const TILE_PICTURE = 32;

interface ChipIconProps {
  testID: string;
  icon?: string;
  /** A one-colour line icon, tinted to the chip's ink; wins over `icon`. */
  lineIcon?: string;
  fallback: IconName;
  tint: string;
  /** A picture's size. */
  circle: number;
  /** A line icon / glyph size; by default in proportion to the circle. */
  glyph?: number;
}

/** The chip's icon: the tinted line icon when there is one, else an image
 * filling the circle for a URL, an emoji/text for a short string, or a
 * MaterialIcons fallback when the category has no icon. */
function ChipIcon({
  testID,
  icon,
  lineIcon,
  fallback,
  tint,
  circle,
  glyph = Math.round((circle * GLYPH) / CIRCLE),
}: Readonly<ChipIconProps>) {
  if (lineIcon) {
    return (
      <Image
        testID={`${testID}-line-icon`}
        source={{ uri: lineIcon }}
        tintColor={tint}
        contentFit="contain"
        accessible={false}
        style={{ width: glyph, height: glyph }}
      />
    );
  }
  if (icon?.startsWith('http')) {
    return (
      <AppImage
        testID={`${testID}-image`}
        source={{ uri: icon }}
        style={{ width: circle, height: circle }}
      />
    );
  }
  if (icon) {
    return (
      <Text testID={`${testID}-emoji`} fontSize={glyph} lineHeight={circle}>
        {icon}
      </Text>
    );
  }
  return <MaterialIcons name={fallback} size={glyph} color={tint} />;
}

interface VibeChipMarkProps {
  testID: string;
  icon?: string;
  lineIcon?: string;
  fallback?: IconName;
  selected: boolean;
  /** Circle diameter; the sub-category pill passes a smaller one. */
  size?: number;
}

/** The icon circle at the left of a vibe chip — shared by the category chip and
 * the sub-category pill (HomeVibeChips). */
export function VibeChipMark({
  testID,
  icon,
  lineIcon,
  fallback = 'category',
  selected,
  size = CIRCLE,
}: Readonly<VibeChipMarkProps>) {
  const { color } = useThemeColors();
  return (
    <YStack
      width={size}
      height={size}
      borderRadius={size / 2}
      overflow="hidden"
      alignItems="center"
      justifyContent="center"
      backgroundColor={selected ? '$surface' : '$soft'}
    >
      <ChipIcon
        testID={testID}
        icon={icon}
        lineIcon={lineIcon}
        fallback={fallback}
        tint={color}
        circle={size}
      />
    </YStack>
  );
}

interface VibeCategoryTabProps {
  testID: string;
  label: string;
  icon?: string;
  lineIcon?: string;
  fallback?: IconName;
  selected: boolean;
  onPress: () => void;
}

/**
 * A top-level category as the Home standard's square tile: the category's
 * line icon (tinted to the tile's ink) above its name — else its picture, its
 * emoji, or a MaterialIcons fallback. Selected = the accent fill. mWeb twin: VibeTab.
 */
export function VibeCategoryTab({
  testID,
  label,
  icon,
  lineIcon,
  fallback = 'category',
  selected,
  onPress,
}: Readonly<VibeCategoryTabProps>) {
  const { color, onPrimary } = useThemeColors();
  return (
    <SquareTile
      testID={testID}
      label={label}
      selected={selected}
      onPress={onPress}
      icon={
        <ChipIcon
          testID={testID}
          icon={icon}
          lineIcon={lineIcon}
          fallback={fallback}
          tint={selected ? onPrimary : color}
          circle={TILE_PICTURE}
          glyph={UI_SIZE.tileGlyph}
        />
      }
    />
  );
}

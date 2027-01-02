import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { isLineIcon } from '@duncit/utils';
import { Text, YStack } from 'tamagui';

import { AppImage } from '@/components/AppImage';
import { SquareTile, UI_SIZE } from '@/components/ui-standard';
import { useThemeColors } from '@/hooks/useThemeColors';

type IconName = ComponentProps<typeof MaterialIcons>['name'];

/** The chip's icon circle, and the glyph inside it. */
const CIRCLE = 24;
const GLYPH = 16;
/** A category picture inside a tile: the admin's icons carry their own margin,
 * so the picture nearly fills the tile. */
const TILE_PICTURE = 56;

interface ChipIconProps {
  testID: string;
  icon?: string;
  fallback: IconName;
  tint: string;
  /** A picture's size. */
  circle: number;
  /** A glyph / emoji size; by default in proportion to the circle. */
  glyph?: number;
}

/** The chip's icon: an image filling the circle for a URL, an emoji/text for a
 * short string, or a MaterialIcons fallback when the category has no icon. The
 * caller picks light or dark (useCategoryDarkIcons). */
function ChipIcon({
  testID,
  icon,
  fallback,
  tint,
  circle,
  glyph = Math.round((circle * GLYPH) / CIRCLE),
}: Readonly<ChipIconProps>) {
  if (icon?.startsWith('http')) {
    return (
      <AppImage
        testID={`${testID}-image`}
        source={{ uri: icon }}
        style={{ width: circle, height: circle }}
        tintColor={isLineIcon(icon) ? tint : undefined}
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
  fallback = 'category',
  selected,
  size = CIRCLE,
}: Readonly<VibeChipMarkProps>) {
  const { accent } = useThemeColors();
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
      <ChipIcon testID={testID} icon={icon} fallback={fallback} tint={accent} circle={size} />
    </YStack>
  );
}

interface VibeCategoryTabProps {
  testID: string;
  label: string;
  icon?: string;
  fallback?: IconName;
  selected: boolean;
  onPress: () => void;
}

/**
 * A top-level category as the Home standard's square tile: the category's
 * picture (light or dark, as the caller picked), its emoji, or a MaterialIcons
 * fallback, its name under it. Selected = the accent fill. mWeb twin: VibeTab.
 */
export function VibeCategoryTab({
  testID,
  label,
  icon,
  fallback = 'category',
  selected,
  onPress,
}: Readonly<VibeCategoryTabProps>) {
  const { accent, onPrimary } = useThemeColors();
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
          fallback={fallback}
          tint={selected ? onPrimary : accent}
          circle={TILE_PICTURE}
          glyph={UI_SIZE.tileGlyph}
        />
      }
    />
  );
}

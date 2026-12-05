import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { categoryTileName } from '@duncit/utils';

import { CategoryMark } from '@/components/CategoryMark';
import { UI_RADIUS, UI_SIZE } from '@/components/ui-standard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { PopIn } from '../motion';
import type { CreatePodHostCategory } from '../create-pod.types';

const CIRCLE = 36;
const MARK = 22;
const CHECK = 20;

interface Props {
  category: CreatePodHostCategory;
  /** The admin-set icon to draw — already its dark-mode or on-accent copy where
   * the admin uploaded one (useCategoryDarkIcons); empty = a generic mark. */
  icon: string;
  selected: boolean;
  /** Clubs this sub-category has where the pod would run; none disables the chip. */
  clubCount: number;
  testID: string;
  onPick: () => void;
}

/** The pill's fill: the accent when picked, see-through on a dashed outline with no club here, else the surface. */
function tileFill(selected: boolean, empty: boolean): string {
  if (selected) return '$primary';
  return empty ? 'transparent' : '$surface';
}

/** One sub-category the host may run the pod in, as a pill in the Home
 * standard: its line icon in a soft circle, its name and how many clubs it has.
 * Picked = the accent fill (icon and text turn to the accent's own ink) with a
 * check that pops in. A chip with no club here keeps full-contrast text on a
 * dashed outline instead of fading, so "No clubs here yet" stays readable
 * (WCAG 1.4.3). mWeb twin: steps/CategoryTile. */
export function CategoryTile({
  category,
  icon,
  selected,
  clubCount,
  testID,
  onPick,
}: Readonly<Props>) {
  const { color, onPrimary } = useThemeColors();
  const { t } = useTranslation();
  const name = categoryTileName(category);
  const empty = clubCount === 0;
  const caption = empty
    ? t('mweb.createPod.categoryNoClubs')
    : t('mweb.createPod.categoryClubs', { count: clubCount });
  const ink = selected ? '$onPrimary' : '$color';
  const fill = tileFill(selected, empty);
  return (
    <XStack
      testID={testID}
      tabIndex={empty ? -1 : 0}
      role="radio"
      aria-label={`${name}, ${caption}`}
      aria-checked={selected}
      aria-disabled={empty}
      accessibilityState={{ checked: selected, disabled: empty }}
      onPress={empty ? undefined : onPick}
      minHeight={UI_SIZE.control}
      paddingLeft={6}
      paddingRight={selected ? 8 : 16}
      gap={8}
      borderRadius={UI_RADIUS.pill}
      borderWidth={1}
      borderStyle={empty ? 'dashed' : 'solid'}
      borderColor={selected ? '$primary' : '$cardBorder'}
      backgroundColor={fill}
      alignItems="center"
      pressStyle={empty ? undefined : PRESS_STYLE.control}
    >
      <YStack
        width={CIRCLE}
        height={CIRCLE}
        borderRadius={CIRCLE / 2}
        backgroundColor={selected ? 'transparent' : '$soft'}
        alignItems="center"
        justifyContent="center"
        overflow="hidden"
        opacity={empty ? 0.6 : 1}
      >
        <CategoryMark
          testID={`${testID}-mark`}
          icon={icon}
          size={MARK}
          tint={selected ? onPrimary : color}
        />
      </YStack>
      <YStack flexShrink={1}>
        <Text fontSize={14} fontWeight="600" color={empty ? '$muted' : ink} numberOfLines={1}>
          {name}
        </Text>
        <Text fontSize={12} color={selected ? '$onPrimary' : '$muted'} numberOfLines={1}>
          {caption}
        </Text>
      </YStack>
      {selected ? (
        <PopIn testID={`${testID}-check`}>
          <MaterialIcons name="check-circle" size={CHECK} color={onPrimary} />
        </PopIn>
      ) : null}
    </XStack>
  );
}

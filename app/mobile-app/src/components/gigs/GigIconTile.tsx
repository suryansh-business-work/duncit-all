import { MaterialIcons } from '@expo/vector-icons';
import { XStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import type { GigIconName } from './gigIcons';

interface Props {
  icon: GigIconName;
  /** Edge of the square. */
  size?: number;
  selected?: boolean;
  /** On a card the tile is tinted; on the page ground it is a surface. */
  tone?: 'tint' | 'surface';
}

/** The rounded square a gig's category or fact is drawn in. mWeb twin: GigIconTile. */
export function GigIconTile({ icon, size = 44, selected = false, tone = 'tint' }: Readonly<Props>) {
  const { accent, muted, onPrimary } = useThemeColors();
  const rest = tone === 'tint' ? '$soft' : '$surface';
  const ink = tone === 'tint' ? accent : muted;
  return (
    <XStack
      width={size}
      height={size}
      flexShrink={0}
      alignItems="center"
      justifyContent="center"
      borderRadius={16}
      backgroundColor={selected ? '$primary' : rest}
      aria-hidden
    >
      <MaterialIcons name={icon} size={22} color={selected ? onPrimary : ink} />
    </XStack>
  );
}

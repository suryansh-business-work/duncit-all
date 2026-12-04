import { useState, type ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { layout } from '@duncit/auth-tokens';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  id: string;
  /** The heading; `null` for the top row, which is never folded. */
  title: string | null;
  rows: readonly { key: string; node: ReactNode }[];
}

/**
 * One group of the Studio — the twin of a Partner sidebar group and of mWeb's
 * StudioMenuGroup: a heading the partner can tap to fold it away, then its rows
 * in one card with hairlines between them.
 */
export function StudioMenuGroup({ id, title, rows }: Readonly<Props>) {
  const { muted } = useThemeColors();
  const [open, setOpen] = useState(true);
  const card = (
    <SurfaceCard testID={`studio-group-${id}`} padding={0} overflow="hidden">
      {rows.map((row, index) => (
        <YStack key={row.key} borderTopWidth={index === 0 ? 0 : 1} borderColor="$borderColor">
          {row.node}
        </YStack>
      ))}
    </SurfaceCard>
  );
  if (title === null) return card;
  return (
    <YStack gap={8}>
      <XStack
        testID={`studio-group-${id}-toggle`}
        role="button"
        aria-label={title}
        aria-expanded={open}
        tabIndex={0}
        onPress={() => setOpen((value) => !value)}
        minHeight={layout.touchTargetIos}
        alignItems="center"
        justifyContent="space-between"
        paddingHorizontal={4}
      >
        <Text
          role="heading"
          fontSize={13}
          fontWeight="600"
          letterSpacing={0.6}
          textTransform="uppercase"
          color="$muted"
        >
          {title}
        </Text>
        <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={20} color={muted} />
      </XStack>
      {open ? card : null}
    </YStack>
  );
}

import { useState, type ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { layout } from '@duncit/auth-tokens';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { RiseItem } from '@/animations/RiseItem';

/** A fold the parent owns and remembers (Recent), shown as a word and a chevron. */
export interface StudioGroupFold {
  open: boolean;
  onToggle: () => void;
  /** The word on the heading: "Hide" while open, "Show" while folded. */
  text: string;
  /** What the button does, for screen readers. */
  label: string;
}

interface Props {
  id: string;
  /** The heading; `null` for the top row, which is never folded. */
  title: string | null;
  rows: readonly { key: string; node: ReactNode }[];
  fold?: StudioGroupFold;
}

/**
 * One group of the Studio — the twin of a Partner sidebar group and of mWeb's
 * StudioMenuGroup: a heading the partner can tap to fold it away, then its rows
 * in one card with hairlines between them.
 */
export function StudioMenuGroup({ id, title, rows, fold }: Readonly<Props>) {
  const { muted } = useThemeColors();
  const [ownOpen, setOwnOpen] = useState(true);
  const open = fold?.open ?? ownOpen;
  const toggle = fold?.onToggle ?? (() => setOwnOpen((value) => !value));
  const card = (
    <SurfaceCard testID={`studio-group-${id}`} padding={0} overflow="hidden">
      {rows.map((row, index) => (
        <RiseItem key={row.key} index={index}>
          <YStack borderTopWidth={index === 0 ? 0 : 1} borderColor="$borderColor">
            {row.node}
          </YStack>
        </RiseItem>
      ))}
    </SurfaceCard>
  );
  if (title === null) return card;
  return (
    <YStack gap={8}>
      <XStack
        testID={`studio-group-${id}-toggle`}
        role="button"
        aria-label={fold?.label ?? title}
        aria-expanded={open}
        tabIndex={0}
        onPress={toggle}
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
        <XStack alignItems="center" gap={4}>
          {fold ? (
            <Text fontSize={14} fontWeight="600" color="$primary">
              {fold.text}
            </Text>
          ) : null}
          <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={20} color={muted} />
        </XStack>
      </XStack>
      {open ? card : null}
    </YStack>
  );
}

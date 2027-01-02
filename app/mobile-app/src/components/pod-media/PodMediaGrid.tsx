import { Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import type { PodMediaLabels } from '@duncit/utils';

import { AppImage } from '@/components/AppImage';
import type { PodMediaItem } from '@/hooks/usePodMediaBoard';
import { PRESS_STYLE } from '@duncit/buttons-native';

/** Square tiles, like the mWeb grid's 1:1 cells. */
const TILE_IMAGE = { width: '100%', aspectRatio: 1 } as const;

interface Props {
  items: readonly PodMediaItem[];
  labels: PodMediaLabels;
  /** Omitted on a read-only strip — the Complete dialog shows, it does not edit. */
  onRemove?: (url: string) => void;
  busy?: boolean;
}

/** Who added a tile — the host or a guest. */
function SourcePill({ label }: Readonly<{ label: string }>) {
  return (
    <XStack
      height={24}
      paddingHorizontal={10}
      alignItems="center"
      borderRadius={999}
      backgroundColor="$surface"
    >
      <Text fontSize={11} fontWeight="700" color="$accent">
        {label}
      </Text>
    </XStack>
  );
}

/**
 * What is on the pod, as a grid of what it looks like. The Tamagui twin of
 * `@duncit/host-pod-actions`' PodMediaGrid (rule 27).
 *
 * Each tile says who added it, because a host looking at forty photos after an
 * evening is deciding whose to keep — and because a guest has to be able to
 * find their own to take it back down.
 */
export function PodMediaGrid({ items, labels, onRemove, busy = false }: Readonly<Props>) {
  if (items.length === 0) {
    return (
      <Text testID="pod-media-empty" fontSize={14} color="$muted">
        {labels.empty}
      </Text>
    );
  }

  return (
    <XStack flexWrap="wrap" gap={8}>
      {items.map((item) => (
        <YStack key={item.url} width="48%" gap={6}>
          <YStack borderRadius={radii.xs} overflow="hidden" backgroundColor="$soft">
            <AppImage
              source={{ uri: item.url }}
              style={TILE_IMAGE}
              recyclingKey={item.url}
              accessibilityLabel={labels.uploadedBy(item.uploaded_by_name)}
            />
            <YStack position="absolute" top={8} left={8}>
              <SourcePill label={item.source === 'HOST' ? labels.byHost : labels.byGuest} />
            </YStack>
          </YStack>
          <XStack alignItems="center" gap={6} minHeight={44}>
            <Text fontSize={12} color="$muted" numberOfLines={1} flex={1}>
              {labels.uploadedBy(item.uploaded_by_name)}
            </Text>
            {onRemove && item.can_remove ? (
              <XStack
                testID={`pod-media-remove-${item.url}`}
                role="button"
                aria-label={labels.remove}
                aria-disabled={busy}
                tabIndex={0}
                minHeight={44}
                alignItems="center"
                opacity={busy ? 0.5 : 1}
                pressStyle={PRESS_STYLE.control}
                onPress={() => {
                  if (!busy) onRemove(item.url);
                }}
              >
                <Text fontSize={13} fontWeight="700" color="$danger">
                  {labels.remove}
                </Text>
              </XStack>
            ) : null}
          </XStack>
        </YStack>
      ))}
    </XStack>
  );
}

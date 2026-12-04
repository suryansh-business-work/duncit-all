import type { ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { LocalityChip } from '@/components/LocalityChip';
import { useThemeColors } from '@/hooks/useThemeColors';

interface ImagePillProps {
  children: ReactNode;
  /** Top-left (the date, 26 tall) or, when omitted, bottom-left (the category, 24). */
  top?: number;
  maxWidth: number;
}

/** A small surface pill over the image — the date and the category. */
export function ImagePill({ children, top, maxWidth }: Readonly<ImagePillProps>) {
  const atTop = top !== undefined;
  return (
    <XStack
      position="absolute"
      top={top}
      bottom={atTop ? undefined : 8}
      left={8}
      maxWidth={maxWidth}
      alignItems="center"
      gap={4}
      height={atTop ? 26 : 24}
      paddingHorizontal={10}
      borderRadius={999}
      backgroundColor="$surface"
    >
      {children}
    </XStack>
  );
}

interface PodCardInfoProps {
  title: string;
  price: string;
  /** "N joining now" ("N Attended" once over); empty hides it. */
  joiningText: string;
  spotsText: string;
  /** The pod is over: a checked-calendar icon instead of the people icon. The
   * caller passes the "N Attended" / "Completed" copy. */
  expired?: boolean;
  /** The place line; empty hides it. */
  subText: string;
  /** The pod's area chip — two clubs can share a name, so the area tells them apart. */
  locality?: string | null;
}

/** The text under the image: who is coming, the title (always two lines tall,
 * so every card in a rail keeps the same image height) with the price beside
 * it, then the place and the area chip. mWeb twin: home-page/PodCardInfo. */
export function PodCardInfo({
  title,
  price,
  joiningText,
  spotsText,
  expired = false,
  subText,
  locality,
}: Readonly<PodCardInfoProps>) {
  const { muted } = useThemeColors();
  return (
    <YStack paddingTop={10} paddingHorizontal={4} paddingBottom={2} gap={4}>
      <XStack alignItems="center" gap={4}>
        <MaterialIcons name={expired ? 'event-available' : 'group'} size={14} color={muted} />
        <Text
          flex={1}
          fontSize={12}
          lineHeight={16}
          fontWeight="500"
          color="$muted"
          numberOfLines={1}
        >
          {joiningText ? (
            <Text color="$success" fontWeight="600">
              {`${joiningText} · `}
            </Text>
          ) : null}
          {spotsText}
        </Text>
      </XStack>
      <XStack alignItems="flex-start" gap={8}>
        <Text
          flex={1}
          minHeight={40}
          fontSize={16}
          lineHeight={20}
          fontWeight="600"
          color="$color"
          numberOfLines={2}
        >
          {title}
        </Text>
        <Text fontSize={18} lineHeight={22} fontWeight="700" color="$color">
          {price}
        </Text>
      </XStack>
      {subText ? (
        <Text fontSize={12} lineHeight={16} fontWeight="500" color="$muted" numberOfLines={1}>
          {subText}
        </Text>
      ) : null}
      <LocalityChip locality={locality} testID="pod-card-locality" />
    </YStack>
  );
}

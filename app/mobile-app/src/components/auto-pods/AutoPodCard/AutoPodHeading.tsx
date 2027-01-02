import type { ReactNode } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { PodThumb } from '@/components/host-manage/PodThumb';

/** The offer's picture and title, with whatever lines sit under it. */
export function AutoPodHeading({
  image,
  title,
  children,
}: Readonly<{ image: string | null; title: string; children: ReactNode }>) {
  return (
    <XStack alignItems="flex-start" gap={12}>
      {image ? <PodThumb uri={image} /> : null}
      <YStack flex={1} gap={2}>
        <Text fontSize={16} fontWeight="700" color="$color" numberOfLines={2}>
          {title}
        </Text>
        {children}
      </YStack>
    </XStack>
  );
}

import type { ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';
import { POD_COVER_RATIO } from '@duncit/utils';

import { WholePicture } from '@/components/WholePicture';
import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  /** The pod's cover; none shows an icon on the soft ground. */
  uri: string | null | undefined;
  testID?: string;
  /** What sits on the photo's top-left corner (the status chip). */
  children: ReactNode;
}

/** The booking's photo across its card, 16:9 and never cut. mWeb twin:
 * PodHistoryCover. */
export function PodHistoryCover({ uri, testID, children }: Readonly<Props>) {
  const { muted } = useThemeColors();
  return (
    <YStack
      testID={testID}
      width="100%"
      aspectRatio={POD_COVER_RATIO}
      overflow="hidden"
      backgroundColor="$soft"
      alignItems="center"
      justifyContent="center"
    >
      {uri ? <WholePicture uri={uri} /> : <MaterialIcons name="event" size={40} color={muted} />}
      <YStack position="absolute" top={12} left={12}>
        {children}
      </YStack>
    </YStack>
  );
}

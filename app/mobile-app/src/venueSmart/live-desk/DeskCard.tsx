import type { ReactNode } from 'react';
import { Text, XStack } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';

import { LoadStates, type LoadStateLike } from '../devices/LoadStates';

interface Props {
  title: string;
  testID: string;
  state: LoadStateLike;
  /** What stands at the end of the title line, such as a count. */
  aside?: ReactNode;
  children: ReactNode;
}

/** One part of Live Desk: its title, then its content or the loading, failed or switched-off state. */
export function DeskCard({ title, testID, state, aside, children }: Readonly<Props>) {
  return (
    <SurfaceCard testID={testID} gap={12}>
      <XStack alignItems="center" justifyContent="space-between" gap={12}>
        <Text role="heading" flex={1} fontSize={18} fontWeight="700" color="$color">
          {title}
        </Text>
        {aside}
      </XStack>
      <LoadStates state={state} testID={testID}>
        {children}
      </LoadStates>
    </SurfaceCard>
  );
}

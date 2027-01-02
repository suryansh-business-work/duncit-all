import type { ReactNode } from 'react';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { RowGroup } from '@/components/host-manage/RowGroup';
import type { PodRequestRow as Row } from '@/hooks/usePodRequests';
import { PodRequestRow } from './PodRequestRow';

interface Props {
  requests: readonly Row[];
  emptyText: string;
  testID: string;
  renderActions?: (request: Row) => ReactNode;
}

/** One card per request, or the one line that says the list is empty. mWeb twin: PodRequestList. */
export function PodRequestList({ requests, emptyText, testID, renderActions }: Readonly<Props>) {
  if (requests.length === 0) {
    return (
      <Text testID={`${testID}-empty`} role="status" fontSize={14} color="$muted">
        {emptyText}
      </Text>
    );
  }
  return (
    <YStack testID={testID} gap={spacing.cardGap}>
      {requests.map((request, index) => (
        <RowGroup key={request.id} place={index}>
          <PodRequestRow request={request} actions={renderActions?.(request)} />
        </RowGroup>
      ))}
    </YStack>
  );
}

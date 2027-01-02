import type { ReactNode } from 'react';
import { Text } from 'tamagui';

import { RowGroup } from '@/components/host-manage/RowGroup';
import type { PodRequestRow as Row } from '@/hooks/usePodRequests';
import { PodRequestRow } from './PodRequestRow';

interface Props {
  requests: readonly Row[];
  emptyText: string;
  testID: string;
  renderActions?: (request: Row) => ReactNode;
}

/** A card of a studio's requests, or the one line that says it is empty. mWeb twin: PodRequestList. */
export function PodRequestList({ requests, emptyText, testID, renderActions }: Readonly<Props>) {
  if (requests.length === 0) {
    return (
      <Text testID={`${testID}-empty`} role="status" fontSize={14} color="$muted">
        {emptyText}
      </Text>
    );
  }
  return (
    <RowGroup testID={testID} rise>
      {requests.map((request) => (
        <PodRequestRow key={request.id} request={request} actions={renderActions?.(request)} />
      ))}
    </RowGroup>
  );
}

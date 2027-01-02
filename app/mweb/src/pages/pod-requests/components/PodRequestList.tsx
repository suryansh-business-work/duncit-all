import type { ReactNode } from 'react';
import { Stack, Typography } from '@mui/material';
import { spacing } from '@duncit/auth-tokens';
import { RISE_CHILDREN_SX } from '../../../components/motion/riseChildren';
import RowGroup from '../../host-manage-page/RowGroup';
import type { PodRequestRowData } from '../queries';
import PodRequestRow from './PodRequestRow';

interface Props {
  requests: readonly PodRequestRowData[];
  /** The list's own empty line. */
  emptyText: string;
  testId: string;
  /** Per-row controls beside the link, e.g. Accept / Decline. */
  renderActions?: (request: PodRequestRowData) => ReactNode;
}

/** One card per Pod Request, or the list's one empty line. */
export default function PodRequestList({ requests, emptyText, testId, renderActions }: Readonly<Props>) {
  if (requests.length === 0) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary', py: 1 }} data-testid={`${testId}-empty`}>
        {emptyText}
      </Typography>
    );
  }
  return (
    <Stack data-testid={testId} sx={{ gap: `${spacing.cardGap}px`, ...RISE_CHILDREN_SX }}>
      {requests.map((request) => (
        <RowGroup key={request.id} rise={false}>
          <PodRequestRow request={request} actions={renderActions?.(request)} />
        </RowGroup>
      ))}
    </Stack>
  );
}

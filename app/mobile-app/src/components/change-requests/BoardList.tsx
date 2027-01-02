import { Text, YStack } from 'tamagui';
import type { PodChangeRow } from '@duncit/utils';

import { GroupLabel } from '@/components/GroupLabel';
import { NoticeCard } from '@/components/attendance/NoticeCard';
import { ChangeRequestCard } from '@/components/change-requests/ChangeRequestCard';

/** A titled list with its own empty line. Hoisted (never a nested component). */
export function BoardList({
  title,
  subtitle,
  emptyText,
  rows,
  testID,
  busy,
  when,
  filedOn,
  onApprove,
  onPass,
  onWithdraw,
  onOpen,
}: Readonly<{
  title: string;
  subtitle?: string;
  emptyText: string;
  rows: readonly PodChangeRow[];
  testID: string;
  busy: boolean;
  when: (iso: string) => string;
  filedOn: (iso: string) => string;
  onApprove?: (row: PodChangeRow) => void;
  onPass?: (row: PodChangeRow) => void;
  onWithdraw?: (row: PodChangeRow) => void;
  /** Opens a row's pod; a row with no public page gets no link. */
  onOpen?: (row: PodChangeRow) => void;
}>) {
  return (
    <YStack testID={testID} gap={12}>
      <YStack gap={8}>
        <GroupLabel testID={`${testID}-title`} title={title} />
        {subtitle ? (
          <Text testID={`${testID}-subtitle`} fontSize={13} color="$muted">
            {subtitle}
          </Text>
        ) : null}
      </YStack>
      {rows.length === 0 ? (
        <NoticeCard tone="info" title={emptyText} />
      ) : (
        rows.map((row) => (
          <ChangeRequestCard
            key={row.id}
            row={row}
            testID={`${testID}-${row.id}`}
            when={when(row.pod.pod_date_time)}
            filedOn={filedOn(row.created_at)}
            slot={row.offer?.slot_start_at ? filedOn(row.offer.slot_start_at) : undefined}
            busy={busy}
            onOpen={onOpen && row.pod.club_slug && row.pod.pod_slug ? () => onOpen(row) : undefined}
            onApprove={onApprove ? () => onApprove(row) : undefined}
            onPass={onPass ? () => onPass(row) : undefined}
            onWithdraw={onWithdraw ? () => onWithdraw(row) : undefined}
          />
        ))
      )}
    </YStack>
  );
}

import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import {
  attendanceProgress,
  earningsNoticeFor,
  showsCompleteDeadline,
  type PodAttendanceBoard,
  type PodAttendanceLabels,
  type PodAttendanceLock,
} from '@duncit/utils';

import { NoticeCard } from '@/components/attendance/NoticeCard';
import { SurfaceCard } from '@/components/SurfaceCard';

/**
 * The summary card: how far through the roster the host is, why marking matters
 * and the time left. The headline counts PEOPLE, because eight seats on one
 * booking are eight attendees and the payout is split on them; the bookings
 * count sits under it. Word-for-word the mWeb twin.
 */
export function AttendanceSummary({
  board,
  labels,
  formatDateTime,
}: Readonly<{
  board: PodAttendanceBoard;
  labels: PodAttendanceLabels;
  formatDateTime: (iso: string) => string;
}>) {
  const percent = attendanceProgress(board);
  const earnings = board.can_mark ? earningsNoticeFor(board, labels) : null;
  // `showsCompleteDeadline` is false without a date, and past the window.
  const deadlineAt = showsCompleteDeadline(board) ? board.complete_deadline : null;
  const bookings = labels.bookingsSummary(board.marked_count, board.total_count);
  const complete = board.total_count > 0 && board.marked_count === board.total_count;

  return (
    <SurfaceCard gap={spacing.sm} testID="attendance-summary">
      <Text fontSize={19} fontWeight="700" color="$color">
        {labels.summary(board.marked_seats, board.total_seats)}
      </Text>
      <Text testID="attendance-summary-chip" fontSize={14} color="$muted">
        {earnings ? `${bookings} · ${earnings.title}` : bookings}
      </Text>
      <YStack height={8} borderRadius={999} backgroundColor="$primarySoft" overflow="hidden">
        <YStack
          height={8}
          borderRadius={999}
          width={`${percent}%`}
          backgroundColor={complete ? '$success' : '$primary'}
        />
      </YStack>
      {earnings ? (
        <Text testID="attendance-earnings-note" fontSize={13} color="$muted" lineHeight={18}>
          {earnings.body}
        </Text>
      ) : null}
      {deadlineAt ? (
        <YStack testID="attendance-deadline-note" gap={spacing.xs}>
          <Text fontSize={14} fontWeight="700" color="$warning">
            {labels.deadlineTitle(formatDateTime(deadlineAt))}
          </Text>
          <Text fontSize={13} color="$muted" lineHeight={18}>
            {labels.deadlineBody(board.complete_timeout_hours)}
          </Text>
        </YStack>
      ) : null}
    </SurfaceCard>
  );
}

/** The roster is closed and nothing on it can move. */
export function LockedNotice({
  lock,
  labels,
}: Readonly<{ lock: PodAttendanceLock; labels: PodAttendanceLabels }>) {
  return (
    <NoticeCard
      testID="attendance-locked-note"
      tone="warning"
      icon="lock"
      title={labels.lockedTitle(lock)}
      body={labels.lockedBody(lock)}
    />
  );
}

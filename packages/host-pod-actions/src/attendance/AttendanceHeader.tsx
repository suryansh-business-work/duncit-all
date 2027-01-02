import { Box, LinearProgress, Stack, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import {
  attendanceProgress,
  canDirectMark,
  earningsNoticeFor,
  showsCompleteDeadline,
  type PodAttendanceBoard,
  type PodAttendanceLabels,
} from '@duncit/utils';
import AttendanceSummary from './AttendanceSummary';
import DirectMarkCta from './DirectMarkCta';
import { DeadlineNotice, EarningsNotice, LockedNotice } from './AttendanceNotices';

interface Props {
  board: PodAttendanceBoard;
  labels: PodAttendanceLabels;
  formatDateTime: (iso: string) => string;
  onDirect: () => void;
}

/** The host's clock, while there is still one to beat. It carries the date
 * rather than a boolean: `showsCompleteDeadline` is false without one. */
const deadlineOf = (board: PodAttendanceBoard) =>
  showsCompleteDeadline(board) ? board.complete_deadline : null;

/** Everything above the roster on a console: summary, the notes and, for a
 * Club Admin, the by-name door. */
export default function AttendanceHeader({
  board,
  labels,
  formatDateTime,
  onDirect,
}: Readonly<Props>) {
  const earnings = earningsNoticeFor(board, labels);
  const deadlineAt = deadlineOf(board);
  return (
    <>
      <AttendanceSummary board={board} labels={labels} />
      {board.can_mark ? (
        <EarningsNotice title={earnings.title} body={earnings.body} />
      ) : (
        <LockedNotice lock={board.lock} labels={labels} />
      )}
      {canDirectMark(board) && <DirectMarkCta label={labels.directCta} onOpen={onDirect} />}
      {deadlineAt && (
        <DeadlineNotice
          labels={labels}
          when={formatDateTime(deadlineAt)}
          hours={board.complete_timeout_hours}
        />
      )}
    </>
  );
}

/**
 * The calm summary card (mWeb; native twin: AttendanceSummary): how far the
 * roster is, why marking matters and the time left, in one block.
 */
export function CalmAttendanceCard({
  board,
  labels,
  formatDateTime,
}: Readonly<Omit<Props, 'onDirect'>>) {
  const complete = board.total_count > 0 && board.marked_count === board.total_count;
  const earnings = board.can_mark ? earningsNoticeFor(board, labels) : null;
  const deadlineAt = deadlineOf(board);
  const bookings = labels.bookingsSummary(board.marked_count, board.total_count);
  return (
    <Stack
      spacing={1}
      data-testid="attendance-summary"
      sx={{ bgcolor: 'background.paper', borderRadius: `${radii.xl}px`, p: 2 }}
    >
      <Typography variant="h6" component="p" sx={{ fontWeight: 700 }}>
        {labels.summary(board.marked_seats, board.total_seats)}
      </Typography>
      <Typography
        variant="body2"
        data-testid="attendance-summary-chip"
        sx={{ color: 'text.secondary' }}
      >
        {earnings ? `${bookings} · ${earnings.title}` : bookings}
      </Typography>
      <LinearProgress
        variant="determinate"
        value={attendanceProgress(board)}
        color={complete ? 'success' : 'primary'}
        aria-label={labels.pageTitle}
        data-testid="attendance-summary-progress"
        sx={{ height: 8, borderRadius: `${radii.pill}px` }}
      />
      {earnings && (
        <Typography
          variant="caption"
          data-testid="attendance-earnings-note"
          sx={{ color: 'text.secondary' }}
        >
          {earnings.body}
        </Typography>
      )}
      {deadlineAt && (
        <Box data-testid="attendance-deadline-note">
          <Typography variant="body2" sx={{ color: 'warning.main', fontWeight: 700 }}>
            {labels.deadlineTitle(formatDateTime(deadlineAt))}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {labels.deadlineBody(board.complete_timeout_hours)}
          </Typography>
        </Box>
      )}
    </Stack>
  );
}

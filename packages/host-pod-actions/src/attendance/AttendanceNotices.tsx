import { Alert, AlertTitle } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import type { PodAttendanceLabels, PodAttendanceLock } from '@duncit/utils';

/**
 * Why marking matters.
 *
 * Deliberately an `info` alert pinned at the top rather than a footnote: the
 * host is not being warned about a risk, they are being told the rule they are
 * paid by, and it has to be read before the roster rather than after it. The
 * caller picks the words with `earningsNoticeFor` — a free pod has no payout.
 */
export function EarningsNotice({
  title,
  body,
}: Readonly<{ title: string; body: string }>) {
  return (
    <Alert severity="info" data-testid="attendance-earnings-note">
      <AlertTitle sx={{ fontWeight: 800 }}>{title}</AlertTitle>
      {body}
    </Alert>
  );
}

/**
 * How long the host still has.
 *
 * A `warning`, not an `info`: this is the one thing on the page that costs the
 * host money by being ignored. Rendered only while the window is still open and
 * only to the host (`showsCompleteDeadline`) — once it has passed, the EXPIRED
 * `LockedNotice` below says the same thing in the past tense.
 */
export function DeadlineNotice({
  labels,
  when,
  hours,
}: Readonly<{ labels: PodAttendanceLabels; when: string; hours: number }>) {
  return (
    <Alert severity="warning" data-testid="attendance-deadline-note">
      <AlertTitle sx={{ fontWeight: 800 }}>{labels.deadlineTitle(when)}</AlertTitle>
      {labels.deadlineBody(hours)}
    </Alert>
  );
}

/** The roster is closed and nothing on it can move. */
export function LockedNotice({
  lock,
  labels,
}: Readonly<{ lock: PodAttendanceLock; labels: PodAttendanceLabels }>) {
  return (
    <Alert severity="warning" data-testid="attendance-locked-note">
      <AlertTitle sx={{ fontWeight: 800 }}>{labels.lockedTitle(lock)}</AlertTitle>
      {labels.lockedBody(lock)}
    </Alert>
  );
}

/** The bottom call to action — the scanner is still the fastest way in. */
export function ScanCta({
  labels,
  onScan,
  icon,
}: Readonly<{ labels: PodAttendanceLabels; onScan: () => void; icon: React.ReactElement }>) {
  return (
    <DuncitButton
      fullWidth
      size="large"
      variant="contained"
      startIcon={icon}
      onClick={onScan}
      data-testid="attendance-scan-cta"
      sx={{ borderRadius: 999, fontWeight: 800, py: 1.5 }}
    >
      {labels.scanCta}
    </DuncitButton>
  );
}

import { useState } from 'react';
import { Alert, CircularProgress, Divider, Stack, Typography } from '@mui/material';
import QrCodeScannerIcon from '@mui/icons-material/QrCodeScanner';
import { DuncitButton } from '@duncit/buttons';
import {
  canDirectMark,
  canScanTickets,
  splitAttendance,
  type PodAttendanceLabels,
} from '@duncit/utils';
import AttendanceDialogs from './AttendanceDialogs';
import AttendanceHeader, { CalmAttendanceCard } from './AttendanceHeader';
import DirectMarkCta from './DirectMarkCta';
import RosterSection from './RosterSection';
import { LockedNotice, ScanCta } from './AttendanceNotices';
import ClubAdminHelpCard from './ClubAdminHelpCard';
import TicketScanDialog from '../ticket-scan/TicketScanDialog';
import { useAttendanceBoard } from './useAttendanceBoard';

interface Props {
  podId: string;
  labels: PodAttendanceLabels;
  formatDateTime: (iso: string) => string;
  notifySuccess: (message: string) => void;
  notifyError: (message: string) => void;
  /** The member web's calm look: one summary card, the scanner on top and each
   * roster in one card. A console leaves it out and keeps its own. */
  appearance?: 'calm';
}

/**
 * The attendance roster: who is marked, who is not, and the one action that
 * changes it.
 *
 * This used to live inside the Complete-pod dialog, under a money preview,
 * where the only way to mark anybody was a Scan button on each unmarked line —
 * so a host who could not scan had no path at all, and the list they were
 * reading was three levels deep in a form about something else. It is its own
 * surface now: marked and unmarked are separated, every row carries its own
 * action, and the scanner is one deliberate button at the bottom rather than
 * the only door.
 */
export default function PodAttendanceView({
  podId,
  labels,
  formatDateTime,
  notifySuccess,
  notifyError,
  appearance,
}: Readonly<Props>) {
  const api = useAttendanceBoard(podId, notifySuccess, notifyError);
  const [scanOpen, setScanOpen] = useState(false);
  const { board } = api;

  if (api.loading) {
    return (
      <Stack
        data-testid="attendance-view-loading"
        sx={{
          alignItems: "center",
          py: 4
        }}>
        <CircularProgress size={22} />
      </Stack>
    );
  }

  if (!board) {
    return (
      <Stack spacing={1.5} data-testid="attendance-view-error" sx={{
        alignItems: "flex-start"
      }}>
        <Alert severity="error">{api.errorText}</Alert>
        <DuncitButton
          onClick={api.refetch}
          variant="outlined"
          data-testid="attendance-retry"
          sx={{ borderRadius: 999 }}
        >
          {labels.retry}
        </DuncitButton>
      </Stack>
    );
  }

  const { marked, unmarked } = splitAttendance(board.rows);
  // Hoisted out of the JSX so the conditional sits at nesting 0 (Sonar S3358).
  const onMark = board.can_mark ? api.startMark : undefined;
  // A virtual pod's door is the meeting link, so there is nothing to scan.
  const showScan = canScanTickets(board);
  const calm = appearance === 'calm';
  const scanCta = showScan && (
    <ScanCta labels={labels} onScan={() => setScanOpen(true)} icon={<QrCodeScannerIcon />} />
  );

  return (
    <Stack spacing={2} data-testid="pod-attendance-view">
      {calm ? (
        <>
          <CalmAttendanceCard board={board} labels={labels} formatDateTime={formatDateTime} />
          {!board.can_mark && <LockedNotice lock={board.lock} labels={labels} />}
          {scanCta}
          {/* On EVERY pod a Club Admin may still write to, empty roster included. */}
          {canDirectMark(board) && (
            <DirectMarkCta label={labels.directCta} onOpen={api.openDirect} calm />
          )}
        </>
      ) : (
        <AttendanceHeader
          board={board}
          labels={labels}
          formatDateTime={formatDateTime}
          onDirect={api.openDirect}
        />
      )}

      {board.rows.length === 0 && (
        <Typography variant="body2" data-testid="attendance-empty-roster" sx={{
          color: "text.secondary"
        }}>
          {labels.emptyRoster}
        </Typography>
      )}

      <RosterSection
        testID="attendance-unmarked"
        heading={labels.unmarkedHeading}
        rows={unmarked}
        labels={labels}
        canMark={board.can_mark}
        viewer={board.viewer}
        busyId={api.busyId}
        formatDateTime={formatDateTime}
        onMark={onMark}
        calm={calm}
      />
      {unmarked.length === 0 && board.rows.length > 0 && (
        <Alert severity="success" data-testid="attendance-all-marked">
          {labels.allMarked}
        </Alert>
      )}
      {!calm && marked.length > 0 && unmarked.length > 0 && <Divider />}
      <RosterSection
        testID="attendance-marked"
        heading={labels.markedHeading}
        rows={marked}
        labels={labels}
        canMark={board.can_mark}
        viewer={board.viewer}
        busyId={api.busyId}
        formatDateTime={formatDateTime}
        calm={calm}
      />

      {/* Only the host has a door to scan at (a virtual pod has none); a Club
          Admin reading the same board is fixing a record after the fact.
          The dialog is MOUNTED behind the same condition, not merely left
          closed: it reads the host-actions config, which only a surface with a
          host area supplies — so mounting it unconditionally threw the whole
          board away on every surface that has no scanner to configure.
          Closing it re-reads the board, so a guest scanned at the door moves
          into the marked list behind it — the roster and the counts can never
          be one scan out of date. */}
      {showScan && (
        <>
          {!calm && scanCta}
          <TicketScanDialog
            pod={scanOpen ? { id: board.pod_id, pod_title: board.pod_title } : null}
            onClose={() => {
              setScanOpen(false);
              api.refetch();
            }}
          />
        </>
      )}

      {/* Only useful to a host who has run out of options — a Club Admin
          reading their own section does not need their own phone number. */}
      {board.viewer === 'HOST' && (
        <ClubAdminHelpCard admins={board.club_admins} labels={labels} calm={calm} />
      )}

      <AttendanceDialogs podId={podId} labels={labels} api={api} />
    </Stack>
  );
}

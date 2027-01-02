import { Divider, Stack, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import type {
  PodAttendanceLabels,
  PodAttendanceRow as AttendanceRowData,
  PodAttendanceViewer,
} from '@duncit/utils';
import AttendanceRow from './AttendanceRow';

/**
 * One list section — marked, or still to do.
 *
 * Its own file rather than a second component inside the page: the page is at
 * the 200-line ceiling the project sets for a `.tsx`, and this is the part of
 * it that is genuinely reusable between the two lists.
 */
export default function RosterSection({
  testID,
  heading,
  rows,
  labels,
  canMark,
  viewer,
  busyId,
  formatDateTime,
  onMark,
  calm,
}: Readonly<{
  /** Distinct per list — the page renders the unmarked and the marked roster. */
  testID: string;
  heading: string;
  rows: AttendanceRowData[];
  labels: PodAttendanceLabels;
  canMark: boolean;
  viewer: PodAttendanceViewer;
  busyId: string;
  formatDateTime: (iso: string) => string;
  onMark?: (row: AttendanceRowData) => void;
  calm?: boolean;
}>) {
  if (rows.length === 0) return null;
  const items = rows.map((row) => (
    <AttendanceRow
      key={row.membership_id}
      row={row}
      labels={labels}
      canMark={canMark}
      viewer={viewer}
      busy={busyId === row.membership_id}
      formatDateTime={formatDateTime}
      onMark={onMark}
      calm={calm}
    />
  ));
  return (
    <Stack spacing={1} data-testid={testID}>
      <Typography
        variant={calm ? 'h6' : 'overline'}
        component={calm ? 'h2' : 'span'}
        data-testid={`${testID}-count`}
        sx={{ fontWeight: 800, color: calm ? 'text.primary' : 'text.secondary' }}
      >
        {heading} · {rows.length}
      </Typography>
      {calm ? (
        <Stack
          divider={<Divider />}
          sx={{ bgcolor: 'background.paper', borderRadius: `${radii.xl}px`, px: 2, py: 0.5 }}
        >
          {items}
        </Stack>
      ) : (
        items
      )}
    </Stack>
  );
}

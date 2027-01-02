import { Alert, Stack, Typography } from '@mui/material';
import type { PodChangeRow } from '@duncit/utils';
import ChangeRequestCard from '../ChangeRequestCard';

const MEMBER_TITLE_SX = {
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: '0.05em',
  textTransform: 'uppercase',
  color: 'text.secondary',
} as const;

/** A titled list with its own empty line. Hoisted (S6478). */
export default function BoardList({
  testId,
  title,
  subtitle,
  emptyText,
  rows,
  busy,
  member,
  onApprove,
  onPass,
  onWithdraw,
  onOpen,
}: Readonly<{
  testId: string;
  title: string;
  subtitle?: string;
  emptyText: string;
  rows: readonly PodChangeRow[];
  busy: boolean;
  /** The mWeb look: a small capital label, as on native. */
  member?: boolean;
  onApprove?: (row: PodChangeRow) => void;
  onPass?: (row: PodChangeRow) => void;
  onWithdraw?: (row: PodChangeRow) => void;
  /** Opens a row's pod; a row with no public page gets no link. */
  onOpen?: (row: PodChangeRow) => void;
}>) {
  return (
    <Stack data-testid={testId} spacing={1}>
      <Stack>
        <Typography
          data-testid={`${testId}-title`}
          component="h2"
          variant="subtitle1"
          sx={member ? MEMBER_TITLE_SX : { fontWeight: 800 }}
        >
          {title}
        </Typography>
        {subtitle && (
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {subtitle}
          </Typography>
        )}
      </Stack>
      {rows.length === 0 ? (
        <Alert data-testid={`${testId}-empty`} severity="info">{emptyText}</Alert>
      ) : (
        rows.map((row) => (
          <ChangeRequestCard
            key={row.id}
            testId={`${testId}-${row.id}`}
            row={row}
            busy={busy}
            member={member}
            onOpen={onOpen && row.pod.club_slug && row.pod.pod_slug ? () => onOpen(row) : undefined}
            onApprove={onApprove ? () => onApprove(row) : undefined}
            onPass={onPass ? () => onPass(row) : undefined}
            onWithdraw={onWithdraw ? () => onWithdraw(row) : undefined}
          />
        ))
      )}
    </Stack>
  );
}

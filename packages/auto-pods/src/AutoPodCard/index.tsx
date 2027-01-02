import { useState, type ReactNode } from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { DuncitButton } from '@duncit/buttons';
import {
  autoPodCityLabel,
  autoPodMissingRoles,
  autoPodRoleEarnings,
  coverImageUrl,
  type AutoPodRole,
  type AutoPodRow,
  type AutoPodLabels,
} from '@duncit/utils';
import { AutoPodExpiryNote } from '../AutoPodExpiryNote';
import { AutoPodDetailsSheet } from './AutoPodDetailsSheet';
import { AutoPodEarningLine } from './AutoPodEarningLine';
import { AutoPodHeading } from './AutoPodHeading';

export interface AutoPodCardProps {
  row: AutoPodRow;
  /**
   * Whose queue this card is in. Each role is paid for something different, so
   * the "You could earn" line reads that role's own figure — a venue used to be
   * shown the HOST's payout, which is a different number entirely.
   */
  role: AutoPodRole;
  labels: AutoPodLabels;
  /** Formats the slot window in the viewer's configured date/time settings. */
  formatWhen: (iso: string) => string;
  /** Formats money in the viewer's currency. */
  formatMoney: (amount: number) => string;
  /** The role's primary button — the caller owns the action. */
  action?: ReactNode;
  /** The "View Potential Earnings" control, beside the earnings line. */
  earningsAction?: ReactNode;
  /** Already enrolled: the card says who it still waits on, and the sheet has no button. */
  mine?: boolean;
  /** What this viewer worked out in that dialog — it wins over the server's. */
  earnings?: number | null;
}

const firstImage = (row: AutoPodRow): string | null =>
  coverImageUrl(row.pod_images_and_videos) ?? null;

/**
 * One Auto Pod, as every role sees it: the picture, when and where, what this
 * viewer could earn, the countdown and the button. Everything else — the
 * enrolments, city, price and spots — is one tap away in the details sheet.
 * The card is role-agnostic; only the button differs, which is why the caller
 * passes it in rather than the card branching per role.
 */
export function AutoPodCard({
  row,
  role,
  labels,
  formatWhen,
  formatMoney,
  action,
  earningsAction,
  earnings,
  mine = false,
}: Readonly<AutoPodCardProps>) {
  const [open, setOpen] = useState(false);
  const image = firstImage(row);
  const missing = autoPodMissingRoles(row);
  const venue = row.venue_claim;
  const city = autoPodCityLabel(row.location);
  const cityLine = city ? labels.pinnedTo(city) : labels.unpinned;
  const placeLine = row.pod_mode === 'VIRTUAL' ? labels.virtualPod : cityLine;
  const lines = venue ? [formatWhen(venue.pod_date_time), venue.venue_name] : [placeLine];
  const earning = autoPodRoleEarnings(row, role, earnings);
  // "You could earn ₹1,500" — or just "You could earn" until this viewer has
  // priced the pod in the calculator.
  const earningText = earning === null ? labels.earningsUnknown : labels.expectedEarnings(formatMoney(earning));
  // A tap on a button in the sheet runs it, then puts the sheet away.
  const dismissing = (node: ReactNode) =>
    node ? <Box role="presentation" onClick={() => setOpen(false)}>{node}</Box> : null;

  return (
    <Card variant="outlined" data-testid={`auto-pod-card-${row.id}`} sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, flexGrow: 1 }}>
        <AutoPodHeading image={image} title={row.pod_title}>
          {lines.map((line) => (
            <Typography key={line} variant="body2" sx={{ color: 'text.secondary' }}>
              {line}
            </Typography>
          ))}
        </AutoPodHeading>
        <AutoPodEarningLine testId="auto-pod-earnings" text={earningText} action={earningsAction} />
        <AutoPodExpiryNote expiresAt={row.expires_at} labels={labels} />
        {mine && missing.length > 0 ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {labels.waitingFor(missing)}
          </Typography>
        ) : null}
        <Box sx={{ mt: 'auto' }}>{action}</Box>
        <DuncitButton variant="text" onClick={() => setOpen(true)} data-testid={`auto-pod-details-${row.id}`} sx={{ minHeight: 44 }}>
          {labels.viewDetails}
        </DuncitButton>
      </CardContent>
      {open ? (
        <AutoPodDetailsSheet
          row={row}
          image={image}
          labels={labels}
          formatWhen={formatWhen}
          formatMoney={formatMoney}
          onClose={() => setOpen(false)}
          footer={
            <>
              <AutoPodEarningLine testId="auto-pod-sheet-earnings" text={earningText} action={dismissing(earningsAction)} />
              {mine ? null : dismissing(action)}
            </>
          }
        />
      ) : null}
    </Card>
  );
}

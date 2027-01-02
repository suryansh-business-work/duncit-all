import { useState, type ReactNode } from 'react';
import { Text, YStack } from 'tamagui';
import {
  autoPodCityLabel,
  autoPodMissingRoles,
  autoPodRoleEarnings,
  coverImageUrl,
  type AutoPodLabels,
  type AutoPodRole,
  type AutoPodRow,
} from '@duncit/utils';

import { AutoPodExpiryNote } from '@/components/auto-pods/AutoPodExpiryNote';
import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';

import { AutoPodDetailsSheet } from './AutoPodDetailsSheet';
import { AutoPodEarningLine } from './AutoPodEarningLine';
import { AutoPodHeading } from './AutoPodHeading';

interface Props {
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
  /**
   * The role's primary button — the caller owns the action. It is handed
   * `dismiss`, which puts the details sheet away before the caller opens its own.
   */
  action?: (dismiss: () => void) => ReactNode;
  /** The "View Potential Earnings" control, beside the earnings line. */
  earningsAction?: (dismiss: () => void) => ReactNode;
  /** Already enrolled: the card says who it still waits on, and the sheet has no button. */
  mine?: boolean;
  /** What this viewer worked out in that sheet — it wins over the server's. */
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
 *
 * The Tamagui twin of `@duncit/auto-pods`' `AutoPodCard` (rule 27).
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
}: Readonly<Props>) {
  const [open, setOpen] = useState(false);
  const dismiss = () => setOpen(false);
  const image = firstImage(row);
  const missing = autoPodMissingRoles(row);
  const venue = row.venue_claim;
  const city = autoPodCityLabel(row.location);
  const cityLine = city ? labels.pinnedTo(city) : labels.unpinned;
  const placeLine = row.pod_mode === 'VIRTUAL' ? labels.virtualPod : cityLine;
  const lines = venue ? [formatWhen(venue.pod_date_time), venue.venue_name] : [placeLine];
  const earning = autoPodRoleEarnings(row, role, earnings);
  // "You could earn 1,500" — or just "You could earn" until this viewer has
  // priced the pod in the calculator.
  const earningText =
    earning === null ? labels.earningsUnknown : labels.expectedEarnings(formatMoney(earning));

  return (
    <SurfaceCard testID={`auto-pod-card-${row.id}`} padding={16}>
      <YStack gap={12}>
        <AutoPodHeading image={image} title={row.pod_title}>
          {lines.map((line) => (
            <Text key={line} fontSize={13} color="$muted">
              {line}
            </Text>
          ))}
        </AutoPodHeading>
        <AutoPodEarningLine
          testID="auto-pod-earnings"
          text={earningText}
          action={earningsAction?.(dismiss)}
        />
        <AutoPodExpiryNote expiresAt={row.expires_at} labels={labels} />
        {mine && missing.length > 0 ? (
          <Text fontSize={13} color="$muted">
            {labels.waitingFor(missing)}
          </Text>
        ) : null}
        {action?.(dismiss)}
        <DuncitButton
          testID={`auto-pod-details-${row.id}`}
          label={labels.viewDetails}
          onPress={() => setOpen(true)}
          variant="ghost"
          fullWidth
        />
      </YStack>
      {open ? (
        <AutoPodDetailsSheet
          row={row}
          labels={labels}
          formatWhen={formatWhen}
          formatMoney={formatMoney}
          onClose={dismiss}
          footer={
            <>
              <AutoPodEarningLine
                testID="auto-pod-sheet-earnings"
                text={earningText}
                action={earningsAction?.(dismiss)}
              />
              {mine ? null : action?.(dismiss)}
            </>
          }
        />
      ) : null}
    </SurfaceCard>
  );
}

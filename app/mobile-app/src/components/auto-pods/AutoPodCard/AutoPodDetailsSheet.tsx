import type { ReactNode } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import {
  autoPodCityLabel,
  autoPodMissingRoles,
  autoPodPriced,
  type AutoPodLabels,
  type AutoPodRow,
} from '@duncit/utils';

import { AutoPodExpiryNote } from '@/components/auto-pods/AutoPodExpiryNote';
import { AutoPodTicksRow } from '@/components/auto-pods/AutoPodTicksRow';
import { DuncitDialog } from '@/components/DuncitDialog';
import { useThemeColors } from '@/hooks/useThemeColors';

import { DetailLine, ModeTag } from './AutoPodCardParts';

interface Props {
  row: AutoPodRow;
  labels: AutoPodLabels;
  formatWhen: (iso: string) => string;
  formatMoney: (amount: number) => string;
  /** The earnings line and the role's button, as the card draws them. */
  footer: ReactNode;
  onClose: () => void;
}

/** A label on the left, its figure on the right. */
function Fact({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <XStack justifyContent="space-between" gap={16}>
      <Text fontSize={14} color="$muted">
        {label}
      </Text>
      <Text flexShrink={1} textAlign="right" fontSize={14} fontWeight="700" color="$color">
        {value}
      </Text>
    </XStack>
  );
}

/**
 * Everything about one offer, in a bottom sheet behind the card's "View
 * details". The Tamagui twin of `@duncit/auto-pods`' `AutoPodDetailsSheet`.
 */
export function AutoPodDetailsSheet({
  row,
  labels,
  formatWhen,
  formatMoney,
  footer,
  onClose,
}: Readonly<Props>) {
  const { muted } = useThemeColors();
  const virtual = row.pod_mode === 'VIRTUAL';
  const venue = row.venue_claim;
  const city = autoPodCityLabel(row.location);
  const missing = autoPodMissingRoles(row);
  const subtitle = row.category_name
    ? `${row.auto_pod_no} · ${row.category_name}`
    : row.auto_pod_no;

  return (
    <DuncitDialog
      open
      onClose={onClose}
      testID={`auto-pod-sheet-${row.id}`}
      title={row.pod_title}
      subtitle={subtitle}
      closeLabel={labels.closeAria}
      footer={<YStack gap={10}>{footer}</YStack>}
    >
      <YStack gap={14}>
        <ModeTag virtual={virtual} label={virtual ? labels.modeVirtual : labels.modePhysical} />
        <AutoPodTicksRow row={row} labels={labels} />
        <YStack gap={6}>
          <DetailLine
            icon="location-city"
            value={city ? labels.pinnedTo(city) : labels.unpinned}
            tint={muted}
          />
          {virtual ? <DetailLine icon="videocam" value={labels.virtualPod} tint={muted} /> : null}
          {venue ? (
            <>
              <DetailLine icon="place" value={venue.venue_name} tint={muted} />
              <DetailLine icon="event" value={formatWhen(venue.pod_date_time)} tint={muted} />
            </>
          ) : null}
        </YStack>
        {/* The template carries no price: until a host sets one the sheet says who will. */}
        {autoPodPriced(row) ? (
          <YStack gap={6}>
            <Fact label={labels.priceLabel} value={formatMoney(row.pod_amount)} />
            <Fact label={labels.spotsLabel} value={String(row.no_of_spots)} />
          </YStack>
        ) : (
          <Text testID="auto-pod-priced-by-host" fontSize={13} color="$muted">
            {labels.pricedByHost}
          </Text>
        )}
        {missing.length > 0 ? (
          <Text fontSize={13} color="$muted">
            {labels.waitingFor(missing)}
          </Text>
        ) : null}
        <AutoPodExpiryNote expiresAt={row.expires_at} labels={labels} />
      </YStack>
    </DuncitDialog>
  );
}

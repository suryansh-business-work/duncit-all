import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Drawer from '@mui/material/Drawer';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import PlaceIcon from '@mui/icons-material/Place';
import EventIcon from '@mui/icons-material/Event';
import LocationCityIcon from '@mui/icons-material/LocationCity';
import VideocamIcon from '@mui/icons-material/Videocam';
import {
  autoPodCityLabel,
  autoPodMissingRoles,
  autoPodPriced,
  type AutoPodLabels,
  type AutoPodRow,
} from '@duncit/utils';
import { AutoPodExpiryNote } from '../AutoPodExpiryNote';
import { AutoPodTicks } from '../AutoPodTicks';
import { AutoPodHeading } from './AutoPodHeading';
import { DetailLine } from './DetailLine';

export interface AutoPodDetailsSheetProps {
  row: AutoPodRow;
  image: string | null;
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
    <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between' }}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      <Typography variant="body2" sx={{ fontWeight: 700 }}>
        {value}
      </Typography>
    </Stack>
  );
}

/**
 * Everything about one offer, in a bottom sheet behind the card's "View
 * details": the enrolments, the city, venue and slot, the price and spots, and
 * what it is still waiting on. Native twin: `AutoPodDetailsSheet` in the app.
 */
export function AutoPodDetailsSheet({
  row,
  image,
  labels,
  formatWhen,
  formatMoney,
  footer,
  onClose,
}: Readonly<AutoPodDetailsSheetProps>) {
  const virtual = row.pod_mode === 'VIRTUAL';
  const venue = row.venue_claim;
  const city = autoPodCityLabel(row.location);
  const missing = autoPodMissingRoles(row);
  const subtitle = row.category_name ? `${row.auto_pod_no} · ${row.category_name}` : row.auto_pod_no;

  return (
    <Drawer
      anchor="bottom"
      open
      onClose={onClose}
      slotProps={{
        paper: {
          role: 'dialog',
          'aria-label': row.pod_title,
          sx: { borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '90vh', maxWidth: 600, mx: 'auto' },
        },
      }}
    >
      <Stack spacing={2} data-testid={`auto-pod-sheet-${row.id}`} sx={{ p: 2.5 }}>
        <AutoPodHeading image={image} title={row.pod_title}>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {subtitle}
          </Typography>
        </AutoPodHeading>
        <Box>
          <Chip
            size="small"
            color={virtual ? 'info' : 'default'}
            icon={virtual ? <VideocamIcon /> : <PlaceIcon />}
            label={virtual ? labels.modeVirtual : labels.modePhysical}
            data-testid="auto-pod-mode-tag"
          />
        </Box>
        <AutoPodTicks row={row} labels={labels} />
        <Stack spacing={0.75}>
          <DetailLine
            icon={<LocationCityIcon fontSize="small" color="action" />}
            text={city ? labels.pinnedTo(city) : labels.unpinned}
          />
          {virtual ? <DetailLine icon={<VideocamIcon fontSize="small" color="action" />} text={labels.virtualPod} /> : null}
          {venue ? (
            <>
              <DetailLine icon={<PlaceIcon fontSize="small" color="action" />} text={venue.venue_name} />
              <DetailLine icon={<EventIcon fontSize="small" color="action" />} text={formatWhen(venue.pod_date_time)} />
            </>
          ) : null}
        </Stack>
        {/* The template carries no price: until a host sets one the sheet says
            who will, rather than reading "₹0" and "0 spots". */}
        {autoPodPriced(row) ? (
          <Stack spacing={0.75}>
            <Fact label={labels.priceLabel} value={formatMoney(row.pod_amount)} />
            <Fact label={labels.spotsLabel} value={String(row.no_of_spots)} />
          </Stack>
        ) : (
          <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="auto-pod-priced-by-host">
            {labels.pricedByHost}
          </Typography>
        )}
        {missing.length > 0 ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {labels.waitingFor(missing)}
          </Typography>
        ) : null}
        <AutoPodExpiryNote expiresAt={row.expires_at} labels={labels} />
        {footer}
      </Stack>
    </Drawer>
  );
}

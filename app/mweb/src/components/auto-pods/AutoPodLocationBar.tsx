import PlaceRoundedIcon from '@mui/icons-material/PlaceRounded';
import { Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import type { AutoPodLabels } from '@duncit/utils';
import { OPEN_LOCATION_PICKER_EVENT } from '../app-header/queries';

interface Props {
  /** The selected Location id ('' when the whole country is showing). */
  locationId: string;
  /** Display name of that city, once the locations list has resolved it. */
  cityLabel?: string;
  labels: AutoPodLabels;
}

/**
 * The Auto Pod queues' city pill: "<city> · Change" (or the all-cities copy),
 * opening the header's location picker. The city chosen here is also what a
 * host's first enrolment pins an offer to.
 * Native twin: AutoPodLocationRow (rule 27 — same wording through labels).
 */
export default function AutoPodLocationBar({ locationId, cityLabel, labels }: Readonly<Props>) {
  const city = locationId && cityLabel ? cityLabel : labels.allLocations;
  const text = `${city} · ${labels.changeLocation}`;

  return (
    <DuncitButton
      color="inherit"
      sx={{ bgcolor: 'var(--duncit-soft)', px: 2, minHeight: 44, maxWidth: '100%', alignSelf: 'flex-start' }}
      startIcon={<PlaceRoundedIcon />}
      aria-label={`${labels.locationLabel}: ${text}`}
      onClick={() => globalThis.dispatchEvent(new CustomEvent(OPEN_LOCATION_PICKER_EVENT))}
      data-testid="auto-pod-location-bar"
    >
      <Typography component="span" noWrap sx={{ font: 'inherit' }}>
        {text}
      </Typography>
    </DuncitButton>
  );
}

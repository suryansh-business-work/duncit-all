import { Stack } from '@mui/material';
import HeaderDeliveryAddress from './HeaderDeliveryAddress';
import HeaderLocationRow from './HeaderLocationRow';

interface Props {
  minimal: boolean;
  selectedLocationName?: string;
  selectedZoneName?: string;
  placeReady: boolean;
  onOpenLocation: () => void;
  /** On the Pod Shop the city pill gives way to the "Deliver to" address pill. */
  deliveryAddress?: boolean;
  signedIn?: boolean;
  /** Where a pod is created the city pill is left out: the page sets the pod's own place. */
  hideLocation?: boolean;
}

/**
 * Row one's left side: the location pill, with the whole width to itself. A
 * studio header keeps it — a host/venue/club account still browses a city — and
 * the studio itself is named in the menu. The survey header (`minimal`)
 * has no city to browse yet and shows neither.
 */
export default function HeaderLeading({
  minimal,
  selectedLocationName,
  selectedZoneName,
  placeReady,
  onOpenLocation,
  deliveryAddress = false,
  signedIn = false,
  hideLocation = false,
}: Readonly<Props>) {
  if (minimal) return <Stack data-testid="header-leading" sx={{ flex: 1, minWidth: 0 }} />;
  return (
    <Stack
      data-testid="header-leading"
      direction="row"
      spacing={1}
      sx={{ flex: 1, minWidth: 0, alignItems: 'center' }}
    >
      {deliveryAddress && <HeaderDeliveryAddress signedIn={signedIn} />}
      {!deliveryAddress && !hideLocation && (
        <HeaderLocationRow
          selectedLocationName={selectedLocationName}
          selectedZoneName={selectedZoneName}
          loading={!placeReady}
          hasData={placeReady}
          onOpen={onOpenLocation}
        />
      )}
    </Stack>
  );
}

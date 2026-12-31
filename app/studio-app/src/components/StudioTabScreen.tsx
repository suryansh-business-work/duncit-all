import type { ReactNode } from 'react';

import { StudioFrame } from '@/studio/components/StudioFrame';
import { StudioTitle } from '@/studio/components/StudioTitle';
import { VenuePicker } from '@/studio/components/VenuePicker';
import { currentStudio } from '@studio/variant/currentStudio';
import { useVenueDevice } from '@studio/venueSmart/device/deviceSession.store';
import { DeviceVenueTitle } from '@studio/venueSmart/device/DeviceVenueTitle';

/** The top row's title: a paired device's venue, Venue Studio's picker, or the app's name. */
function TabTitle({ deviceVenue }: Readonly<{ deviceVenue: string | null }>) {
  if (deviceVenue !== null) return <DeviceVenueTitle name={deviceVenue} />;
  const studio = currentStudio();
  return studio.id === 'venue' ? <VenuePicker /> : <StudioTitle studio={studio} />;
}

/**
 * The shared studio frame under this app's own title. A paired venue device
 * shows its venue's name and no bell: it has no account.
 */
export function StudioTabScreen({
  testID,
  children,
}: Readonly<{ testID: string; children: ReactNode }>) {
  const device = useVenueDevice();
  return (
    <StudioFrame
      testID={testID}
      title={<TabTitle deviceVenue={device?.venueName ?? null} />}
      bell={!device}
    >
      {children}
    </StudioFrame>
  );
}

import { useEffect } from 'react';

import { fireAndForget } from '@/utils/fire-and-forget';
import type { StudioVariant } from '@/studio/variant/studioVariants';

import { useDeviceSessionStore } from './deviceSession.store';

export interface DeviceMode {
  /** The saved session has been read (always, outside Venue Studio). */
  ready: boolean;
  /** This phone is a paired venue device. */
  paired: boolean;
}

/**
 * Whether this phone runs as a paired venue device. Venue Studio reads the
 * saved session once on start; the other studio apps have no device mode.
 */
export function useDeviceMode(variant: StudioVariant): DeviceMode {
  const venue = variant.id === 'venue';
  const status = useDeviceSessionStore((s) => s.status);
  const paired = useDeviceSessionStore((s) => s.session !== null);

  useEffect(() => {
    if (venue) fireAndForget(useDeviceSessionStore.getState().hydrate());
  }, [venue]);

  return { ready: !venue || status === 'ready', paired: venue && paired };
}

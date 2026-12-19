import type { ComponentProps } from 'react';
import type { MaterialIcons } from '@expo/vector-icons';

import type { CountingStatus } from '../pipeline/countingStatus';

type IconName = ComponentProps<typeof MaterialIcons>['name'];

/** How the screen shows each status: its words, its icon and its ink (a theme colour). */
export interface StatusCopy {
  key: string;
  icon: IconName;
  tone: 'success' | 'warning' | 'danger' | 'muted';
}

const KEY = 'venueSmartCameras.runtime.status';

export const STATUS_COPY: Readonly<Record<CountingStatus, StatusCopy>> = {
  counting: { key: `${KEY}.counting`, icon: 'fiber-manual-record', tone: 'success' },
  starting: { key: `${KEY}.starting`, icon: 'hourglass-empty', tone: 'muted' },
  paused: { key: `${KEY}.paused`, icon: 'pause-circle-outline', tone: 'warning' },
  cameraBusy: { key: `${KEY}.cameraBusy`, icon: 'videocam-off', tone: 'danger' },
  leaseLost: { key: `${KEY}.leaseLost`, icon: 'phonelink-erase', tone: 'warning' },
  noPermission: { key: `${KEY}.noPermission`, icon: 'no-photography', tone: 'danger' },
  modelFailed: { key: `${KEY}.modelFailed`, icon: 'error-outline', tone: 'danger' },
  notSetUp: { key: `${KEY}.notSetUp`, icon: 'gesture', tone: 'warning' },
  off: { key: `${KEY}.off`, icon: 'toggle-off', tone: 'muted' },
  signedOut: { key: `${KEY}.signedOut`, icon: 'logout', tone: 'danger' },
};

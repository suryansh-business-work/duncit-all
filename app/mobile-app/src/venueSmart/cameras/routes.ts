import type { ComponentType } from 'react';

import { AddCameraScreen } from './AddCameraScreen';
import { CameraDetailScreen } from './CameraDetailScreen';
import { CamerasScreen } from './CamerasScreen';
import { CountingLineScreen } from './CountingLineScreen';
import { TableZonesScreen } from './TableZonesScreen';

/**
 * Venue Smart stack screens for adding cameras of every kind, the door line and table zones. Each screen takes no props (it reads
 * its params with useRoute) and is registered on both apps' stacks by
 * venueSmart/routes.ts.
 */
export type CamerasStackParamList = {
  VenueSmartCameras: undefined;
  /** The three-step "Add a camera". */
  VenueSmartAddCamera: undefined;
  /** One camera's page. */
  VenueSmartCamera: { id: string };
  /** A door camera's counting line. */
  VenueSmartCameraLine: { id: string };
  /** A table camera's table zones. */
  VenueSmartTableZones: { id: string };
};

export const CAMERAS_SCREENS: Readonly<Record<keyof CamerasStackParamList, ComponentType>> = {
  VenueSmartCameras: CamerasScreen,
  VenueSmartAddCamera: AddCameraScreen,
  VenueSmartCamera: CameraDetailScreen,
  VenueSmartCameraLine: CountingLineScreen,
  VenueSmartTableZones: TableZonesScreen,
};

import {
  VenueCameraKind,
  VenueCameraPurpose,
  VenueCameraStatus,
  VenueCountingLineSide,
} from '@/generated/graphql/graphql';

import type { RuntimeCamera } from '../pipeline/cameraConfig';

/** The door line: level across the middle, the inside below it. */
export const DOOR_LINE = {
  x1: 0.1,
  y1: 0.5,
  x2: 0.9,
  y2: 0.5,
  in_side: VenueCountingLineSide.Right,
};

/** The front door phone: a level line across the middle, inside below it, 10 fps. */
export const DOOR: RuntimeCamera = {
  id: 'c1',
  name: 'Front door',
  area: 'Entrance',
  kind: VenueCameraKind.Phone,
  purpose: VenueCameraPurpose.Entry,
  status: VenueCameraStatus.Online,
  counter_device_id: null,
  counting_line: DOOR_LINE,
  table_zones: [],
  settings: { fps: 10 },
};

/** The window tables phone: two tables with their own stay rules, 5 fps. */
export const TABLES: RuntimeCamera = {
  id: 'c2',
  name: 'Window tables',
  area: '',
  kind: VenueCameraKind.Phone,
  purpose: VenueCameraPurpose.Tables,
  status: VenueCameraStatus.Online,
  counter_device_id: null,
  counting_line: null,
  table_zones: [
    {
      table_id: 't1',
      table_label: 'T1',
      polygon: [
        { x: 0, y: 0 },
        { x: 0.5, y: 0 },
        { x: 0.5, y: 0.5 },
        { x: 0, y: 0.5 },
      ],
      occupied_after_sec: 20,
      vacant_after_sec: 90,
    },
    {
      table_id: 't2',
      table_label: 'T2',
      polygon: [
        { x: 0.5, y: 0.5 },
        { x: 1, y: 0.5 },
        { x: 1, y: 1 },
        { x: 0.5, y: 1 },
      ],
      occupied_after_sec: 30,
      vacant_after_sec: 60,
    },
  ],
  settings: { fps: 5 },
};

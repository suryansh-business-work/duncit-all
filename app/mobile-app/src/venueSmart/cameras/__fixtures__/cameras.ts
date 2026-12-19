import { ApiError } from '@/utils/errors';
import {
  VenueCameraKind,
  VenueCameraPurpose,
  VenueCameraStatus,
  VenueCountingLineSide,
} from '@/generated/graphql/graphql';

import type { CameraDetail } from '../useCameras';

/** A door camera run by a camera phone, with no line drawn yet. */
export const DOOR_CAMERA: CameraDetail = {
  id: 'c1',
  venue_id: 'v1',
  name: 'Front door',
  area: 'Front door',
  kind: VenueCameraKind.Phone,
  purpose: VenueCameraPurpose.Entry,
  status: VenueCameraStatus.Online,
  is_primary: true,
  last_heartbeat_at: '2026-12-17T10:00:00Z',
  capture_device_id: 'd3',
  processor_device_id: 'd3',
  counter_device_id: null,
  network: null,
  counting_line: null,
  table_zones: [],
  settings: {
    fps: 10,
    save_clips: false,
    microphone: false,
    auto_reconnect: true,
    sync_counts_only: true,
  },
};

export const DOOR_LINE = {
  x1: 0.2,
  y1: 0.5,
  x2: 0.8,
  y2: 0.5,
  in_side: VenueCountingLineSide.Right,
};

/** A recorder channel watching two tables, one already boxed. */
export const TABLE_CAMERA: CameraDetail = {
  ...DOOR_CAMERA,
  id: 'c2',
  name: 'Window tables',
  area: '',
  kind: VenueCameraKind.NvrChannel,
  purpose: VenueCameraPurpose.Tables,
  status: VenueCameraStatus.Lost,
  is_primary: false,
  last_heartbeat_at: null,
  capture_device_id: null,
  processor_device_id: 'd4',
  counter_device_id: 'd4',
  network: {
    host: '192.168.1.20',
    port: 554,
    path: '/ch1',
    onvif_port: null,
    channel: 3,
    recorder_name: '',
    profile: '',
    codec: null,
    width: null,
    height: null,
    fps: null,
  },
  table_zones: [
    {
      table_id: 't1',
      table_label: 'T1',
      polygon: [
        { x: 0.1, y: 0.1 },
        { x: 0.3, y: 0.1 },
        { x: 0.3, y: 0.4 },
        { x: 0.1, y: 0.4 },
      ],
      occupied_after_sec: 45,
      vacant_after_sec: 200,
    },
  ],
};

export const CAMERA_PHONE = {
  id: 'd3',
  name: 'Door phone',
  role: 'CAMERA',
  online: true,
  last_seen_at: null,
};
export const PROCESSOR = {
  id: 'd4',
  name: 'Back office box',
  role: 'PROCESSOR',
  online: false,
  last_seen_at: null,
};

/** A venue with no camera yet. */
export const NO_CAMERAS = { venueCameraSources: { sources: [] } };

/** The server's answer to "a code for one more phone": its QR, the six digits, five minutes. */
export const pairingCode = (code = '482913', seconds = 300) => ({
  createVenuePairingCode: {
    code,
    qr_data_url: `data:image/png;base64,QR${code}`,
    expires_at: new Date(Date.now() + seconds * 1000).toISOString(),
  },
});

/** The error the server sends for a switched-off feature. */
export const featureOff = () =>
  new ApiError('This feature is currently unavailable.', 200, { code: 'FEATURE_DISABLED' });

/** Answers a mocked graphqlRequest from `answers` by document: a value, an Error to reject with, or a function of the variables. */
export function answerFrom(answers: Map<unknown, unknown>) {
  return (doc: unknown, vars: unknown) => {
    const answer = answers.get(doc);
    if (answer instanceof Error) return Promise.reject(answer);
    return Promise.resolve(typeof answer === 'function' ? answer(vars) : answer);
  };
}

/**
 * Venue Smart cameras. The AI runs on the venue's own phones; the server
 * keeps where each camera is and what it watches, and receives only counts
 * and table occupancy — never a clip or a camera's password. Pictures leave the
 * phone only while the venue watches a camera live (venueLive), and are never kept.
 */

export const CAMERA_KINDS = ['PHONE', 'IP', 'RTSP', 'NVR_CHANNEL'] as const;
export type CameraKind = (typeof CAMERA_KINDS)[number];
/** The kinds the list's "IP" tab holds: everything reached over the venue's network. */
export const NETWORK_CAMERA_KINDS: readonly CameraKind[] = ['IP', 'RTSP', 'NVR_CHANNEL'];

export const CAMERA_PURPOSES = ['ENTRY', 'TABLES'] as const;
export type CameraPurpose = (typeof CAMERA_PURPOSES)[number];

export const CAMERA_STATUSES = ['ONLINE', 'OFFLINE', 'PAUSED', 'LOST'] as const;
export type CameraStatus = (typeof CAMERA_STATUSES)[number];

export const CAMERA_CODECS = ['H264', 'H265', 'MJPEG'] as const;
export const CAMERA_FPS = [5, 10, 15] as const;
export const LINE_SIDES = ['LEFT', 'RIGHT'] as const;
export const FOOTFALL_DIRECTIONS = ['IN', 'OUT'] as const;

export const CAMERA_TEXT_MAX = 60;
export const CAMERA_PATH_MAX = 200;
export const ZONES_MAX = 50;
export const ZONE_POINTS_MIN = 3;
export const ZONE_POINTS_MAX = 12;
export const OCCUPIED_AFTER_DEFAULT = 30;
export const VACANT_AFTER_DEFAULT = 120;
/** A counting line shorter than this (in frame widths) cannot tell in from out. */
export const LINE_MIN_LENGTH = 0.05;

/** The counter lease a device holds on a source; it renews well before this runs out. */
export const COUNTER_LEASE_SECONDS = 120;

export const FOOTFALL_BATCH_MAX = 1000;
export const OCCUPANCY_BATCH_MAX = 100;
/** How old an offline batch may be — a phone back online after a weekend still counts. */
export const REPORT_MAX_AGE_HOURS = 7 * 24;
/** How far ahead of the server's clock a device's timestamp may run. */
export const REPORT_CLOCK_SKEW_SECONDS = 5 * 60;
export const GAP_MAX_HOURS = 24;
export const INSIGHT_RANGE_MAX_DAYS = 92;

export const BATCH_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

/** Another device holds this source's counter. */
export const VENUE_CAMERA_LEASE_HELD = 'VENUE_CAMERA_LEASE_HELD';

export const CAMERA_LOG = 'venue-camera';

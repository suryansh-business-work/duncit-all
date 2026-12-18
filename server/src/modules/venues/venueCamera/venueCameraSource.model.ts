import { Schema, model, type Document, type Types } from 'mongoose';
import {
  CAMERA_CODECS,
  CAMERA_KINDS,
  CAMERA_PURPOSES,
  CAMERA_STATUSES,
  LINE_SIDES,
  OCCUPIED_AFTER_DEFAULT,
  VACANT_AFTER_DEFAULT,
  type CameraKind,
  type CameraPurpose,
  type CameraStatus,
} from './venueCamera.constants';

/**
 * One camera a venue's AI watches: a phone's own camera, or a feed on the
 * venue's network. There is deliberately NO username or password field: the
 * credentials of a network camera stay on the phone that opens its stream.
 */
export interface CameraNetwork {
  host: string;
  port: number;
  path: string;
  onvif_port: number | null;
  channel: number | null;
  recorder_name: string;
  profile: string;
  codec: string;
  width: number | null;
  height: number | null;
  fps: number | null;
}

export interface CountingLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  in_side: 'LEFT' | 'RIGHT';
}

export interface TableZone {
  table_id: Types.ObjectId;
  polygon: { x: number; y: number }[];
  occupied_after_sec: number;
  vacant_after_sec: number;
}

export interface CameraSettings {
  fps: number;
  save_clips: boolean;
  microphone: boolean;
  auto_reconnect: boolean;
  sync_counts_only: boolean;
}

export interface IVenueCameraSource extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  name: string;
  area: string;
  /** The area in lower case: what "one primary entry per area" compares. */
  area_key: string;
  kind: CameraKind;
  purpose: CameraPurpose;
  capture_device_id: Types.ObjectId | null;
  processor_device_id: Types.ObjectId | null;
  network: CameraNetwork | null;
  counting_line: CountingLine | null;
  is_primary: boolean;
  /** is_primary && purpose ENTRY && active — what the unique index keys on. */
  primary_entry: boolean;
  table_zones: TableZone[];
  settings: CameraSettings;
  status: CameraStatus;
  last_heartbeat_at: Date | null;
  counter_lease: { device_id: Types.ObjectId; until: Date } | null;
  active: boolean;
  created_at: Date;
  updated_at: Date;
}

const point = new Schema({ x: Number, y: Number }, { _id: false });

const sourceSchema = new Schema<IVenueCameraSource>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    name: { type: String, required: true, trim: true },
    area: { type: String, default: '', trim: true },
    area_key: { type: String, default: '' },
    kind: { type: String, enum: CAMERA_KINDS, required: true },
    purpose: { type: String, enum: CAMERA_PURPOSES, required: true },
    capture_device_id: { type: Schema.Types.ObjectId, ref: 'VenueDevice', default: null },
    processor_device_id: { type: Schema.Types.ObjectId, ref: 'VenueDevice', default: null },
    network: {
      type: new Schema(
        {
          host: String,
          port: Number,
          path: String,
          onvif_port: { type: Number, default: null },
          channel: { type: Number, default: null },
          recorder_name: { type: String, default: '' },
          profile: { type: String, default: '' },
          codec: { type: String, enum: [...CAMERA_CODECS, ''], default: '' },
          width: { type: Number, default: null },
          height: { type: Number, default: null },
          fps: { type: Number, default: null },
        },
        { _id: false }
      ),
      default: null,
    },
    counting_line: {
      type: new Schema({ x1: Number, y1: Number, x2: Number, y2: Number, in_side: { type: String, enum: LINE_SIDES } }, { _id: false }),
      default: null,
    },
    is_primary: { type: Boolean, default: false },
    primary_entry: { type: Boolean, default: false },
    table_zones: {
      type: [
        new Schema(
          {
            table_id: { type: Schema.Types.ObjectId, ref: 'VenueTable', required: true },
            polygon: { type: [point], default: [] },
            occupied_after_sec: { type: Number, default: OCCUPIED_AFTER_DEFAULT },
            vacant_after_sec: { type: Number, default: VACANT_AFTER_DEFAULT },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    settings: {
      fps: { type: Number, default: 10 },
      save_clips: { type: Boolean, default: false },
      microphone: { type: Boolean, default: false },
      auto_reconnect: { type: Boolean, default: true },
      sync_counts_only: { type: Boolean, default: true },
    },
    status: { type: String, enum: CAMERA_STATUSES, default: 'OFFLINE' },
    last_heartbeat_at: { type: Date, default: null },
    counter_lease: {
      type: new Schema({ device_id: Schema.Types.ObjectId, until: Date }, { _id: false }),
      default: null,
    },
    active: { type: Boolean, default: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'venue_camera_sources' }
);

// The camera list: a venue's live sources by kind.
sourceSchema.index({ venue_id: 1, active: 1, kind: 1, created_at: 1 }, { name: 'venue_camera_list' });
// One primary entry camera per venue and area.
sourceSchema.index(
  { venue_id: 1, area_key: 1 },
  { unique: true, partialFilterExpression: { primary_entry: true }, name: 'venue_camera_primary_entry' }
);

export const VenueCameraSourceModel = model<IVenueCameraSource>('VenueCameraSource', sourceSchema);

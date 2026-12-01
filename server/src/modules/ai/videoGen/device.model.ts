import mongoose, { Schema, type Document } from 'mongoose';
import { COMFY_STATES, EMPTY_COMFY, EMPTY_HARDWARE, type DeviceComfy, type DeviceHardware } from './videoGen.types';

/**
 * A computer somebody paired: where the Duncit GPU bridge runs beside ComfyUI.
 *
 * It starts as a PAIRING CODE — kept only as a hash, good once and for ten
 * minutes — and becomes a device when the bridge spends the code. The bridge
 * then holds a secret of its own (again only a hash here) that opens this
 * person's video jobs and nothing else, until they remove the computer.
 *
 * `hardware` and `comfy` are what the bridge last measured. Generation is
 * unlocked by these, never by what a browser says about its own graphics card.
 */

export interface IVideoDevice extends Document {
  user_id: string;
  name: string;
  /** sha256 of the code being waited for; '' once it was spent. */
  pairing_hash: string;
  pairing_expires_at: Date | null;
  /** sha256 of the bridge's secret; '' until paired. Never returned. */
  secret_hash: string;
  paired_at: Date | null;
  last_seen_at: Date | null;
  revoked_at: Date | null;
  bridge_version: string;
  hardware: DeviceHardware;
  comfy: DeviceComfy;
  created_at: Date;
  updated_at: Date;
}

const hardwareSchema = new Schema<DeviceHardware>(
  {
    gpu_name: { type: String, default: '' },
    gpu_kind: { type: String, default: '' },
    vram_total_mb: { type: Number, default: 0 },
    vram_free_mb: { type: Number, default: 0 },
    driver: { type: String, default: '' },
    cpu_name: { type: String, default: '' },
    cpu_cores: { type: Number, default: 0 },
    ram_total_mb: { type: Number, default: 0 },
    ram_free_mb: { type: Number, default: 0 },
    os: { type: String, default: '' },
  },
  { _id: false }
);

const comfySchema = new Schema<DeviceComfy>(
  {
    state: { type: String, enum: COMFY_STATES, default: 'NOT_DETECTED' },
    url: { type: String, default: '' },
    version: { type: String, default: '' },
    queue_running: { type: Number, default: 0 },
    queue_pending: { type: Number, default: 0 },
    models: { type: [String], default: [] },
    nodes: { type: [String], default: [] },
  },
  { _id: false }
);

const schema = new Schema<IVideoDevice>(
  {
    user_id: { type: String, required: true },
    name: { type: String, default: '', maxlength: 80 },
    pairing_hash: { type: String, default: '', select: false },
    pairing_expires_at: { type: Date, default: null },
    secret_hash: { type: String, default: '', select: false },
    paired_at: { type: Date, default: null },
    last_seen_at: { type: Date, default: null },
    revoked_at: { type: Date, default: null },
    bridge_version: { type: String, default: '' },
    hardware: { type: hardwareSchema, default: () => ({ ...EMPTY_HARDWARE }) },
    comfy: { type: comfySchema, default: () => ({ ...EMPTY_COMFY }) },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'video_gen_devices' }
);

schema.index({ user_id: 1, revoked_at: 1, last_seen_at: -1 });
// A code is looked up by its hash alone: the bridge that spends it has no session.
schema.index({ pairing_hash: 1 }, { partialFilterExpression: { pairing_hash: { $gt: '' } } });

export const VideoDeviceModel =
  (mongoose.models.VideoGenDevice as mongoose.Model<IVideoDevice> | undefined) ?? mongoose.model<IVideoDevice>('VideoGenDevice', schema);

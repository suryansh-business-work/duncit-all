import { Schema, model, type Document } from 'mongoose';
import { NETWORK_PROFILES, SIMULATOR_BROWSERS, type NetworkProfile, type SimulatorBrowser } from '../simulator.constants';

export const DEVICE_CATEGORIES = ['PHONE', 'TABLET', 'FOLDABLE', 'DESKTOP', 'CUSTOM'] as const;
export type DeviceCategory = (typeof DEVICE_CATEGORIES)[number];

export const DEVICE_FRAMES = ['NONE', 'PHONE_ISLAND', 'PHONE_NOTCH', 'PHONE_PUNCH', 'PHONE_CLASSIC', 'FOLDABLE', 'TABLET', 'LAPTOP', 'MONITOR'] as const;
export type DeviceFrame = (typeof DEVICE_FRAMES)[number];

/**
 * A device to emulate in a WEB browser: its viewport, pixel ratio, touch and
 * user agent. It is never a native iOS or Android emulator, and the frame is
 * decoration drawn around the picture, not part of it.
 */
export interface ISimulatorDevice extends Document {
  key: string;
  name: string;
  vendor: string;
  category: DeviceCategory;
  /** CSS pixels, portrait for a phone. */
  width: number;
  height: number;
  scale: number;
  browser: SimulatorBrowser;
  user_agent: string;
  touch: boolean;
  mobile: boolean;
  locale: string;
  timezone: string;
  network_profile: NetworkProfile;
  frame: DeviceFrame;
  safe_area_top: number;
  safe_area_bottom: number;
  is_system: boolean;
  archived: boolean;
  updated_by_id: string;
  created_at: Date;
  updated_at: Date;
}

const simulatorDeviceSchema = new Schema<ISimulatorDevice>(
  {
    key: { type: String, required: true, unique: true, trim: true, lowercase: true },
    name: { type: String, required: true, trim: true },
    vendor: { type: String, default: '', trim: true },
    category: { type: String, enum: DEVICE_CATEGORIES, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    scale: { type: Number, required: true },
    browser: { type: String, enum: SIMULATOR_BROWSERS, default: 'CHROMIUM' },
    user_agent: { type: String, default: '' },
    touch: { type: Boolean, default: true },
    mobile: { type: Boolean, default: true },
    locale: { type: String, default: 'en-IN' },
    timezone: { type: String, default: 'Asia/Kolkata' },
    network_profile: { type: String, enum: NETWORK_PROFILES, default: 'NONE' },
    frame: { type: String, enum: DEVICE_FRAMES, default: 'NONE' },
    safe_area_top: { type: Number, default: 0 },
    safe_area_bottom: { type: Number, default: 0 },
    is_system: { type: Boolean, default: false },
    archived: { type: Boolean, default: false },
    updated_by_id: { type: String, default: '' },
  },
  { collection: 'simulator_devices', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

simulatorDeviceSchema.index({ archived: 1, category: 1, name: 1 });

export const SimulatorDeviceModel = model<ISimulatorDevice>('SimulatorDevice', simulatorDeviceSchema);

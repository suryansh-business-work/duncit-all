import { Schema, model, type Document } from 'mongoose';
import { SIMULATOR_AUTH_TYPES, SIMULATOR_ENVIRONMENTS, type SimulatorAuthType, type SimulatorEnvironment } from '../simulator.constants';

export const APPLICATION_KINDS = ['APP', 'PORTAL', 'WEBSITE'] as const;
export type ApplicationKind = (typeof APPLICATION_KINDS)[number];

export const HEALTH_STATUSES = ['UNKNOWN', 'UP', 'DOWN'] as const;
export type HealthStatus = (typeof HEALTH_STATUSES)[number];

/** One Duncit application in one environment, and the rules it is opened under. */
export interface ISimulatorApplication extends Document {
  key: string;
  name: string;
  kind: ApplicationKind;
  environment: SimulatorEnvironment;
  base_url: string;
  /** Where its sign-in screen is; '' for an application that has none. */
  login_path: string;
  /** Where its sign-in is kept in the browser, so identity can be verified. */
  storage_key: string;
  graphql_url: string;
  auth_types: SimulatorAuthType[];
  /** Duncit roles that may open it; empty means everybody who may launch. */
  allowed_roles: string[];
  navigation_hosts: string[];
  resource_hosts: string[];
  privacy_selectors: string[];
  /** Device categories it may be opened on; empty means all. */
  device_categories: string[];
  recording_allowed: boolean;
  ai_allowed: boolean;
  enabled: boolean;
  notes: string;
  health_status: HealthStatus;
  health_code: number;
  health_ms: number;
  health_checked_at: Date | null;
  updated_by_id: string;
  created_at: Date;
  updated_at: Date;
}

const text = { type: String, default: '', trim: true };
const list = { type: [String], default: [] };

const simulatorApplicationSchema = new Schema<ISimulatorApplication>(
  {
    key: { type: String, required: true, trim: true, lowercase: true },
    name: { type: String, required: true, trim: true },
    kind: { type: String, enum: APPLICATION_KINDS, required: true },
    environment: { type: String, enum: SIMULATOR_ENVIRONMENTS, required: true },
    base_url: { type: String, required: true, trim: true },
    login_path: text,
    storage_key: text,
    graphql_url: text,
    auth_types: { type: [String], enum: SIMULATOR_AUTH_TYPES, default: ['GUEST'] },
    allowed_roles: list,
    navigation_hosts: list,
    resource_hosts: list,
    privacy_selectors: list,
    device_categories: list,
    recording_allowed: { type: Boolean, default: true },
    ai_allowed: { type: Boolean, default: true },
    enabled: { type: Boolean, default: false },
    notes: text,
    health_status: { type: String, enum: HEALTH_STATUSES, default: 'UNKNOWN' },
    health_code: { type: Number, default: 0 },
    health_ms: { type: Number, default: 0 },
    health_checked_at: { type: Date, default: null },
    updated_by_id: text,
  },
  { collection: 'simulator_applications', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

simulatorApplicationSchema.index({ key: 1, environment: 1 }, { unique: true });
simulatorApplicationSchema.index({ environment: 1, enabled: 1, name: 1 });

export const SimulatorApplicationModel = model<ISimulatorApplication>('SimulatorApplication', simulatorApplicationSchema);

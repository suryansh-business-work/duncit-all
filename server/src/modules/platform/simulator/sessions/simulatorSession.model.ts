import { Schema, model, type Document } from 'mongoose';
import {
  ACTOR_KINDS,
  AUTH_STATUSES,
  NETWORK_PROFILES,
  SESSION_CONTROLS,
  SESSION_MODES,
  SESSION_STATUSES,
  SIMULATOR_BROWSERS,
  SIMULATOR_ENVIRONMENTS,
  type ActorKind,
  type AuthStatus,
  type NetworkProfile,
  type SessionControl,
  type SessionMode,
  type SessionStatus,
  type SimulatorBrowser,
  type SimulatorEnvironment,
} from '../simulator.constants';

/** One opened browser, from launch to close, and who it is signed in as. */
export interface ISimulatorSession extends Document {
  owner_id: string;
  /** Whether a person or an AI acting for them started it. */
  started_by: ActorKind;
  correlation_id: string;
  application_id: string;
  application_key: string;
  application_name: string;
  environment: SimulatorEnvironment;
  device_id: string;
  device_name: string;
  browser: SimulatorBrowser;
  width: number;
  height: number;
  scale: number;
  touch: boolean;
  frame: string;
  network_profile: NetworkProfile;
  mode: SessionMode;
  control: SessionControl;
  status: SessionStatus;
  read_only: boolean;
  account_id: string;
  account_label: string;
  auth_status: AuthStatus;
  auth_code: string;
  /** Who the application itself says is signed in. */
  verified_user_id: string;
  verified_roles: string[];
  authenticated_at: Date | null;
  url: string;
  title: string;
  /** The last worker event already kept. */
  last_event_seq: number;
  ai_steps: number;
  /** The recording being made now; '' when there is none. */
  recording_id: string;
  error_code: string;
  error_message: string;
  close_reason: string;
  last_activity_at: Date;
  ended_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const text = { type: String, default: '' };

const simulatorSessionSchema = new Schema<ISimulatorSession>(
  {
    owner_id: { type: String, required: true },
    started_by: { type: String, enum: ACTOR_KINDS, required: true },
    correlation_id: { type: String, required: true },
    application_id: { type: String, required: true },
    application_key: { type: String, required: true },
    application_name: { type: String, required: true },
    environment: { type: String, enum: SIMULATOR_ENVIRONMENTS, required: true },
    device_id: { type: String, required: true },
    device_name: { type: String, required: true },
    browser: { type: String, enum: SIMULATOR_BROWSERS, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    scale: { type: Number, required: true },
    touch: { type: Boolean, default: false },
    frame: { type: String, default: 'NONE' },
    network_profile: { type: String, enum: NETWORK_PROFILES, default: 'NONE' },
    mode: { type: String, enum: SESSION_MODES, required: true },
    control: { type: String, enum: SESSION_CONTROLS, required: true },
    status: { type: String, enum: SESSION_STATUSES, default: 'STARTING' },
    read_only: { type: Boolean, default: false },
    account_id: text,
    account_label: text,
    auth_status: { type: String, enum: AUTH_STATUSES, default: 'NONE' },
    auth_code: text,
    verified_user_id: text,
    verified_roles: { type: [String], default: [] },
    authenticated_at: { type: Date, default: null },
    url: text,
    title: text,
    last_event_seq: { type: Number, default: 0 },
    ai_steps: { type: Number, default: 0 },
    recording_id: text,
    error_code: text,
    error_message: text,
    close_reason: text,
    last_activity_at: { type: Date, required: true },
    ended_at: { type: Date, default: null },
  },
  { collection: 'simulator_sessions', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

simulatorSessionSchema.index({ status: 1, created_at: -1 });
simulatorSessionSchema.index({ owner_id: 1, created_at: -1 });
simulatorSessionSchema.index({ account_id: 1, status: 1 });
simulatorSessionSchema.index({ correlation_id: 1 });

export const SimulatorSessionModel = model<ISimulatorSession>('SimulatorSession', simulatorSessionSchema);

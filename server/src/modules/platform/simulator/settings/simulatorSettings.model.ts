import { Schema, model, type Document } from 'mongoose';

/** How the simulator behaves, for everyone. One row, key SIMULATOR. */
export interface SimulatorSettings {
  /** Closes every browser and refuses new ones until it is switched off. */
  emergency_stop: boolean;
  limits: {
    max_sessions: number;
    max_sessions_per_user: number;
    max_session_minutes: number;
    idle_minutes: number;
    max_recording_minutes: number;
    max_renders_per_user: number;
  };
  recording: {
    default_fps: number;
    raw_retention_days: number;
    mask_personal_text: boolean;
    /** Extra elements hidden in every application. */
    privacy_selectors: string[];
  };
  retention: {
    activity_days: number;
    security_days: number;
  };
  production: {
    /** Off: no production application can be opened by anyone. */
    enabled: boolean;
  };
  automation: {
    ai_enabled: boolean;
    max_ai_steps_per_session: number;
  };
  publishing: {
    learnings_enabled: boolean;
    social_enabled: boolean;
    /** The person who asks for a video to go out may not be the one who approves it. */
    separate_approver: boolean;
  };
  video: {
    generation_enabled: boolean;
    brand_color: string;
    intro_title: string;
    outro_title: string;
  };
  /** Hosts every application may load pictures, fonts and maps from, beside its own. */
  resource_hosts: string[];
}

export interface ISimulatorSettings extends Document, SimulatorSettings {
  key: string;
  /** When production was first opened by default (openProductionOnce). Outside `production`, which a save replaces whole. */
  production_opened_at: Date | null;
  updated_by_id: string;
  updated_at: Date;
}

export const DEFAULT_SIMULATOR_SETTINGS: SimulatorSettings = {
  emergency_stop: false,
  limits: { max_sessions: 2, max_sessions_per_user: 1, max_session_minutes: 60, idle_minutes: 10, max_recording_minutes: 15, max_renders_per_user: 3 },
  recording: { default_fps: 30, raw_retention_days: 30, mask_personal_text: true, privacy_selectors: [] },
  retention: { activity_days: 90, security_days: 365 },
  production: { enabled: true },
  automation: { ai_enabled: true, max_ai_steps_per_session: 500 },
  publishing: { learnings_enabled: true, social_enabled: true, separate_approver: true },
  video: { generation_enabled: true, brand_color: '#F82C2E', intro_title: 'Duncit', outro_title: 'duncit.com' },
  resource_hosts: ['ik.imagekit.io', 'fonts.googleapis.com', 'fonts.gstatic.com'],
};

const defaults = DEFAULT_SIMULATOR_SETTINGS;

const number = (value: number) => ({ type: Number, default: value });
const flag = (value: boolean) => ({ type: Boolean, default: value });
const text = (value: string) => ({ type: String, default: value });

const simulatorSettingsSchema = new Schema<ISimulatorSettings>(
  {
    key: { type: String, required: true, unique: true },
    emergency_stop: flag(false),
    limits: {
      max_sessions: number(defaults.limits.max_sessions),
      max_sessions_per_user: number(defaults.limits.max_sessions_per_user),
      max_session_minutes: number(defaults.limits.max_session_minutes),
      idle_minutes: number(defaults.limits.idle_minutes),
      max_recording_minutes: number(defaults.limits.max_recording_minutes),
      max_renders_per_user: number(defaults.limits.max_renders_per_user),
    },
    recording: {
      default_fps: number(defaults.recording.default_fps),
      raw_retention_days: number(defaults.recording.raw_retention_days),
      mask_personal_text: flag(defaults.recording.mask_personal_text),
      privacy_selectors: { type: [String], default: [] },
    },
    retention: { activity_days: number(defaults.retention.activity_days), security_days: number(defaults.retention.security_days) },
    production: { enabled: flag(true) },
    production_opened_at: { type: Date, default: null },
    automation: { ai_enabled: flag(true), max_ai_steps_per_session: number(defaults.automation.max_ai_steps_per_session) },
    publishing: { learnings_enabled: flag(true), social_enabled: flag(true), separate_approver: flag(true) },
    video: {
      generation_enabled: flag(true),
      brand_color: text(defaults.video.brand_color),
      intro_title: text(defaults.video.intro_title),
      outro_title: text(defaults.video.outro_title),
    },
    resource_hosts: { type: [String], default: () => [...defaults.resource_hosts] },
    updated_by_id: text(''),
  },
  { collection: 'simulator_settings', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const SimulatorSettingsModel = model<ISimulatorSettings>('SimulatorSettings', simulatorSettingsSchema);

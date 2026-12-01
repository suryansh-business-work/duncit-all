import { z } from 'zod';
import { auditActorName } from '@utils/audit-actor';
import { validate } from '@utils/validate';
import type { SimulatorActor } from '../access/simulatorAccess.service';
import { recordSimulatorEvent } from '../events/simulatorEvent.recorder';
import { HOST_NAME } from '../simulator.constants';
import { SimulatorSettingsModel } from './simulatorSettings.model';
import { SETTINGS_KEY, clearSimulatorSettings, plainSettings } from './simulatorSettings.store';

const whole = (min: number, max: number) => z.number().int().min(min).max(max);
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export const settingsInput = z.object({
  limits: z.object({
    max_sessions: whole(1, 8),
    max_sessions_per_user: whole(1, 8),
    max_session_minutes: whole(5, 240),
    idle_minutes: whole(1, 60),
    max_recording_minutes: whole(1, 15),
    max_renders_per_user: whole(1, 20),
  }),
  recording: z.object({
    default_fps: z.union([z.literal(24), z.literal(30), z.literal(60)]),
    raw_retention_days: whole(1, 365),
    mask_personal_text: z.boolean(),
    privacy_selectors: z.array(z.string().trim().min(1).max(200)).max(40),
  }),
  retention: z.object({ activity_days: whole(7, 365), security_days: whole(90, 2555) }),
  production: z.object({ enabled: z.boolean() }),
  automation: z.object({ ai_enabled: z.boolean(), max_ai_steps_per_session: whole(10, 5000) }),
  publishing: z.object({ learnings_enabled: z.boolean(), social_enabled: z.boolean(), separate_approver: z.boolean() }),
  video: z.object({
    generation_enabled: z.boolean(),
    brand_color: z.string().regex(HEX_COLOR, 'Use a colour like #F82C2E'),
    intro_title: z.string().trim().max(60),
    outro_title: z.string().trim().max(60),
  }),
  resource_hosts: z.array(z.string().trim().toLowerCase().regex(HOST_NAME, 'Use a host name without a path')).max(60),
});

async function pub() {
  const row = await SimulatorSettingsModel.findOne({ key: SETTINGS_KEY }).lean();
  return {
    ...plainSettings(row),
    updated_by_name: row?.updated_by_id ? await auditActorName(row.updated_by_id) : '',
    updated_at: row?.updated_at?.toISOString() ?? '',
  };
}

async function write(set: Record<string, unknown>, actor: SimulatorActor, type: string): Promise<void> {
  await SimulatorSettingsModel.updateOne({ key: SETTINGS_KEY }, { $set: { ...set, updated_by_id: actor.id } }, { upsert: true });
  clearSimulatorSettings();
  await recordSimulatorEvent({ category: 'SECURITY', type, result: 'OK', actor, operation: 'updateSimulatorSettings' });
}

export const simulatorSettingsService = {
  get: pub,

  async update(raw: unknown, actor: SimulatorActor) {
    const input = await validate(settingsInput, raw);
    await write({ ...input, resource_hosts: [...new Set(input.resource_hosts)] }, actor, 'SETTINGS_CHANGED');
    return pub();
  },

  /** The switch only; closing what is open is the session service's part. */
  async setEmergencyStop(stopped: boolean, actor: SimulatorActor) {
    await write({ emergency_stop: stopped }, actor, stopped ? 'EMERGENCY_STOP' : 'EMERGENCY_STOP_LIFTED');
    return pub();
  },
};

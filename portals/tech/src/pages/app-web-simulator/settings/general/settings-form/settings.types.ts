import { z } from 'zod';
import type { SimulatorSettingsInput } from '@duncit/gql-types';
import { isHexColor } from '@duncit/regex';
import { hosts, hostsOf, lines, linesOf, text, whole, type RuleMessages } from '../../forms/rules';
import type { Settings } from '../queries';

/** The server's own bounds, for the boxes and for the rules alike. */
export const BOUNDS = {
  max_sessions: [1, 8],
  max_sessions_per_user: [1, 8],
  max_session_minutes: [5, 240],
  idle_minutes: [1, 60],
  max_recording_minutes: [1, 15],
  max_renders_per_user: [1, 20],
  raw_retention_days: [1, 365],
  activity_days: [7, 365],
  security_days: [90, 2555],
  max_ai_steps_per_session: [10, 5000],
} as const;

export const FRAME_RATES = ['24', '30', '60'] as const;
const SELECTORS_MAX = 40;
const HOSTS_MAX = 60;
const TITLE_MAX = 60;
/** The server keeps six digits; a short #abc is not one of its colours. */
const COLOR_LENGTH = 7;

export interface SettingsMessages extends RuleMessages {
  color: string;
}

export function settingsSchema(m: SettingsMessages) {
  const bounded = (field: keyof typeof BOUNDS) => whole(m, BOUNDS[field][0], BOUNDS[field][1]);
  return z.object({
    limits: z.object({
      max_sessions: bounded('max_sessions'),
      max_sessions_per_user: bounded('max_sessions_per_user'),
      max_session_minutes: bounded('max_session_minutes'),
      idle_minutes: bounded('idle_minutes'),
      max_recording_minutes: bounded('max_recording_minutes'),
      max_renders_per_user: bounded('max_renders_per_user'),
    }),
    recording: z.object({
      default_fps: z.enum(FRAME_RATES),
      raw_retention_days: bounded('raw_retention_days'),
      mask_personal_text: z.boolean(),
      privacy_selectors: lines(m, SELECTORS_MAX),
    }),
    retention: z.object({ activity_days: bounded('activity_days'), security_days: bounded('security_days') }),
    production: z.object({ enabled: z.boolean() }),
    automation: z.object({ ai_enabled: z.boolean(), max_ai_steps_per_session: bounded('max_ai_steps_per_session') }),
    publishing: z.object({ learnings_enabled: z.boolean(), social_enabled: z.boolean(), separate_approver: z.boolean() }),
    video: z.object({
      generation_enabled: z.boolean(),
      brand_color: z
        .string()
        .trim()
        .refine((value) => value.length === COLOR_LENGTH && isHexColor(value), m.color),
      intro_title: text(m, 0, TITLE_MAX),
      outro_title: text(m, 0, TITLE_MAX),
    }),
    resource_hosts: hosts(m, HOSTS_MAX),
  });
}

export type SettingsForm = z.infer<ReturnType<typeof settingsSchema>>;

/** The stored settings, as the form edits them: lists are boxes with one entry a line. */
export const toSettingsForm = (settings: Settings): SettingsForm => ({
  limits: {
    max_sessions: settings.limits.max_sessions,
    max_sessions_per_user: settings.limits.max_sessions_per_user,
    max_session_minutes: settings.limits.max_session_minutes,
    idle_minutes: settings.limits.idle_minutes,
    max_recording_minutes: settings.limits.max_recording_minutes,
    max_renders_per_user: settings.limits.max_renders_per_user,
  },
  recording: {
    default_fps: FRAME_RATES.find((rate) => Number(rate) === settings.recording.default_fps) ?? '30',
    raw_retention_days: settings.recording.raw_retention_days,
    mask_personal_text: settings.recording.mask_personal_text,
    privacy_selectors: settings.recording.privacy_selectors.join('\n'),
  },
  retention: { activity_days: settings.retention.activity_days, security_days: settings.retention.security_days },
  production: { enabled: settings.production.enabled },
  automation: { ai_enabled: settings.automation.ai_enabled, max_ai_steps_per_session: settings.automation.max_ai_steps_per_session },
  publishing: {
    learnings_enabled: settings.publishing.learnings_enabled,
    social_enabled: settings.publishing.social_enabled,
    separate_approver: settings.publishing.separate_approver,
  },
  video: {
    generation_enabled: settings.video.generation_enabled,
    brand_color: settings.video.brand_color,
    intro_title: settings.video.intro_title,
    outro_title: settings.video.outro_title,
  },
  resource_hosts: settings.resource_hosts.join('\n'),
});

export const toSettingsInput = (form: SettingsForm): SimulatorSettingsInput => ({
  ...form,
  recording: {
    ...form.recording,
    default_fps: Number(form.recording.default_fps),
    privacy_selectors: linesOf(form.recording.privacy_selectors),
  },
  resource_hosts: hostsOf(form.resource_hosts),
});

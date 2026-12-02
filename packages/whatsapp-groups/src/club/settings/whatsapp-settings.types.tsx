import { z } from 'zod';
import type { ClubWhatsappTrigger, WhatsappSettings, WhatsappSettingsInput } from '../queries';

/**
 * One club's WhatsApp automation as the form edits it. The bounds are the
 * server's (clubWa.settings.ts); the server checks every value again and
 * resolves each group itself, so a form only names account + group.
 */

/** Every trigger, in the order the form lists them. */
export const TRIGGERS = ['MEMBER_JOINED', 'FREE_BOOKING_CONFIRMED', 'PAID_BOOKING_CONFIRMED', 'POD_PUBLISHED', 'POD_SOLD_OUT', 'ATTENDEE_BACKOUT', 'REFUND_PROCESSED', 'POD_CANCELLED', 'POD_RESCHEDULED', 'POD_REMINDER'] as const satisfies readonly ClubWhatsappTrigger[];

export const BATCH_WINDOWS = [1, 5, 10, 15, 30] as const;
export const INTERVAL_BOUNDS = { min: 1, max: 1440 } as const;
export const TEMPLATE_MAX = 3000;
export const WELCOME_MAX = 1000;
export const FOLLOWER_MODES = ['OFF', 'EVERY_JOIN', 'EVERY_N_JOINS'] as const;
export const FOLLOWER_EVERY_BOUNDS = { min: 2, max: 100 } as const;

export interface SettingsMessages {
  pickGroup: string;
  interval: string;
  tooLong: (max: number) => string;
  onePrimary: string;
  every: string;
}

const destination = (m: SettingsMessages) =>
  z.object({
    /** "<account_key>|<group_jid>": one pick names both, since a group is reached through an account. */
    group: z.string().min(1, m.pickGroup),
    primary: z.boolean(),
    enabled: z.boolean(),
    batch_minutes: z.coerce.number().refine((value) => (BATCH_WINDOWS as readonly number[]).includes(value), m.interval),
    min_interval_minutes: z.coerce.number().int(m.interval).min(INTERVAL_BOUNDS.min, m.interval).max(INTERVAL_BOUNDS.max, m.interval),
  });

export const settingsSchema = (m: SettingsMessages) =>
  z
    .object({
      enabled: z.boolean(),
      paused: z.boolean(),
      destinations: z.array(destination(m)).max(10),
      triggers: z.array(z.object({ trigger: z.enum(TRIGGERS), enabled: z.boolean() })),
      announcement_template: z.string().max(TEMPLATE_MAX, m.tooLong(TEMPLATE_MAX)),
      welcome_template: z.string().max(WELCOME_MAX, m.tooLong(WELCOME_MAX)),
      follower_update_mode: z.enum(FOLLOWER_MODES),
      follower_update_every: z.coerce.number().int(m.every).min(FOLLOWER_EVERY_BOUNDS.min, m.every).max(FOLLOWER_EVERY_BOUNDS.max, m.every),
    })
    .superRefine((form, ctx) => {
      if (form.destinations.length > 1 && form.destinations.filter((entry) => entry.primary).length !== 1) {
        ctx.addIssue({ code: 'custom', path: ['destinations'], message: m.onePrimary });
      }
    });

/** What the boxes hold (a number box may hold text until it is checked), and what a checked form gives. */
export type SettingsFormInput = z.input<ReturnType<typeof settingsSchema>>;
export type SettingsForm = z.output<ReturnType<typeof settingsSchema>>;
export type DestinationForm = SettingsForm['destinations'][number];

export const groupKey = (accountKey: string, groupJid: string): string => `${accountKey}|${groupJid}`;

const splitGroup = (group: string): { account_key: string; group_jid: string } => {
  const [account_key = '', group_jid = ''] = group.split('|');
  return { account_key, group_jid };
};

export const BLANK_DESTINATION: DestinationForm = { group: '', primary: false, enabled: true, batch_minutes: 5, min_interval_minutes: 10 };

export const toSettingsForm = (settings: WhatsappSettings): SettingsForm => ({
  enabled: settings.enabled,
  paused: settings.paused,
  destinations: settings.destinations.map(({ account_key, group_jid, primary, enabled, batch_minutes, min_interval_minutes }) => ({ group: groupKey(account_key, group_jid), primary, enabled, batch_minutes, min_interval_minutes })),
  triggers: settings.triggers.map(({ trigger, enabled }) => ({ trigger, enabled })),
  announcement_template: settings.announcement_template,
  welcome_template: settings.welcome_template,
  follower_update_mode: settings.follower_update_mode,
  follower_update_every: settings.follower_update_every,
});

export const toSettingsInput = (form: SettingsForm): WhatsappSettingsInput => ({
  enabled: form.enabled,
  paused: form.paused,
  group_provider: 'OPENWA',
  destinations: form.destinations.map(({ group, ...entry }) => ({ ...splitGroup(group), ...entry, primary: form.destinations.length === 1 || entry.primary })),
  triggers: form.triggers,
  announcement_template: form.announcement_template,
  welcome_template: form.welcome_template,
  follower_update_mode: form.follower_update_mode,
  follower_update_every: form.follower_update_every,
});

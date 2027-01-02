import { z } from 'zod';

import type { Translate } from './translate';
import { isHttpsAddress } from './wa-group';

/**
 * One club's WhatsApp automation: the settings form and the "write to
 * followers" form. Shared by the MUI panel (`@duncit/whatsapp-groups`, Clubs
 * console + Partners club admin) and the native app's Club WhatsApp screen, so
 * both refuse the same input with the same sentences. The bounds are the
 * server's (clubWa.settings.ts, clubWa.message.ts); the server checks every
 * value again and resolves each group itself, so a form only names account +
 * group.
 */

/** Every trigger the server knows, in the order the form lists them. */
export const CLUB_WA_TRIGGERS = [
  'MEMBER_JOINED',
  'FREE_BOOKING_CONFIRMED',
  'PAID_BOOKING_CONFIRMED',
  'POD_PUBLISHED',
  'POD_SOLD_OUT',
  'ATTENDEE_BACKOUT',
  'REFUND_PROCESSED',
  'POD_CANCELLED',
  'POD_RESCHEDULED',
  'POD_REMINDER',
] as const;

export type ClubWaTrigger = (typeof CLUB_WA_TRIGGERS)[number];

export const CLUB_WA_BATCH_WINDOWS = [1, 5, 10, 15, 30] as const;
export const CLUB_WA_INTERVAL_BOUNDS = { min: 1, max: 1440 } as const;
export const CLUB_WA_TEMPLATE_MAX = 3000;
export const CLUB_WA_WELCOME_MAX = 1000;
export const CLUB_WA_MAX_GROUPS = 10;
export const CLUB_WA_FOLLOWER_MODES = ['OFF', 'EVERY_JOIN', 'EVERY_N_JOINS'] as const;
export const CLUB_WA_FOLLOWER_EVERY_BOUNDS = { min: 2, max: 100 } as const;
export const CLUB_WA_UPDATE_MIN = 10;
export const CLUB_WA_UPDATE_MAX = 500;

export type ClubWaFollowerMode = (typeof CLUB_WA_FOLLOWER_MODES)[number];

/** A group the club posts to, as the server stores it. */
export interface ClubWaDestination {
  id: string;
  account_key: string;
  account_phone: string;
  group_jid: string;
  community_jid: string;
  group_name: string;
  primary: boolean;
  enabled: boolean;
  batch_minutes: number;
  min_interval_minutes: number;
}

/** The club's settings as `clubWhatsappSettings` answers them. */
export interface ClubWaSettingsSource {
  club_id: string;
  enabled: boolean;
  paused: boolean;
  group_provider: 'OPENWA' | 'AISENSY';
  individual_provider: 'OPENWA' | 'AISENSY';
  destinations: ClubWaDestination[];
  triggers: { trigger: ClubWaTrigger; enabled: boolean }[];
  announcement_template: string;
  welcome_template: string;
  follower_update_mode: ClubWaFollowerMode;
  follower_update_every: number;
  last_follower_message_at: string | null;
  updated_at: string | null;
}

/** What `saveClubWhatsappSettings` takes. */
export interface ClubWaSettingsInput {
  enabled: boolean;
  paused: boolean;
  group_provider: 'OPENWA';
  destinations: { account_key: string; group_jid: string; primary: boolean; enabled: boolean; batch_minutes: number; min_interval_minutes: number }[];
  triggers: { trigger: ClubWaTrigger; enabled: boolean }[];
  announcement_template: string;
  welcome_template: string;
  follower_update_mode: ClubWaFollowerMode;
  follower_update_every: number;
}

export interface ClubWaSettingsMessages {
  pickGroup: string;
  interval: string;
  tooLong: (max: number) => string;
  onePrimary: string;
  every: string;
}

/** The settings form's sentences, from the `directory.clubs.whatsapp.rules.*` keys both surfaces read. */
export const clubWaSettingsMessages = (t: Translate): ClubWaSettingsMessages => ({
  pickGroup: t('directory.clubs.whatsapp.rules.pickGroup'),
  interval: t('directory.clubs.whatsapp.rules.interval'),
  tooLong: (max) => t('directory.clubs.whatsapp.rules.tooLong', { vars: { max } }),
  onePrimary: t('directory.clubs.whatsapp.rules.onePrimary'),
  every: t('directory.clubs.whatsapp.rules.every'),
});

const destination = (m: ClubWaSettingsMessages) =>
  z.object({
    /** "<account_key>|<group_jid>": one pick names both, since a group is reached through an account. */
    group: z.string().min(1, m.pickGroup),
    primary: z.boolean(),
    enabled: z.boolean(),
    batch_minutes: z.coerce.number().refine((value) => (CLUB_WA_BATCH_WINDOWS as readonly number[]).includes(value), m.interval),
    min_interval_minutes: z.coerce.number().int(m.interval).min(CLUB_WA_INTERVAL_BOUNDS.min, m.interval).max(CLUB_WA_INTERVAL_BOUNDS.max, m.interval),
  });

export const makeClubWaSettingsSchema = (m: ClubWaSettingsMessages) =>
  z
    .object({
      enabled: z.boolean(),
      paused: z.boolean(),
      destinations: z.array(destination(m)).max(CLUB_WA_MAX_GROUPS),
      triggers: z.array(z.object({ trigger: z.enum(CLUB_WA_TRIGGERS), enabled: z.boolean() })),
      announcement_template: z.string().max(CLUB_WA_TEMPLATE_MAX, m.tooLong(CLUB_WA_TEMPLATE_MAX)),
      welcome_template: z.string().max(CLUB_WA_WELCOME_MAX, m.tooLong(CLUB_WA_WELCOME_MAX)),
      follower_update_mode: z.enum(CLUB_WA_FOLLOWER_MODES),
      follower_update_every: z.coerce
        .number()
        .int(m.every)
        .min(CLUB_WA_FOLLOWER_EVERY_BOUNDS.min, m.every)
        .max(CLUB_WA_FOLLOWER_EVERY_BOUNDS.max, m.every),
    })
    .superRefine((form, ctx) => {
      if (form.destinations.length > 1 && form.destinations.filter((entry) => entry.primary).length !== 1) {
        ctx.addIssue({ code: 'custom', path: ['destinations'], message: m.onePrimary });
      }
    });

/** What the boxes hold (a number box may hold text until it is checked), and what a checked form gives. */
export type ClubWaSettingsFormInput = z.input<ReturnType<typeof makeClubWaSettingsSchema>>;
export type ClubWaSettingsValues = z.output<ReturnType<typeof makeClubWaSettingsSchema>>;
export type ClubWaDestinationValues = ClubWaSettingsValues['destinations'][number];

export const clubWaGroupKey = (accountKey: string, groupJid: string): string => `${accountKey}|${groupJid}`;

const splitGroup = (group: string): { account_key: string; group_jid: string } => {
  const [account_key = '', group_jid = ''] = group.split('|');
  return { account_key, group_jid };
};

export const CLUB_WA_BLANK_DESTINATION: ClubWaDestinationValues = { group: '', primary: false, enabled: true, batch_minutes: 5, min_interval_minutes: 10 };

export const toClubWaSettingsForm = (settings: ClubWaSettingsSource): ClubWaSettingsValues => ({
  enabled: settings.enabled,
  paused: settings.paused,
  destinations: settings.destinations.map(({ account_key, group_jid, primary, enabled, batch_minutes, min_interval_minutes }) => ({
    group: clubWaGroupKey(account_key, group_jid),
    primary,
    enabled,
    batch_minutes,
    min_interval_minutes,
  })),
  triggers: settings.triggers.map(({ trigger, enabled }) => ({ trigger, enabled })),
  announcement_template: settings.announcement_template,
  welcome_template: settings.welcome_template,
  follower_update_mode: settings.follower_update_mode,
  follower_update_every: settings.follower_update_every,
});

/** A lone group is always the primary one. */
export const toClubWaSettingsInput = (form: ClubWaSettingsValues): ClubWaSettingsInput => ({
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

export interface ClubWaFollowerMessages {
  short: string;
  long: string;
  https: string;
}

/** The follower update's sentences, from `directory.clubs.whatsapp.message.*`. */
export const clubWaFollowerMessages = (t: Translate): ClubWaFollowerMessages => ({
  short: t('directory.clubs.whatsapp.message.short'),
  long: t('directory.clubs.whatsapp.message.long'),
  https: t('directory.clubs.whatsapp.message.https'),
});

/** One update to every follower: 10 to 500 characters and an optional https link. */
export const makeClubWaFollowerMessageSchema = (m: ClubWaFollowerMessages) =>
  z.object({
    update: z.string().trim().min(CLUB_WA_UPDATE_MIN, m.short).max(CLUB_WA_UPDATE_MAX, m.long),
    link: z
      .string()
      .trim()
      .refine((value) => value === '' || isHttpsAddress(value), m.https),
  });

export type ClubWaFollowerMessageValues = z.infer<ReturnType<typeof makeClubWaFollowerMessageSchema>>;

export const clubWaFollowerMessageDefaults: ClubWaFollowerMessageValues = { update: '', link: '' };

/** What the server takes: no link means the club's page. */
export const toClubWaFollowerMessageInput = (form: ClubWaFollowerMessageValues): { update: string; link?: string } =>
  form.link ? { update: form.update, link: form.link } : { update: form.update };

// The hub and its pages: both surfaces split the one settings form into these.

export const CLUB_WA_SETTINGS_VIEWS = ['groups', 'announce', 'followers', 'templates'] as const;
export const CLUB_WA_VIEWS = [...CLUB_WA_SETTINGS_VIEWS, 'preview', 'status', 'write', 'log'] as const;

export type ClubWaSettingsView = (typeof CLUB_WA_SETTINGS_VIEWS)[number];
export type ClubWaView = (typeof CLUB_WA_VIEWS)[number];

/** Each page's title key. */
export const CLUB_WA_VIEW_TITLE_KEY: Readonly<Record<ClubWaView, string>> = {
  groups: 'directory.clubs.whatsapp.groupsTitle',
  announce: 'directory.clubs.whatsapp.triggersTitle',
  followers: 'directory.clubs.whatsapp.followers.title',
  templates: 'directory.clubs.whatsapp.templatesTitle',
  preview: 'directory.clubs.whatsapp.previewTitle',
  status: 'directory.clubs.whatsapp.statusTitle',
  write: 'directory.clubs.whatsapp.message.title',
  log: 'directory.clubs.whatsapp.logTitle',
};

/** The page an address or a link names; anything else is the hub. */
export const clubWaViewOf = (value: string | null): ClubWaView | null => CLUB_WA_VIEWS.find((view) => view === value) ?? null;

/** Whether a page is part of the settings form (the hub, `null`, is too). */
export const isClubWaFormView = (view: ClubWaView | null): boolean => view === null || (CLUB_WA_SETTINGS_VIEWS as readonly string[]).includes(view);

const FIELD_VIEW: Readonly<Record<string, ClubWaSettingsView>> = {
  destinations: 'groups',
  triggers: 'announce',
  follower_update_mode: 'followers',
  follower_update_every: 'followers',
  announcement_template: 'templates',
  welcome_template: 'templates',
};

/** The page that shows a refused save's message: the one open if it has one, else the first that does. */
export const clubWaViewOfErrors = (errors: object, open: ClubWaView | null): ClubWaView | null => {
  const views = Object.keys(errors).map((field) => FIELD_VIEW[field]);
  return views.find((view) => view === open) ?? views[0] ?? open;
};

/** "1 group · Primary, On": how many groups, then how the primary one stands. */
export const clubWaGroupsCaption = (t: Translate, groups: readonly { primary: boolean; enabled: boolean }[]): string => {
  const count =
    groups.length === 1
      ? t('directory.clubs.whatsapp.hub.oneGroup')
      : t('directory.clubs.whatsapp.hub.groupCount', { vars: { count: groups.length } });
  const main = groups.find((group) => group.primary);
  if (!main) return count;
  const flags = [t('directory.clubs.whatsapp.primary'), ...(main.enabled ? [t('directory.clubs.whatsapp.groupOn')] : [])];
  return `${count} · ${flags.join(', ')}`;
};

/** "3 of 10 on". */
export const clubWaTriggersCaption = (t: Translate, triggers: readonly { enabled: boolean }[]): string =>
  t('directory.clubs.whatsapp.hub.triggerCount', { vars: { on: triggers.filter((entry) => entry.enabled).length, total: triggers.length } });

/** "Waiting 2 · Held back as repeats 1". */
export const clubWaStatusCaption = (t: Translate, status: { pending: number; suppressed: number }): string =>
  `${t('directory.clubs.whatsapp.pending')} ${status.pending} · ${t('directory.clubs.whatsapp.suppressed')} ${status.suppressed}`;

/** "12 messages". */
export const clubWaLogCaption = (t: Translate, total: number): string =>
  total === 1 ? t('directory.clubs.whatsapp.hub.oneMessage') : t('directory.clubs.whatsapp.hub.messageCount', { vars: { count: total } });

import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { z } from 'zod';
import type { AuthUser } from '@context';
import { validate } from '@utils/validate';
import { clubAdminService } from '@modules/clubs/clubAdmin/clubAdmin.service';
import { CLUB_WRITE_ROLES } from '@modules/clubs/club/club.roles';
import { WaConnectionModel, WaGroupModel } from '@modules/crm/whatsapp/whatsapp.model';
import { DEFAULT_ANNOUNCEMENT_TEMPLATE, DEFAULT_WELCOME_TEMPLATE } from './clubWa.announce';
import { BATCH_WINDOWS, CLUB_WA_PROVIDERS, CLUB_WA_TRIGGERS, DEFAULT_BATCH_MINUTES, DEFAULT_MIN_INTERVAL_MINUTES, DEFAULT_FOLLOWER_UPDATE_EVERY, DEFAULT_TRIGGERS, FOLLOWER_UPDATE_EVERY_BOUNDS, FOLLOWER_UPDATE_MODES, MAX_DESTINATIONS, MIN_INTERVAL_BOUNDS, type ClubWaTrigger } from './clubWa.constants';
import { ClubWaSettingsModel, type IClubWaSettings } from './clubWa.model';

/**
 * Reading and saving one club's WhatsApp automation. Who may: a platform
 * club writer (SUPER_ADMIN, CITY_ADMIN) or an admin of that club. A group is
 * picked by account and JID; everything else about it (session, community,
 * name, whether we may post) is looked up here, never taken from the form.
 */

const badInput = (message: string, field: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', field } });

/** SUPER_ADMIN and CITY_ADMIN: they may map any group a Duncit number is in. A club admin may not see those groups. */
export const isClubWriter = (actor: Pick<AuthUser, 'roles'>): boolean => actor.roles.some((role) => CLUB_WRITE_ROLES.includes(role));

export async function assertClubWaAccess(actor: AuthUser, clubId: string): Promise<Types.ObjectId> {
  if (!Types.ObjectId.isValid(clubId)) throw badInput('Pick a club.', 'club_id');
  if (!isClubWriter(actor)) await clubAdminService.assertClubAdmin(actor, clubId);
  return new Types.ObjectId(clubId);
}

const forbidden = (message: string) => new GraphQLError(message, { extensions: { code: 'FORBIDDEN', field: 'destinations' } });

const destinationInput = z.object({
  account_key: z.string().trim().min(1).max(60),
  group_jid: z.string().trim().regex(/^[\w.-]+@g\.us$/, 'Pick a WhatsApp group'),
  primary: z.boolean().default(false),
  enabled: z.boolean().default(true),
  batch_minutes: z.number().int().refine((value) => (BATCH_WINDOWS as readonly number[]).includes(value), 'Use 1, 5, 10, 15 or 30 minutes').default(DEFAULT_BATCH_MINUTES),
  min_interval_minutes: z.number().int().min(MIN_INTERVAL_BOUNDS.min).max(MIN_INTERVAL_BOUNDS.max).default(DEFAULT_MIN_INTERVAL_MINUTES),
});

const settingsInput = z.object({
  enabled: z.boolean(),
  paused: z.boolean().default(false),
  group_provider: z.enum(CLUB_WA_PROVIDERS).default('OPENWA'),
  individual_provider: z.enum(CLUB_WA_PROVIDERS).default('AISENSY'),
  destinations: z.array(destinationInput).max(MAX_DESTINATIONS).default([]),
  triggers: z.array(z.object({ trigger: z.enum(CLUB_WA_TRIGGERS), enabled: z.boolean() })).max(CLUB_WA_TRIGGERS.length).optional(),
  announcement_template: z.string().max(3000).default(''),
  welcome_template: z.string().max(1000).default(''),
  // Optional so an older client that does not know them never resets them.
  follower_update_mode: z.enum(FOLLOWER_UPDATE_MODES).optional(),
  follower_update_every: z.number().int().min(FOLLOWER_UPDATE_EVERY_BOUNDS.min, 'Use 2 to 100 bookings').max(FOLLOWER_UPDATE_EVERY_BOUNDS.max, 'Use 2 to 100 bookings').optional(),
});

export type ClubWaSettingsInput = z.input<typeof settingsInput>;

interface ResolvedGroup {
  session_id: string;
  account_phone: string;
  community_jid: string;
  group_name: string;
}

/** The group as the linked account sees it; refused when that account is not in it or may not post. */
async function resolveGroup(accountKey: string, groupJid: string): Promise<ResolvedGroup> {
  const account = await WaConnectionModel.findOne({ key: accountKey }).select('phone session_id').lean<{ phone?: string | null; session_id: string }>();
  if (!account?.phone) throw badInput('That WhatsApp account is not linked. Link it in CRM › WhatsApp first.', 'account_key');
  const group = await WaGroupModel.findOne({ group_jid: groupJid, 'accounts.phone': account.phone })
    .select('name community_jid is_announce accounts')
    .lean<{ name?: string; community_jid?: string | null; is_announce?: boolean; accounts?: { phone: string; is_admin: boolean }[] }>();
  if (!group) throw badInput('That account is not in this group. Refresh the groups, or pick one the account belongs to.', 'group_jid');
  const isAdmin = group.accounts?.some((entry) => entry.phone === account.phone && entry.is_admin) ?? false;
  if (group.is_announce && !isAdmin) throw badInput('Only admins can post in this group, and this account is not an admin there.', 'group_jid');
  return { session_id: account.session_id, account_phone: account.phone, community_jid: group.community_jid ?? '', group_name: group.name ?? '' };
}

function triggersOf(current: IClubWaSettings | null, input: z.infer<typeof settingsInput>): Record<string, boolean> {
  const base: Record<string, boolean> = current ? { ...DEFAULT_TRIGGERS, ...Object.fromEntries(CLUB_WA_TRIGGERS.map((trigger) => [trigger, Boolean(current.triggers?.[trigger])])) } : { ...DEFAULT_TRIGGERS };
  for (const { trigger, enabled } of input.triggers ?? []) base[trigger] = enabled;
  return base;
}

export const clubWaSettings = {
  async get(clubId: Types.ObjectId) {
    const doc = await ClubWaSettingsModel.findOne({ club_id: clubId }).lean<SettingsRow>();
    return toSettingsPub(clubId, doc);
  },

  async save(clubId: Types.ObjectId, raw: unknown, actor: AuthUser) {
    const input = await validate(settingsInput, raw);
    if (input.enabled && input.group_provider === 'AISENSY' && input.destinations.length > 0) {
      throw badInput('AiSensy cannot post into WhatsApp groups. Use OpenWA for groups.', 'group_provider');
    }
    const current = await ClubWaSettingsModel.findOne({ club_id: clubId });
    // A club admin tunes the groups a club writer mapped; adding one would mean seeing Duncit's numbers' groups.
    const mapped = new Set((current?.destinations ?? []).map((destination) => `${destination.account_key}|${destination.group_jid}`));
    const jids = new Set<string>();
    const destinations = [];
    for (const destination of input.destinations) {
      const key = `${destination.account_key}|${destination.group_jid}`;
      if (jids.has(key)) throw badInput('That group is listed twice.', 'destinations');
      if (!isClubWriter(actor) && !mapped.has(key)) throw forbidden('Only a Duncit city admin can add a WhatsApp group to a club.');
      jids.add(key);
      destinations.push({ ...destination, ...(await resolveGroup(destination.account_key, destination.group_jid)) });
    }
    if (destinations.length > 0 && !destinations.some((destination) => destination.primary)) destinations[0].primary = true;
    let primarySeen = false;
    for (const destination of destinations) {
      destination.primary = destination.primary && !primarySeen;
      primarySeen ||= destination.primary;
    }
    const { follower_update_mode, follower_update_every, ...rest } = input;
    const set = {
      ...rest,
      // Left out by the client (an older build), these stay as they were.
      ...(follower_update_mode ? { follower_update_mode } : {}),
      ...(follower_update_every ? { follower_update_every } : {}),
      destinations,
      triggers: triggersOf(current, input),
      updated_by_id: actor.id,
    };
    const doc = await ClubWaSettingsModel.findOneAndUpdate({ club_id: clubId }, { $set: set, $setOnInsert: { club_id: clubId } }, { new: true, upsert: true }).lean<SettingsRow>();
    return toSettingsPub(clubId, doc);
  },
};

/** A stored row as a lean read gives it. */
export type SettingsRow = Partial<Omit<IClubWaSettings, 'triggers'>> & { triggers?: Partial<Record<ClubWaTrigger, boolean>> };

export function toSettingsPub(clubId: Types.ObjectId, doc: SettingsRow | null) {
  return {
    club_id: String(clubId),
    enabled: doc?.enabled ?? false,
    paused: doc?.paused ?? false,
    group_provider: doc?.group_provider ?? 'OPENWA',
    individual_provider: doc?.individual_provider ?? 'AISENSY',
    destinations: (doc?.destinations ?? []).map((destination) => ({
      id: String(destination._id),
      account_key: destination.account_key,
      account_phone: destination.account_phone,
      session_id: destination.session_id,
      group_jid: destination.group_jid,
      community_jid: destination.community_jid,
      group_name: destination.group_name,
      primary: destination.primary,
      enabled: destination.enabled,
      batch_minutes: destination.batch_minutes,
      min_interval_minutes: destination.min_interval_minutes,
    })),
    triggers: CLUB_WA_TRIGGERS.map((trigger) => ({ trigger, enabled: doc ? Boolean(doc.triggers?.[trigger]) : DEFAULT_TRIGGERS[trigger] })),
    announcement_template: doc?.announcement_template || DEFAULT_ANNOUNCEMENT_TEMPLATE,
    welcome_template: doc?.welcome_template || DEFAULT_WELCOME_TEMPLATE,
    follower_update_mode: doc?.follower_update_mode ?? 'OFF',
    follower_update_every: doc?.follower_update_every ?? DEFAULT_FOLLOWER_UPDATE_EVERY,
    last_follower_message_at: doc?.last_follower_message_at ? new Date(doc.last_follower_message_at).toISOString() : null,
    updated_at: doc?.updated_at ? new Date(doc.updated_at).toISOString() : null,
  };
}

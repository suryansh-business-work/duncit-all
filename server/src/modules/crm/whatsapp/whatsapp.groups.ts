import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { validate } from '@utils/validate';
import { WaCommunicationModel, type WaCommSource } from '@modules/platform/whatsapp/waCommunication.model';
import { WaGroupActionModel, type WaGroupAction } from '@modules/platform/whatsapp/waGroupAction.model';
import { gatewayClient } from './whatsapp.gateway';
import { waLogs } from './whatsapp.logs';
import { setVerifiedGroupPicture } from './whatsapp.groups.picture';
import { CREATE_GROUP_OP, engineCanRun } from './whatsapp.engines';
import { DEFAULT_WA_ENGINE, WaConnectionModel, WaGroupModel } from './whatsapp.model';
import { normalizePhone } from './whatsapp.phone';
import { errorMessage } from './whatsapp.service';

/**
 * Running a WhatsApp group from a linked Duncit number: create it, add or
 * remove people, make or unmake admins, rename it, describe it, set its
 * picture, share or reset its invite link, and post into it.
 *
 * Every action happens on WhatsApp at once and is written to the gateway log
 * with who asked. A group is always named by its JID. Posts go into the one
 * WhatsApp communication log as GROUP messages: a group has no per-person
 * receipt we can trust, so nothing here claims a person read it.
 */

export interface GroupActor {
  id: string;
  name: string;
  source: WaCommSource;
}

const badInput = (message: string, field: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', field } });

const GROUP_JID = /^[\w.-]+@g\.us$/;
const MAX_PEOPLE = 256;

const account = z.string().trim().min(1).max(60);
const groupJid = z.string().trim().regex(GROUP_JID, 'Pick a WhatsApp group');
const phones = z.array(z.string()).min(1, 'Add at least one number').max(MAX_PEOPLE);

const createInput = z.object({ account_key: account, name: z.string().trim().min(1).max(100), phones });
const membersInput = z.object({ account_key: account, group_jid: groupJid, phones });
const textInput = (max: number) => z.object({ account_key: account, group_jid: groupJid, text: z.string().trim().min(1).max(max) });
const pictureInput = z.object({ account_key: account, group_jid: groupJid, url: z.url().refine((value) => /^https:\/\//.test(value), 'Use an https address') });
const groupInput = z.object({ account_key: account, group_jid: groupJid });
const postInput = z.object({ account_key: account, group_jid: groupJid, text: z.string().trim().max(4000).default(''), image_url: z.string().trim().default('') }).refine((post) => post.text || post.image_url, { message: 'Write a message or add a picture', path: ['text'] });

/** WhatsApp ids for the numbers typed, each checked. */
function participantsOf(raw: readonly string[]): string[] {
  return [
    ...new Set(
      raw.map((value) => {
        const { valid, phone } = normalizePhone(value);
        if (!valid) throw badInput(`${value} is not a valid number (8–15 digits, with country code).`, 'phones');
        return `${phone}@c.us`;
      })
    ),
  ];
}

interface Sender {
  key: string;
  phone: string;
  session_id: string;
  engine: string;
}

/** The linked account, connected; refused otherwise with where to fix it. */
async function connected(accountKey: string): Promise<Sender> {
  const row = await WaConnectionModel.findOne({ key: accountKey }).select('key phone session_id status engine').lean<{ key: string; phone?: string | null; session_id: string; status: string; engine?: string | null }>();
  if (!row?.phone) throw badInput('That WhatsApp account is not linked. Link it in CRM › WhatsApp › Accounts.', 'account_key');
  if (row.status !== 'CONNECTED') throw badInput('That WhatsApp account is not connected. Reconnect it in CRM › WhatsApp › Accounts.', 'account_key');
  return { key: row.key, phone: row.phone, session_id: row.session_id, engine: row.engine ?? DEFAULT_WA_ENGINE };
}

/**
 * Refuses, before WhatsApp is asked, an account whose engine cannot create groups (WhatsApp Web no
 * longer can), naming the connected accounts that can, or how to link one. Never switches the
 * group's creator to another number by itself: the person picks the account.
 */
async function assertCanCreateGroups(sender: Sender): Promise<void> {
  if (engineCanRun(CREATE_GROUP_OP, sender.engine)) return;
  const rows = await WaConnectionModel.find({ status: 'CONNECTED', phone: { $ne: null }, key: { $ne: sender.key } }).select('key phone engine').lean<{ key: string; phone: string; engine?: string | null }[]>();
  const able = rows.filter((row) => engineCanRun(CREATE_GROUP_OP, row.engine));
  const where = able.length
    ? `Create it from ${able.map((row) => `+${row.phone} (account ${row.key})`).join(' or ')}.`
    : 'Link this number on the Baileys engine too (CRM › WhatsApp › Accounts › Add account › Baileys), then create the group from that account.';
  throw badInput(`+${sender.phone} runs ${sender.engine}, which WhatsApp no longer lets create groups. ${where}`, 'account_key');
}

interface Target {
  sender: { key: string; phone: string };
  group_jid: string;
  group_name?: string;
  people_count?: number;
}

/** Writes the change to the group-action log, worked or not; a read (`action` null) is not a change. */
async function recordAction(action: WaGroupAction | null, target: Target, by: GroupActor, error: string): Promise<void> {
  if (!action) return;
  const known = target.group_name ?? (await WaGroupModel.findOne({ group_jid: target.group_jid }).select('name').lean<{ name?: string }>())?.name ?? '';
  await WaGroupActionModel.create({
    action,
    account_key: target.sender.key,
    account_phone: target.sender.phone,
    group_jid: target.group_jid,
    group_name: known,
    people_count: target.people_count ?? 0,
    source: by.source,
    initiated_by_id: by.id,
    initiated_by_name: by.name,
    ok: error === '',
    error,
  });
}

/** Runs one action on WhatsApp, logs it, and turns a gateway failure into a readable refusal. */
async function act<T>(action: WaGroupAction | null, code: string, message: string, target: Target, by: GroupActor, work: () => Promise<T>): Promise<T> {
  try {
    const result = await work();
    await waLogs.event(code, message, target.sender.key, by);
    await recordAction(action, target, by, '');
    return result;
  } catch (error) {
    const reason = errorMessage(error);
    await waLogs.error('gateway', error, `A group change failed (${code}) on ${target.group_jid || target.group_name}.`, undefined, target.sender.key);
    await recordAction(action, target, by, reason.slice(0, 500));
    // A refusal the server itself words (the picture did not change) is passed on as it is.
    if (error instanceof GraphQLError && error.extensions.reason === 'PICTURE_NOT_CHANGED') throw error;
    throw new GraphQLError(`WhatsApp refused: ${reason}`, { extensions: { code: 'BAD_GATEWAY' } });
  }
}

const jidOf = (created: unknown): string => {
  const value = (created as { id?: unknown; gid?: unknown; groupId?: unknown } | null) ?? {};
  const raw = [value.id, value.gid, value.groupId].find((entry) => typeof entry === 'string' || (typeof entry === 'object' && entry !== null));
  if (typeof raw === 'string') return raw;
  return String((raw as { _serialized?: unknown } | undefined)?._serialized ?? '');
};

export const waGroups = {
  async create(raw: unknown, by: GroupActor) {
    const input = await validate(createInput, raw);
    const sender = await connected(input.account_key);
    await assertCanCreateGroups(sender);
    const participants = participantsOf(input.phones);
    const client = await gatewayClient();
    const created = await act('CREATED', 'GROUP_CREATED', `Group "${input.name}" was created.`, { sender, group_jid: '', group_name: input.name, people_count: participants.length }, by, () => client.createGroup(sender.session_id, input.name, participants));
    const group_jid = jidOf(created);
    if (GROUP_JID.test(group_jid)) {
      await WaGroupActionModel.findOneAndUpdate({ action: 'CREATED', account_key: sender.key, group_jid: '', group_name: input.name, ok: true }, { $set: { group_jid } }, { sort: { created_at: -1 } });
      await WaGroupModel.updateOne(
        { connection_key: 'default', group_jid },
        { $set: { name: input.name, members_count: participants.length + 1, is_admin: true, accounts: [{ phone: sender.phone, is_admin: true }] }, $setOnInsert: { connection_key: 'default', group_jid } },
        { upsert: true }
      );
    }
    return { group_jid, name: input.name };
  },

  async addMembers(raw: unknown, by: GroupActor) {
    const input = await validate(membersInput, raw);
    const participants = participantsOf(input.phones);
    const sender = await connected(input.account_key);
    const client = await gatewayClient();
    await act('MEMBERS_ADDED', 'GROUP_MEMBERS_ADDED', `${input.phones.length} people were added to a group.`, { sender, group_jid: input.group_jid, people_count: participants.length }, by, () => client.addParticipants(sender.session_id, input.group_jid, participants));
    return true;
  },

  async removeMembers(raw: unknown, by: GroupActor) {
    const input = await validate(membersInput, raw);
    const participants = participantsOf(input.phones);
    const sender = await connected(input.account_key);
    const client = await gatewayClient();
    await act('MEMBERS_REMOVED', 'GROUP_MEMBERS_REMOVED', `${input.phones.length} people were removed from a group.`, { sender, group_jid: input.group_jid, people_count: participants.length }, by, () => client.removeParticipants(sender.session_id, input.group_jid, participants));
    return true;
  },

  async promoteAdmins(raw: unknown, by: GroupActor) {
    const input = await validate(membersInput, raw);
    const participants = participantsOf(input.phones);
    const sender = await connected(input.account_key);
    const client = await gatewayClient();
    await act('ADMINS_PROMOTED', 'GROUP_ADMINS_PROMOTED', `${input.phones.length} people were made group admins.`, { sender, group_jid: input.group_jid, people_count: participants.length }, by, () => client.promoteParticipants(sender.session_id, input.group_jid, participants));
    return true;
  },

  async demoteAdmins(raw: unknown, by: GroupActor) {
    const input = await validate(membersInput, raw);
    const participants = participantsOf(input.phones);
    const sender = await connected(input.account_key);
    const client = await gatewayClient();
    await act('ADMINS_DEMOTED', 'GROUP_ADMINS_DEMOTED', `${input.phones.length} people are no longer group admins.`, { sender, group_jid: input.group_jid, people_count: participants.length }, by, () => client.demoteParticipants(sender.session_id, input.group_jid, participants));
    return true;
  },

  async rename(raw: unknown, by: GroupActor) {
    const input = await validate(textInput(100), raw);
    const sender = await connected(input.account_key);
    const client = await gatewayClient();
    await act('RENAMED', 'GROUP_RENAMED', `A group was renamed to "${input.text}".`, { sender, group_jid: input.group_jid, group_name: input.text }, by, () => client.setGroupSubject(sender.session_id, input.group_jid, input.text));
    await WaGroupModel.updateOne({ group_jid: input.group_jid }, { $set: { name: input.text } });
    return true;
  },

  async describe(raw: unknown, by: GroupActor) {
    const input = await validate(textInput(2048), raw);
    const sender = await connected(input.account_key);
    const client = await gatewayClient();
    await act('DESCRIBED', 'GROUP_DESCRIBED', 'A group description was changed.', { sender, group_jid: input.group_jid }, by, () => client.setGroupDescription(sender.session_id, input.group_jid, input.text));
    await WaGroupModel.updateOne({ group_jid: input.group_jid }, { $set: { description: input.text } });
    return true;
  },

  async setPicture(raw: unknown, by: GroupActor) {
    const input = await validate(pictureInput, raw);
    const sender = await connected(input.account_key);
    const client = await gatewayClient();
    const confirmed = await act('PICTURE_SET', 'GROUP_PICTURE_SET', 'A group picture was changed.', { sender, group_jid: input.group_jid }, by, () => setVerifiedGroupPicture(client, sender.session_id, input.group_jid, input.url));
    if (!confirmed) await waLogs.event('GROUP_PICTURE_UNCONFIRMED', `WhatsApp accepted the picture of ${input.group_jid}, but it could not be read back to confirm it.`, sender.key, by);
    return true;
  },

  async inviteLink(raw: unknown, by: GroupActor) {
    const input = await validate(groupInput, raw);
    const sender = await connected(input.account_key);
    const client = await gatewayClient();
    const invite = await act(null, 'GROUP_INVITE_READ', 'A group invite link was read.', { sender, group_jid: input.group_jid }, by, () => client.groupInviteLink(sender.session_id, input.group_jid));
    return invite?.inviteLink ?? (invite?.inviteCode ? `https://chat.whatsapp.com/${invite.inviteCode}` : '');
  },

  async resetInviteLink(raw: unknown, by: GroupActor) {
    const input = await validate(groupInput, raw);
    const sender = await connected(input.account_key);
    const client = await gatewayClient();
    await act('INVITE_RESET', 'GROUP_INVITE_RESET', 'A group invite link was reset; the old one no longer works.', { sender, group_jid: input.group_jid }, by, () => client.revokeGroupInvite(sender.session_id, input.group_jid));
    return waGroups.inviteLink(raw, by);
  },

  /** A post written by a person (or an AI with their yes) into one group, recorded in the communication log. */
  async post(raw: unknown, by: GroupActor) {
    const input = await validate(postInput, raw);
    const sender = await connected(input.account_key);
    const group = await WaGroupModel.findOne({ group_jid: input.group_jid }).select('name').lean<{ name?: string }>();
    const row = await WaCommunicationModel.create({
      provider: 'OPENWA',
      account_key: sender.key,
      account_phone: sender.phone,
      recipient_kind: 'GROUP',
      destination: input.group_jid,
      destination_name: group?.name ?? '',
      text: input.text,
      media_url: input.image_url,
      source: by.source,
      trigger: 'CRM_GROUP_POST',
      initiated_by_id: by.id,
      initiated_by_name: by.name,
      status: 'SENDING',
      attempts: [{ at: new Date(), status: 'SENDING', error: '' }],
    });
    const client = await gatewayClient();
    try {
      const sent = input.image_url
        ? await client.sendMedia(sender.session_id, 'image', { chatId: input.group_jid, url: input.image_url, caption: input.text })
        : await client.sendText(sender.session_id, input.group_jid, input.text);
      await WaCommunicationModel.updateOne({ _id: row._id }, { $set: { status: 'SENT', sent_at: new Date(), provider_message_id: sent?.messageId ?? sent?.id ?? '' }, $push: { attempts: { at: new Date(), status: 'SENT', error: '' } } });
    } catch (error) {
      const reason = errorMessage(error).slice(0, 500);
      await WaCommunicationModel.updateOne({ _id: row._id }, { $set: { status: 'FAILED', error: reason }, $push: { attempts: { at: new Date(), status: 'FAILED', error: reason } } });
      await waLogs.error('send', error, 'A group message could not be sent.', undefined, sender.key);
    }
    return WaCommunicationModel.findById(row._id);
  },

  /** What was said in a group lately, as the linked account sees it. */
  async history(raw: unknown, limit: number) {
    const input = await validate(groupInput, raw);
    const sender = await connected(input.account_key);
    const client = await gatewayClient();
    const rows = await client.history(sender.session_id, input.group_jid, Math.min(Math.max(limit, 1), 100));
    return rows.map((message) => ({
      id: message.id ?? '',
      from_me: message.fromMe === true,
      author: message.fromMe ? sender.phone : (message.senderPhone ?? message.contact?.number ?? ''),
      author_name: message.contact?.pushName ?? message.contact?.name ?? '',
      text: message.body ?? '',
      kind: message.type ?? 'chat',
      has_media: Boolean(message.media),
      sent_at: message.timestamp ? new Date(message.timestamp * 1000).toISOString() : null,
    }));
  },
};

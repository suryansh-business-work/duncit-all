import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { isEmailAddress } from '@utils/email';
import { inSequence } from '@utils/in-sequence';
import { listChannels, listUsers, teamInfo, type SlackChannel } from './slack.gateway';
import * as admin from './slack.admin.gateway';

/**
 * Channel management for the Communications console and the Duncit MCP.
 *
 * Every input is checked here against Slack's own rules before a call is made,
 * so a person (or an AI client) gets a field-level reason instead of Slack's
 * `invalid_name_specials`. Each change is logged with who asked for it.
 */

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

/** Slack: lowercase letters, digits, hyphens and underscores, at most 80 characters. */
const CHANNEL_NAME_RE = /^[a-z0-9][a-z0-9_-]{0,79}$/;
const CHANNEL_ID_RE = /^[CG][A-Z0-9]{6,}$/;
const USER_ID_RE = /^[UW][A-Z0-9]{6,}$/;
const MESSAGE_TS_RE = /^\d{9,11}\.\d{1,6}$/;
const TOPIC_MAX = 250;
const MAX_INVITEES = 100;

function channelName(raw: unknown): string {
  const name = String(raw ?? '').trim().toLowerCase();
  if (!CHANNEL_NAME_RE.test(name)) {
    throw badInput('A channel name uses lowercase letters, numbers, hyphens and underscores only, up to 80 characters.');
  }
  return name;
}

function channelId(raw: unknown): string {
  const id = String(raw ?? '').trim();
  if (!CHANNEL_ID_RE.test(id)) throw badInput('A Slack channel ID looks like C0123ABCD.');
  return id;
}

function userId(raw: unknown): string {
  const id = String(raw ?? '').trim();
  if (!USER_ID_RE.test(id)) throw badInput('A Slack member ID looks like U0123ABCD.');
  return id;
}

function messageTs(raw: unknown): string {
  const ts = String(raw ?? '').trim();
  if (!MESSAGE_TS_RE.test(ts)) throw badInput('A Slack message ts looks like 1723545600.001200.');
  return ts;
}

function shortText(raw: unknown, label: string): string {
  const text = String(raw ?? '').trim();
  if (text.length > TOPIC_MAX) throw badInput(`The ${label} can be at most ${TOPIC_MAX} characters.`);
  return text;
}

async function withLink(channel: SlackChannel) {
  const team = await teamInfo();
  const base = team.url.replace(/\/$/, '');
  return { ...channel, link: base ? `${base}/archives/${channel.id}` : '' };
}

export interface CreateSlackChannelInput {
  name: string;
  is_private?: boolean | null;
  topic?: string | null;
  purpose?: string | null;
}

export const slackAdminService = {
  async create(input: CreateSlackChannelInput, actor: string) {
    const name = channelName(input?.name);
    const topic = shortText(input?.topic, 'topic');
    const purpose = shortText(input?.purpose, 'purpose');
    if ((await listChannels()).some((c) => c.name === name)) throw badInput(`#${name} already exists.`);
    const channel = await admin.createChannel(name, input?.is_private === true);
    // The bot that creates a channel is in it, so topic and purpose can be set straight away.
    if (topic) await admin.setChannelTopic(channel.id, topic);
    if (purpose) await admin.setChannelPurpose(channel.id, purpose);
    logs.server.info('slack', 'create-channel', { channel: channel.id, name, actor });
    return withLink({ ...channel, topic: topic || channel.topic, is_member: true });
  },

  async info(rawId: string) {
    return withLink(await admin.channelInfo(channelId(rawId)));
  },

  async rename(rawId: string, rawName: string, actor: string) {
    const channel = await admin.renameChannel(channelId(rawId), channelName(rawName));
    logs.server.info('slack', 'rename-channel', { channel: channel.id, actor });
    return withLink(channel);
  },

  async setTopic(rawId: string, rawTopic: string, actor: string) {
    const id = channelId(rawId);
    await admin.setChannelTopic(id, shortText(rawTopic, 'topic'));
    logs.server.info('slack', 'set-topic', { channel: id, actor });
    return withLink(await admin.channelInfo(id));
  },

  async setPurpose(rawId: string, rawPurpose: string, actor: string) {
    const id = channelId(rawId);
    await admin.setChannelPurpose(id, shortText(rawPurpose, 'purpose'));
    logs.server.info('slack', 'set-purpose', { channel: id, actor });
    return withLink(await admin.channelInfo(id));
  },

  async archive(rawId: string, actor: string) {
    const id = channelId(rawId);
    await admin.archiveChannel(id);
    logs.server.info('slack', 'archive-channel', { channel: id, actor });
    return true;
  },

  /** Members as people (name + avatar), not bare ids. */
  async members(rawId: string) {
    const [ids, users] = await Promise.all([admin.channelMemberIds(channelId(rawId)), listUsers()]);
    return ids.map((id) => {
      const user = users.get(id);
      return { id, name: user?.name ?? id, avatar: user?.avatar ?? '', is_bot: user?.is_bot ?? false };
    });
  },

  /** Everyone in the workspace, people first — what an invite picker offers. */
  async users() {
    const users = [...(await listUsers()).values()];
    return users.sort((a, b) => Number(a.is_bot) - Number(b.is_bot) || a.name.localeCompare(b.name));
  },

  /** Invite by member id and/or work email; emails are resolved first so one bad address names itself. */
  async invite(rawId: string, input: { user_ids?: string[] | null; emails?: string[] | null }, actor: string) {
    const id = channelId(rawId);
    const ids = (input?.user_ids ?? []).map(userId);
    // One lookup per address, in order, so the first unknown one names itself and stops the invite.
    const byEmail = await inSequence(input?.emails ?? [], async (raw) => {
      const email = String(raw ?? '').trim().toLowerCase();
      if (!isEmailAddress(email)) throw badInput(`"${email}" is not an email address.`);
      const found = await admin.userIdByEmail(email).catch(() => '');
      if (!found) throw badInput(`Nobody in the Slack workspace uses ${email}.`);
      return found;
    });
    const unique = [...new Set([...ids, ...byEmail])];
    if (unique.length === 0) throw badInput('Add at least one person to invite.');
    if (unique.length > MAX_INVITEES) throw badInput(`Invite at most ${MAX_INVITEES} people at a time.`);
    const channel = await admin.inviteToChannel(id, unique);
    logs.server.info('slack', 'invite', { channel: id, count: unique.length, actor });
    return withLink(channel);
  },

  async remove(rawId: string, rawUser: string, actor: string) {
    const id = channelId(rawId);
    await admin.removeFromChannel(id, userId(rawUser));
    logs.server.info('slack', 'remove-member', { channel: id, actor });
    return true;
  },

  async permalink(rawId: string, rawTs: string) {
    return await admin.messagePermalink(channelId(rawId), messageTs(rawTs));
  },

  async updateMessage(rawId: string, rawTs: string, rawText: string, actor: string) {
    const text = String(rawText ?? '').trim();
    if (!text) throw badInput('Write the new text of the message.');
    const id = channelId(rawId);
    await admin.updateMessage(id, messageTs(rawTs), text);
    logs.server.info('slack', 'update-message', { channel: id, actor });
    return true;
  },

  async deleteMessage(rawId: string, rawTs: string, actor: string) {
    const id = channelId(rawId);
    await admin.deleteMessage(id, messageTs(rawTs));
    logs.server.info('slack', 'delete-message', { channel: id, actor });
    return true;
  },
};

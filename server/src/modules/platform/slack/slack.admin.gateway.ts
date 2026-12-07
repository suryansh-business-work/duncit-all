import { slackGet, slackPost, toChannel, type SlackChannel } from './slack.gateway';

/**
 * Channel management on top of the Slack gateway: create, rename, topic,
 * purpose, archive, people in and out, and message permalinks.
 *
 * Kept apart from slack.gateway.ts because these are the calls only the Duncit
 * MCP and the Communications console's channel actions make, and every one of
 * them needs a scope (channels:manage / groups:write) an older install may not
 * hold. Each is one REST call; Slack's own refusal (missing_scope, name_taken,
 * not_in_channel…) comes back through the gateway's slackFailure as an error a
 * person can act on.
 */

/** A message's shareable link. chat.getPermalink needs no scope beyond the token. */
export async function messagePermalink(channel: string, ts: string): Promise<string> {
  const data = await slackGet('chat.getPermalink', { channel, message_ts: ts });
  return String(data.permalink ?? '');
}

export async function createChannel(name: string, isPrivate: boolean): Promise<SlackChannel> {
  const data = await slackPost('conversations.create', { name, is_private: isPrivate });
  return toChannel(data.channel ?? {});
}

export async function channelInfo(channel: string): Promise<SlackChannel> {
  const data = await slackGet('conversations.info', { channel, include_num_members: 'true' });
  return toChannel(data.channel ?? { id: channel });
}

export async function renameChannel(channel: string, name: string): Promise<SlackChannel> {
  const data = await slackPost('conversations.rename', { channel, name });
  return toChannel(data.channel ?? { id: channel });
}

export async function setChannelTopic(channel: string, topic: string): Promise<void> {
  await slackPost('conversations.setTopic', { channel, topic });
}

export async function setChannelPurpose(channel: string, purpose: string): Promise<void> {
  await slackPost('conversations.setPurpose', { channel, purpose });
}

export async function archiveChannel(channel: string): Promise<void> {
  await slackPost('conversations.archive', { channel });
}

/** Slack takes the invitees as one comma string, at most 1000 per call. */
export async function inviteToChannel(channel: string, userIds: readonly string[]): Promise<SlackChannel> {
  const data = await slackPost('conversations.invite', { channel, users: userIds.join(',') });
  return toChannel(data.channel ?? { id: channel });
}

export async function removeFromChannel(channel: string, userId: string): Promise<void> {
  await slackPost('conversations.kick', { channel, user: userId });
}

const MEMBER_PAGE_SIZE = '200';
const MAX_MEMBER_PAGES = 25;

/** Every member id of a channel, following Slack's cursor (page cap is a runaway guard). */
export async function channelMemberIds(channel: string): Promise<string[]> {
  const ids: string[] = [];
  // Each page needs the cursor of the one before it, so pages are read one by one.
  const readPage = async (page: number, cursor: string): Promise<void> => {
    const params: Record<string, string> = { channel, limit: MEMBER_PAGE_SIZE };
    if (cursor) params.cursor = cursor;
    const data = await slackGet('conversations.members', params);
    ids.push(...(data.members ?? []).map(String));
    const next = String(data.response_metadata?.next_cursor ?? '');
    if (next && page + 1 < MAX_MEMBER_PAGES) await readPage(page + 1, next);
  };
  await readPage(0, '');
  return ids;
}

/** A workspace member's id from their email (needs users:read.email). */
export async function userIdByEmail(email: string): Promise<string> {
  const data = await slackGet('users.lookupByEmail', { email });
  return String(data.user?.id ?? '');
}

export async function updateMessage(channel: string, ts: string, text: string): Promise<void> {
  await slackPost('chat.update', { channel, ts, text });
}

export async function deleteMessage(channel: string, ts: string): Promise<void> {
  await slackPost('chat.delete', { channel, ts });
}

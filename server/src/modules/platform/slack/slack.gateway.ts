import { GraphQLError } from 'graphql';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { outboundFetch } from '@utils/outboundFetch';

/**
 * Slack gateway — thin Web API wrapper. The bot token is owned by the Tech
 * portal (SLACK env category), never `.env`, read fresh via
 * {@link getRuntimeEnvValue}. No SDK — every call is a single REST request.
 * Slack always replies HTTP 200; the JSON body's `ok` flag decides success.
 */
const SLACK_API = 'https://slack.com/api';

/**
 * BOT TOKEN SCOPES, per method — the list nobody should have to rediscover
 * from a `missing_scope` error again.
 *
 *   conversations.list    channels:read     list public channels
 *                         groups:read       list private channels
 *   conversations.info    channels:read     is the bot in this channel?
 *                         groups:read
 *   team.info             team:read         workspace domain, for archive links
 *   chat.postMessage      chat:write        post messages + in-app feedback
 *   conversations.history channels:history  read a public channel's messages
 *                         groups:history    read a private channel's messages
 *   users.list            users:read        names + avatars for those messages
 *   conversations.join    channels:join     add the bot to a public channel
 *
 * Slack binds scopes to the token at INSTALL time, so a missing scope cannot be
 * fixed from this codebase — it is a workspace-admin action:
 *
 *   api.slack.com/apps -> the app -> OAuth & Permissions -> Bot Token Scopes
 *   -> add the scope -> "Reinstall to Workspace" -> paste the new xoxb- token
 *   into the Tech portal (Environment Variables -> Slack).
 *
 * The existing token keeps its old scope set until the app is reinstalled, so
 * adding the scope without reinstalling changes nothing.
 *
 * Scope is necessary but not sufficient for private channels: the bot only
 * sees a private channel it has been invited to (`/invite @the-bot`).
 */
const REQUIRED_SCOPES = new Map<string, string[]>([
  ['conversations.list', ['channels:read', 'groups:read']],
  ['conversations.info', ['channels:read', 'groups:read']],
  ['team.info', ['team:read']],
  ['chat.postMessage', ['chat:write']],
  ['conversations.history', ['channels:history', 'groups:history']],
  ['users.list', ['users:read']],
  ['conversations.join', ['channels:join']],
  ['files.getUploadURLExternal', ['files:write']],
  ['files.completeUploadExternal', ['files:write']],
  ['files.delete', ['files:write']],
  // Channel management (slack.admin.gateway.ts) — what the Duncit MCP's Slack
  // tools and the Communications console's channel actions call.
  ['conversations.create', ['channels:manage', 'groups:write']],
  ['conversations.rename', ['channels:manage', 'groups:write']],
  ['conversations.setTopic', ['channels:manage', 'groups:write']],
  ['conversations.setPurpose', ['channels:manage', 'groups:write']],
  ['conversations.archive', ['channels:manage', 'groups:write']],
  ['conversations.invite', ['channels:manage', 'groups:write']],
  ['conversations.kick', ['channels:manage', 'groups:write']],
  ['conversations.members', ['channels:read', 'groups:read']],
  ['users.lookupByEmail', ['users:read.email']],
]);

/**
 * Scopes that buy a convenience rather than a feature, and so must NOT count
 * against a token that works.
 *
 * `channels:join` only lets the portal add the bot to a public channel on your
 * behalf; without it the same thing is done by typing /invite in Slack. Putting
 * it in the required set would fail the connection test — and light up every
 * existing install as broken — for a workspace whose Slack is entirely fine.
 *
 * `files:write` is the same shape of thing. It carries the e2e run recordings
 * into the results channel; a workspace whose token predates it keeps every
 * other Slack feature and loses only the videos, which the run row then says so
 * about. Marking it required would report every existing install as broken.
 */
export const SLACK_OPTIONAL_SCOPES: string[] = [
  'channels:join',
  'files:write',
  // Channel management is the MCP's and the channel-actions menu's alone; a
  // token without these still posts every alert, so they cannot be required.
  'channels:manage',
  'groups:write',
  'users:read.email',
];

/** Every scope this gateway needs to do its job, deduped. */
export const SLACK_BOT_SCOPES: string[] = [
  ...new Set([...REQUIRED_SCOPES.values()].flat()),
].filter((scope) => !SLACK_OPTIONAL_SCOPES.includes(scope));

/** Slack sends scope lists as a comma string, sometimes with stray spaces. */
const parseScopes = (raw: string | null | undefined): string[] =>
  (raw ?? '')
    .split(',')
    .map((scope) => scope.trim())
    .filter(Boolean);

/**
 * Which of {@link SLACK_BOT_SCOPES} a token does NOT hold. `granted` is the
 * comma list Slack returns in the `x-oauth-scopes` response header, so a freshly
 * pasted token can be vetted before a call fails on it.
 */
export function missingBotScopes(granted: string): string[] {
  const held = new Set(parseScopes(granted));
  return SLACK_BOT_SCOPES.filter((scope) => !held.has(scope));
}

/** Slack errors that mean the token itself is dead, not the call. */
const TOKEN_ERRORS = new Set([
  'invalid_auth',
  'not_authed',
  'account_inactive',
  'token_revoked',
  'token_expired',
]);

const REINSTALL_HINT =
  'Add it at api.slack.com/apps -> your app -> OAuth & Permissions -> Bot Token Scopes, then reinstall the app to the workspace and paste the new token into Environment Variables -> Slack.';

/** Name the exact scope Slack asked for, so the fix needs no guesswork. */
function missingScopeMessage(method: string, data: any): string {
  const needed = parseScopes(data.needed);
  const required = needed.length > 0 ? needed : (REQUIRED_SCOPES.get(method) ?? []);
  const provided = parseScopes(data.provided);
  const has = provided.length > 0 ? ` The token currently has: ${provided.join(', ')}.` : '';
  return `Slack rejected ${method}: missing_scope — the bot token needs the scope ${required.join(', ')}. ${REINSTALL_HINT}${has}`;
}

function slackFailureMessage(method: string, error: string, data: any): string {
  if (error === 'missing_scope') return missingScopeMessage(method, data);
  if (TOKEN_ERRORS.has(error)) {
    return `Slack rejected ${method}: ${error} — the bot token is no longer valid. Reinstall the Slack app and paste the new xoxb- token into Environment Variables -> Slack.`;
  }
  return `Slack rejected ${method}: ${error}.`;
}

/**
 * Turn Slack's `{ ok: false, error, needed, provided }` into an error a human
 * can act on. The scopes also ride along in `extensions` so the portal and the
 * log pipeline see them as data, not only as prose.
 */
function slackFailure(method: string, data: any, status: number): GraphQLError {
  const error = String(data.error ?? '') || `HTTP ${status}`;
  const extensions: Record<string, unknown> = {
    code: 'BAD_GATEWAY',
    slack_method: method,
    slack_error: error,
  };
  const needed = parseScopes(data.needed);
  const provided = parseScopes(data.provided);
  if (needed.length > 0) extensions.slack_needed = needed;
  if (provided.length > 0) extensions.slack_provided = provided;
  return new GraphQLError(slackFailureMessage(method, error, data), { extensions });
}

async function botToken(): Promise<string> {
  const token = await getRuntimeEnvValue('SLACK_BOT_TOKEN');
  if (!token) {
    throw new GraphQLError('Slack is not configured. Add the bot token in the Tech portal.', {
      extensions: { code: 'BAD_REQUEST' },
    });
  }
  return token;
}

export async function isSlackConfigured(): Promise<boolean> {
  return !!(await getRuntimeEnvValue('SLACK_BOT_TOKEN'));
}

async function slackCall(
  method: string,
  query: string,
  init: RequestInit,
  token: string
): Promise<any> {
  // outboundFetch, so a Slack call that never left the box says why: an
  // announcement that failed on the wire recorded only 'fetch failed', both in
  // the log and in the build row's slack_error.
  const res = await outboundFetch('Slack', `${SLACK_API}/${method}${query}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...init.headers },
  });
  const data: any = await res.json().catch(() => ({}));
  // Slack answers HTTP 200 even when it refuses, so `ok` is the only signal —
  // never fall through, or a refused call reads as an empty result.
  if (!data.ok) throw slackFailure(method, data, res.status);
  return data;
}

/** Exported for slack.admin.gateway.ts only — every other caller goes through a named function here. */
export async function slackGet(method: string, params: Record<string, string>): Promise<any> {
  const token = await botToken();
  const qs = new URLSearchParams(params).toString();
  return slackCall(method, qs ? `?${qs}` : '', { method: 'GET' }, token);
}

/** Exported for slack.admin.gateway.ts only. */
export async function slackPost(method: string, body: Record<string, unknown>): Promise<any> {
  const token = await botToken();
  return slackCall(
    method,
    '',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(body),
    },
    token
  );
}

export interface SlackChannel {
  id: string;
  name: string;
  is_private: boolean;
  is_member: boolean;
  num_members: number;
  topic: string;
}

export const toChannel = (c: any): SlackChannel => ({
  id: String(c.id ?? ''),
  name: String(c.name ?? ''),
  is_private: !!c.is_private,
  is_member: !!c.is_member,
  num_members: Number(c.num_members ?? 0),
  topic: String(c.topic?.value ?? ''),
});

/** Slack allows up to 1000 per page but recommends no more than 200; larger
 * pages time out on big workspaces. The page cap is a runaway guard. */
const CHANNEL_PAGE_SIZE = '200';
const MAX_CHANNEL_PAGES = 25;

/**
 * Every public + private channel the bot can see, following Slack's cursor
 * pagination — one page silently dropped the rest of a large workspace.
 * Needs `channels:read` + `groups:read` on the bot token.
 */
export async function listChannels(): Promise<SlackChannel[]> {
  const channels: SlackChannel[] = [];
  let cursor = '';
  for (let page = 0; page < MAX_CHANNEL_PAGES; page += 1) {
    const params: Record<string, string> = {
      types: 'public_channel,private_channel',
      exclude_archived: 'true',
      limit: CHANNEL_PAGE_SIZE,
    };
    if (cursor) params.cursor = cursor;
    const data = await slackGet('conversations.list', params);
    channels.push(...(data.channels ?? []).map(toChannel));
    cursor = String(data.response_metadata?.next_cursor ?? '');
    if (!cursor) break;
  }
  return channels;
}

export interface SlackUser {
  id: string;
  name: string;
  avatar: string;
  is_bot: boolean;
}

/**
 * Directory cache. Every message in a channel names its author by id, so
 * rendering one screenful would otherwise be one users.info call per distinct
 * author, repeated on every poll. One users.list covers the workspace, and it
 * changes on the timescale of people joining a company.
 */
const USER_CACHE_MS = 10 * 60 * 1000;
let userCache: { at: number; users: Map<string, SlackUser> } | null = null;

const USER_PAGE_SIZE = '200';
const MAX_USER_PAGES = 25;

/** Everyone in the workspace, by id. Needs `users:read`. */
export async function listUsers(): Promise<Map<string, SlackUser>> {
  if (userCache && Date.now() - userCache.at < USER_CACHE_MS) return userCache.users;
  const users = new Map<string, SlackUser>();
  let cursor = '';
  for (let page = 0; page < MAX_USER_PAGES; page += 1) {
    const params: Record<string, string> = { limit: USER_PAGE_SIZE };
    if (cursor) params.cursor = cursor;
    const data = await slackGet('users.list', params);
    for (const m of data.members ?? []) {
      const id = String(m.id ?? '');
      if (!id) continue;
      users.set(id, {
        id,
        // real_name is what people recognise; `name` is the handle, which is
        // all a bot or a stripped-down profile has.
        name: String(m.profile?.real_name || m.real_name || m.name || id),
        avatar: String(m.profile?.image_48 ?? ''),
        is_bot: !!m.is_bot,
      });
    }
    cursor = String(data.response_metadata?.next_cursor ?? '');
    if (!cursor) break;
  }
  userCache = { at: Date.now(), users };
  return users;
}

export interface SlackMessage {
  ts: string;
  user_id: string;
  user_name: string;
  avatar: string;
  text: string;
  is_bot: boolean;
  /** Replies hanging off this message; the pane says so rather than hiding them. */
  reply_count: number;
}

/** Slack caps conversations.history at 1000; a chat pane wants the recent tail. */
const MAX_HISTORY = 200;

/**
 * The recent messages of one channel, OLDEST FIRST.
 *
 * Slack returns newest-first because it pages backwards through time; a chat
 * pane reads the other way, so the reversal happens here rather than in each
 * client. Needs `channels:history` / `groups:history`, and the bot must be a
 * member of the channel — Slack refuses history for a channel it is not in.
 */
export async function channelHistory(channel: string, limit: number): Promise<SlackMessage[]> {
  const capped = Math.min(Math.max(limit, 1), MAX_HISTORY);
  const data = await slackGet('conversations.history', {
    channel,
    limit: String(capped),
  });
  const users = await listUsers();
  const messages: SlackMessage[] = (data.messages ?? []).map((m: any) => {
    const userId = String(m.user ?? m.bot_id ?? '');
    const known = users.get(userId);
    // A bot post carries its display name inline and is usually absent from the
    // user directory, so its own username is the only name it has.
    const botName = String(m.username ?? m.bot_profile?.name ?? '');
    return {
      ts: String(m.ts ?? ''),
      user_id: userId,
      user_name: known?.name || botName || userId,
      avatar: known?.avatar || String(m.bot_profile?.icons?.image_48 ?? ''),
      text: String(m.text ?? ''),
      is_bot: known?.is_bot ?? Boolean(m.bot_id),
      reply_count: Number(m.reply_count ?? 0),
    };
  });
  return messages.reverse();
}

export interface SlackTeam {
  id: string;
  name: string;
  domain: string;
  url: string;
}

/** Workspace info — used to build shareable channel archive links. Needs
 * `team:read`; without it the channel list fails too, since the links come
 * from here. */
export async function teamInfo(): Promise<SlackTeam> {
  const data = await slackGet('team.info', {});
  const t = data.team ?? {};
  return {
    id: String(t.id ?? ''),
    name: String(t.name ?? ''),
    domain: String(t.domain ?? ''),
    url: String(t.url ?? (t.domain ? `https://${t.domain}.slack.com` : '')),
  };
}

/** All chat.postMessage options we surface — supports the full Slack message
 * surface (blocks/attachments/threads/mrkdwn/unfurls/broadcast/identity). */
export interface PostMessageInput {
  channel: string;
  text?: string;
  blocks?: unknown[];
  attachments?: unknown[];
  thread_ts?: string;
  reply_broadcast?: boolean;
  mrkdwn?: boolean;
  unfurl_links?: boolean;
  unfurl_media?: boolean;
  link_names?: boolean;
  icon_emoji?: string;
  username?: string;
}

export interface PostMessageResult {
  channel: string;
  ts: string;
}

/** Post a message (needs `chat:write`). Drops undefined keys so Slack only
 * sees what was set. */
export async function postMessage(input: PostMessageInput): Promise<PostMessageResult> {
  const body: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) body[key] = value;
  }
  const data = await slackPost('chat.postMessage', body);
  return { channel: String(data.channel ?? ''), ts: String(data.ts ?? '') };
}

/* ── files ────────────────────────────────────────────────────────────────── */

export interface SlackUploadUrl {
  upload_url: string;
  file_id: string;
}

/**
 * Reserve a slot for one file and get the URL its bytes go to (`files:write`).
 *
 * Slack's external upload is three calls, and the middle one is the reason this
 * exists as its own step: the returned `upload_url` is PRE-AUTHORISED, so
 * whoever holds it can POST the bytes without the bot token. That is what lets
 * CI send a 30 MB recording straight to Slack — the token never leaves this
 * process and the bytes never touch our disk.
 *
 * `length` is the exact byte count and Slack checks it: a wrong number is
 * rejected at the upload, not here.
 */
export async function getFileUploadUrl(
  filename: string,
  length: number
): Promise<SlackUploadUrl> {
  const data = await slackGet('files.getUploadURLExternal', {
    filename,
    length: String(length),
  });
  return { upload_url: String(data.upload_url ?? ''), file_id: String(data.file_id ?? '') };
}

/** One uploaded file, waiting to be shared. */
export interface SlackUploadedFile {
  id: string;
  title: string;
}

export interface SlackSharedFile {
  id: string;
  title: string;
  permalink: string;
}

/**
 * Slack's own ceiling on one completeUploadExternal call. More than this in a
 * single request is refused outright, so a sweep of twenty suites has to be
 * sent as chunks — hence the export: the caller does the chunking, because only
 * it knows what a sensible message looks like.
 */
export const SLACK_FILES_PER_MESSAGE = 10;

/**
 * Finish uploads and share them as ONE message (needs `files:write`).
 *
 * Passing `thread_ts` is what keeps twenty recordings out of the channel
 * proper: they hang under the run's own message instead of being twenty posts
 * nobody asked for.
 */
export async function completeFileUpload(input: {
  files: SlackUploadedFile[];
  channel?: string;
  thread_ts?: string;
  initial_comment?: string;
}): Promise<SlackSharedFile[]> {
  if (input.files.length > SLACK_FILES_PER_MESSAGE) {
    throw new GraphQLError(
      `Slack accepts at most ${SLACK_FILES_PER_MESSAGE} files per message — send them in chunks.`,
      { extensions: { code: 'BAD_REQUEST' } }
    );
  }
  const body: Record<string, unknown> = { files: input.files };
  if (input.channel) body.channel_id = input.channel;
  if (input.thread_ts) body.thread_ts = input.thread_ts;
  if (input.initial_comment) body.initial_comment = input.initial_comment;
  const data = await slackPost('files.completeUploadExternal', body);
  return (data.files ?? []).map((f: any) => ({
    id: String(f.id ?? ''),
    title: String(f.title ?? ''),
    permalink: String(f.permalink ?? ''),
  }));
}

/**
 * Remove a file from the workspace (needs `files:write`).
 *
 * A workspace has a storage quota and a nightly sweep of recordings would eat
 * it, so the run history's own ceiling has to reach into Slack as well as into
 * our database. `file_not_found` is success: something already deleted must not
 * block deleting the row that pointed at it.
 */
export async function deleteFile(fileId: string): Promise<void> {
  try {
    await slackPost('files.delete', { file: fileId });
  } catch (err) {
    const code = (err as GraphQLError)?.extensions?.slack_error;
    if (code === 'file_not_found' || code === 'file_deleted') return;
    throw err;
  }
}

/**
 * Add the bot to a PUBLIC channel (needs `channels:join`).
 *
 * There is no private equivalent, by Slack's design: a private channel can only
 * be joined by invitation from someone already in it, so the portal cannot fix
 * that case and must say so instead of failing obscurely.
 */
export async function joinChannel(channel: string): Promise<SlackChannel> {
  const data = await slackPost('conversations.join', { channel });
  return toChannel(data.channel ?? { id: channel });
}

/**
 * Make the bot a member of `channel` before it shares files there.
 *
 * chat.postMessage reaches a public channel the bot never joined (the
 * `chat:write.public` scope), but files.completeUploadExternal refuses anyone
 * outside it with `not_in_channel` — so a message lands and every file meant
 * for its thread is rejected. A bot already inside costs one
 * conversations.info; only one outside needs `channels:join`.
 */
export async function ensureChannelMember(channel: string): Promise<void> {
  const data = await slackGet('conversations.info', { channel });
  if (data.channel?.is_member) return;
  await joinChannel(channel);
}

/** Why each scope is needed, in the words of what breaks without it. */
const SCOPE_PURPOSE: Record<string, string> = {
  'channels:read': 'List the public channels in the workspace.',
  'groups:read': 'List the private channels the bot has been invited to.',
  'team:read': 'Read the workspace domain, which channel links are built from.',
  'chat:write': 'Post messages — replies from this page, build announcements and in-app feedback.',
  'channels:history': 'Read the messages in a public channel.',
  'groups:history': 'Read the messages in a private channel.',
  'users:read': 'Show the names and avatars of the people who wrote those messages.',
  'channels:join': 'Let this page add the bot to a public channel, instead of typing /invite in Slack.',
  'files:write':
    'Carry the e2e run recordings into the results channel, and remove them again when the run history is trimmed.',
  'channels:manage':
    'Create, rename, archive and set the topic of public channels, and add or remove people — from the Duncit MCP or the channel menu.',
  'groups:write': 'The same channel management for private channels the bot is in.',
  'users:read.email': 'Find a teammate by their work email, so the MCP can invite them to a channel.',
};

export interface SlackScopeStatus {
  scope: string;
  granted: boolean;
  required: boolean;
  purpose: string;
}

export interface SlackAuthStatus {
  team: string;
  /**
   * False when Slack did not send the x-oauth-scopes header. Every `granted`
   * below is then a guess, and the caller must say so rather than render a
   * confident list of red crosses.
   */
  scopes_known: boolean;
  scopes: SlackScopeStatus[];
}

/**
 * Which scopes the installed token actually holds.
 *
 * Slack reports them in a RESPONSE HEADER, not the body, which is why this does
 * its own fetch instead of going through slackCall — and why it is the only way
 * to answer "why can this bot not read that channel?" without waiting for the
 * call to fail.
 */
export async function authStatus(): Promise<SlackAuthStatus> {
  const token = await botToken();
  const res = await outboundFetch('Slack', `${SLACK_API}/auth.test`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
  });
  const data: any = await res.json().catch(() => ({}));
  if (!data.ok) throw slackFailure('auth.test', data, res.status);

  const header = res.headers?.get?.('x-oauth-scopes') ?? null;
  const held = new Set(parseScopes(header));
  const all = [...SLACK_BOT_SCOPES, ...SLACK_OPTIONAL_SCOPES];
  return {
    team: String(data.team ?? ''),
    scopes_known: header !== null,
    scopes: all.map((scope) => ({
      scope,
      granted: held.has(scope),
      required: !SLACK_OPTIONAL_SCOPES.includes(scope),
      purpose: SCOPE_PURPOSE[scope],
    })),
  };
}

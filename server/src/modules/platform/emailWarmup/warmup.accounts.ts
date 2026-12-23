import { GraphQLError } from 'graphql';
import { Types, isValidObjectId } from 'mongoose';
import { getUrlConfigs } from '@config/url-configs';
import { openToken, sealToken } from '@modules/crm/marketing/social/social.tokens';
import { envEntryService } from '@modules/platform/envEntry/envEntry.service';
import {
  buildConsentUrl,
  exchangeCode,
  googleOAuthCredentials,
  readIdToken,
  revokeGoogleToken,
  trimTrailingSlash,
  verifyOAuthState,
} from '@modules/platform/mailAutomation/gmail.oauth';
import { logs } from '@observability/log';
import { EMAIL_WARMUP_PURPOSE, GMAIL_MODIFY_SCOPE, LIMITS, MAX_MAILBOXES, WARMUP_PAGE_PATH, WARMUP_SCOPES } from './warmup.constants';
import { WarmupMailboxModel, WarmupMessageModel, type IWarmupMailbox } from './warmup.model';
import { forgetAccessToken } from './warmup.tokens';

/**
 * The pool's mailboxes: connect a Google Workspace mailbox ("Connect with
 * Google", the Mail Automation OAuth client and callback, told apart by the
 * signed state's purpose), add a Tech portal SMTP sender, switch warm-up on or
 * off, set a mailbox's own caps, and remove one (its Google grant is withdrawn).
 */

const notFound = () => new GraphQLError('That warm-up mailbox does not exist.', { extensions: { code: 'NOT_FOUND' } });
const badInput = (message: string, field: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', field } });

export interface SmtpSender {
  id: string;
  name: string;
  from_address: string;
}

async function mustFind(filter: Record<string, unknown>): Promise<IWarmupMailbox> {
  const doc = await WarmupMailboxModel.findOne(filter).lean<IWarmupMailbox>();
  if (!doc) throw notFound();
  return doc;
}

function findMailbox(id: string): Promise<IWarmupMailbox> {
  if (!isValidObjectId(id)) throw notFound();
  return mustFind({ _id: id });
}

async function assertRoom(email: string): Promise<void> {
  const exists = await WarmupMailboxModel.exists({ email });
  if (!exists && (await WarmupMailboxModel.countDocuments()) >= MAX_MAILBOXES) {
    throw new GraphQLError(`The warm-up pool holds at most ${MAX_MAILBOXES} mailboxes. Remove one first.`, { extensions: { code: 'FAILED_PRECONDITION' } });
  }
}

const capOrNull = (value: number | null | undefined, max: number, field: string): number | null => {
  if (value === null || value === undefined) return null;
  if (!Number.isInteger(value) || value < 0 || value > max) throw badInput(`Enter a whole number from 0 to ${max}.`, field);
  return value;
};

export const warmupAccounts = {
  /** Google's consent screen for a pool mailbox. login_hint pre-fills the address for a reconnect. */
  async connectUrl(userId: string, loginHint?: string | null): Promise<string> {
    if (!(await googleOAuthCredentials())) {
      throw new GraphQLError('Google OAuth is not set up. Add a Client ID and Client Secret in Tech › Environment › Google OAuth.', {
        extensions: { code: 'FAILED_PRECONDITION' },
      });
    }
    return buildConsentUrl(userId, loginHint?.trim() || undefined, { scopes: WARMUP_SCOPES, purpose: EMAIL_WARMUP_PURPOSE });
  },

  /** Keep the mailbox's refresh token (sealed). A reconnect clears an ERROR and keeps the mailbox's history. */
  async completeConnect(code: string, state: string): Promise<string> {
    const userId = verifyOAuthState(state, EMAIL_WARMUP_PURPOSE);
    if (!userId) throw new Error('This Google sign-in expired or was not started from the Warm-up page. Try Connect with Google again.');
    const tokens = await exchangeCode(code);
    const scopes = tokens.scope.split(' ').filter(Boolean);
    if (!scopes.includes(GMAIL_MODIFY_SCOPE)) {
      throw new Error('Gmail access was not granted. Connect again and tick every Gmail permission: warm-up has to open, file and answer mail.');
    }
    if (!tokens.refresh_token) {
      throw new Error('Google did not return a refresh token. Remove Duncit from the Google account’s third-party access, then connect again.');
    }
    const { email, sub } = readIdToken(tokens.id_token);
    if (!email) throw new Error('Google did not say which account this is. Try again.');
    await assertRoom(email);
    const existing = await WarmupMailboxModel.findOne({ email }).select('kind status').lean<IWarmupMailbox>();
    const status = existing && existing.status !== 'ERROR' ? existing.status : 'PAUSED';
    await WarmupMailboxModel.updateOne(
      { email },
      {
        $set: { kind: 'GMAIL', google_sub: sub, refresh_token: sealToken(tokens.refresh_token), scopes, connected_by: new Types.ObjectId(userId), status, last_error: '', last_error_at: null },
      },
      { upsert: true }
    );
    forgetAccessToken();
    logs.server.info('email-warmup', 'mailbox-connect', { email, by: userId });
    return email;
  },

  /** Where the OAuth callback sends the browser: Communications › Email › Warm-up, with the outcome in the query. */
  async callbackRedirect(query: { code: string; state: string; denied: string }): Promise<string> {
    const destination = new URL(`${trimTrailingSlash((await getUrlConfigs()).communicationsUrl)}${WARMUP_PAGE_PATH}`);
    destination.searchParams.set('selectedtab', 'mailboxes');
    if (query.denied || !query.code) {
      destination.searchParams.set('error', query.denied || 'missing_code');
      return destination.toString();
    }
    try {
      destination.searchParams.set('connected', await this.completeConnect(query.code, query.state));
    } catch (error) {
      logs.server.error('email-warmup', 'mailbox-connect', { error, msg: 'could not complete the warm-up Gmail connection' });
      destination.searchParams.set('error', (error instanceof Error ? error.message : String(error)).slice(0, 700));
    }
    return destination.toString();
  },

  /** The Tech portal email senders (SMTP) that can join the pool. */
  async smtpSenders(): Promise<SmtpSender[]> {
    const entries = await envEntryService.list({ category: 'EMAIL', is_active: true });
    return entries
      .map((entry: { id: unknown; name: string; config?: Array<{ key: string; value: string }> }) => ({
        id: String(entry.id),
        name: entry.name,
        from_address: String(entry.config?.find((pair) => pair.key === 'from_address')?.value ?? '').trim().toLowerCase(),
      }))
      .filter((sender) => sender.from_address.includes('@'));
  },

  /** Add a Tech portal SMTP sender to the pool. It only sends: replies to it are not read. */
  async addSmtpSender(providerId: string, actorId: string): Promise<IWarmupMailbox> {
    const sender = (await this.smtpSenders()).find((s) => s.id === providerId);
    if (!sender) throw badInput('Pick an active email sender from Tech › Environment.', 'provider_id');
    await assertRoom(sender.from_address);
    const clash = await WarmupMailboxModel.findOne({ email: sender.from_address, kind: 'GMAIL' }).select('_id').lean();
    if (clash) throw badInput('This address is already in the pool as a Gmail mailbox.', 'provider_id');
    await WarmupMailboxModel.updateOne(
      { email: sender.from_address },
      { $set: { kind: 'SMTP', provider_id: sender.id, connected_by: new Types.ObjectId(actorId) } },
      { upsert: true }
    );
    logs.server.info('email-warmup', 'smtp-add', { email: sender.from_address, by: actorId });
    return mustFind({ email: sender.from_address });
  },

  /** Warm-up on or off. Switching on starts the ramp from day 1 only the first time. */
  async setEnabled(id: string, enabled: boolean, actorId: string): Promise<IWarmupMailbox> {
    const doc = await findMailbox(id);
    if (enabled && doc.status === 'ERROR') throw badInput('Reconnect this mailbox before switching warm-up on.', 'enabled');
    const set: Record<string, unknown> = { enabled, status: enabled ? 'WARMING' : 'PAUSED', last_error: '', last_error_at: null };
    if (enabled && !doc.started_at) set.started_at = new Date();
    await WarmupMailboxModel.updateOne({ _id: doc._id }, { $set: set });
    logs.server.info('email-warmup', 'mailbox-enabled', { email: doc.email, enabled, by: actorId });
    return findMailbox(id);
  },

  /** A mailbox's own daily cap and reply rate; null goes back to the settings. */
  async updateCaps(id: string, caps: { max_per_day?: number | null; reply_rate?: number | null }): Promise<IWarmupMailbox> {
    const doc = await findMailbox(id);
    const max_per_day = capOrNull(caps.max_per_day, LIMITS.per_day_max, 'max_per_day');
    const reply_rate = capOrNull(caps.reply_rate, LIMITS.reply_rate_max, 'reply_rate');
    await WarmupMailboxModel.updateOne({ _id: doc._id }, { $set: { max_per_day, reply_rate } });
    return findMailbox(id);
  },

  /** Remove a mailbox and its warm-up history; a Gmail mailbox's grant is withdrawn at Google. */
  async remove(id: string, actorId: string): Promise<boolean> {
    if (!isValidObjectId(id)) throw notFound();
    const doc = await WarmupMailboxModel.findById(id).select('+refresh_token').lean<IWarmupMailbox>();
    if (!doc) throw notFound();
    await WarmupMailboxModel.deleteOne({ _id: doc._id });
    await WarmupMessageModel.deleteMany({ $or: [{ from_mailbox: doc._id }, { to_mailbox: doc._id }] });
    forgetAccessToken(id);
    if (doc.refresh_token) {
      const failed = await revokeGoogleToken(openToken(doc.refresh_token));
      if (failed) logs.server.warn('email-warmup', 'mailbox-revoke', { msg: failed, email: doc.email });
    }
    logs.server.info('email-warmup', 'mailbox-remove', { email: doc.email, by: actorId });
    return true;
  },
};

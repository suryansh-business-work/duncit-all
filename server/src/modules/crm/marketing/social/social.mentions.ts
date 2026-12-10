import { logs } from '@observability/log';
import { READERS } from './providers';
import { readMention } from './providers/instagram.mentions';
import { socialCredentials } from './social.credentials';
import { SocialMentionModel } from './social.mention.model';
import { SocialAccountModel } from './social.model';
import { freshHandle, type AccountWithTokens } from './social.sync';
import type { MentionEvent } from './social.webhook.parse';

/**
 * Social Accounts › Mentions: who @mentioned one of our accounts, and what
 * they wrote. A mention is stored as soon as the webhook names it; what they
 * wrote is read back right after, and a failed read is kept as the reason on
 * the row (the ids are enough to open it on Instagram later).
 */
const COMPONENT = 'social-mentions';
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

/** Why the read failed, short enough to show. */
const reasonOf = (error: unknown) => (error instanceof Error ? error.message : String(error)).slice(0, 500);

async function readBack(account: AccountWithTokens, event: MentionEvent) {
  const creds = await socialCredentials(account.provider, account.env_entry_id);
  if (!creds) return { read_error: 'The app this account was connected through has no keys any more.' };
  const handle = await freshHandle(account, READERS[account.platform], creds);
  const details = await readMention(handle, creds, { media_id: event.media_id, comment_id: event.comment_id });
  return { username: details.username, text: details.text, permalink: details.permalink, media_type: details.media_type };
}

/** One mention, stored once; 'DUPLICATE' for one already there (Meta re-delivers). */
export async function recordMention(account: AccountWithTokens, event: MentionEvent): Promise<'STORED' | 'DUPLICATE'> {
  const account_id = String(account._id);
  const key = { account_id, media_id: event.media_id, comment_id: event.comment_id };
  const stored = await SocialMentionModel.updateOne(key, { $setOnInsert: { ...key, platform: event.platform, mentioned_at: event.mentioned_at } }, { upsert: true });
  if (stored.upsertedCount === 0) return 'DUPLICATE';
  const details = await readBack(account, event).catch((error: unknown) => {
    logs.server.warn(COMPONENT, 'readMention', { error, account_id, media_id: event.media_id });
    return { read_error: reasonOf(error) };
  });
  await SocialMentionModel.updateOne(key, { $set: details });
  return 'STORED';
}

/** The newest mentions, of one account or of all; each with the account's name. */
export async function listMentions(accountId?: string | null, limit?: number | null) {
  const size = Math.min(Math.max(limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
  const rows = await SocialMentionModel.find(accountId ? { account_id: accountId } : {})
    .sort({ mentioned_at: -1 })
    .limit(size)
    .lean();
  const ids = [...new Set(rows.map((row) => row.account_id))];
  const accounts = await SocialAccountModel.find({ _id: { $in: ids } }).select('name').lean();
  const names = new Map(accounts.map((account) => [String(account._id), account.name]));
  return rows.map((row) => ({
    id: String(row._id),
    account_id: row.account_id,
    account_name: names.get(row.account_id) ?? '',
    platform: row.platform,
    kind: row.comment_id ? 'COMMENT' : 'CAPTION',
    // Every field has a default and mentioned_at is required, so a stored row always carries them.
    username: row.username,
    text: row.text,
    permalink: row.permalink,
    media_type: row.media_type,
    mentioned_at: row.mentioned_at.toISOString(),
    read_error: row.read_error,
  }));
}

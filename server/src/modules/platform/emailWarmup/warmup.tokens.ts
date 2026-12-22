import { openToken } from '@modules/crm/marketing/social/social.tokens';
import { refreshAccessToken } from '@modules/platform/mailAutomation/gmail.oauth';
import { WarmupMailboxModel, type IWarmupMailbox } from './warmup.model';

/**
 * Access tokens for the pool's Gmail mailboxes. Google's last an hour; one is
 * kept in memory until a minute before it expires, so a tick that touches the
 * same mailbox for sending and for reading refreshes it once.
 */

const cache = new Map<string, { token: string; expiresAt: number }>();
const SAFETY_MS = 60_000;

/** Forget the cached token of one mailbox (a disconnect) or of all (tests). */
export function forgetAccessToken(mailboxId?: string): void {
  if (mailboxId) cache.delete(mailboxId);
  else cache.clear();
}

/**
 * A live access token for the mailbox. A refused refresh is written to the
 * mailbox (status ERROR, the reason) and rethrown: a revoked grant has to reach
 * the operator, not be retried quietly every tick.
 */
export async function accessTokenFor(mailboxId: string, now = Date.now()): Promise<string> {
  const hit = cache.get(mailboxId);
  if (hit && hit.expiresAt > now) return hit.token;
  const doc = await WarmupMailboxModel.findById(mailboxId).select('+refresh_token').lean<IWarmupMailbox>();
  if (!doc?.refresh_token) throw new Error('This mailbox has no Google connection. Connect it with Google again.');
  try {
    const fresh = await refreshAccessToken(openToken(doc.refresh_token));
    cache.set(mailboxId, { token: fresh.access_token, expiresAt: now + fresh.expires_in * 1000 - SAFETY_MS });
    return fresh.access_token;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    await WarmupMailboxModel.updateOne({ _id: doc._id }, { $set: { status: 'ERROR', last_error: reason.slice(0, 500), last_error_at: new Date(now) } });
    throw error;
  }
}

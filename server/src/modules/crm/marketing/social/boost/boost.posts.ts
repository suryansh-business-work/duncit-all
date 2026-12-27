import { isValidObjectId } from 'mongoose';
import { SocialAccountModel, SocialPostModel } from '../social.model';
import { SocialScheduledPostModel } from '../social.publish.model';
import { firstLine } from '../providers/http';

/** The Instagram posts that can be boosted, and the accounts they are on. */

export interface BoostAccount {
  id: string;
  name: string;
  instagram_user_id: string;
  page_id: string;
  env_entry_id: string;
}

export interface BoostablePost {
  account_id: string;
  account_name: string;
  media_id: string;
  caption: string;
  permalink: string;
  published_at: string;
}

const LATEST = 50;

interface AccountRow {
  _id: unknown;
  external_id: string;
  handle?: string;
  name?: string;
  meta?: Record<string, unknown>;
  env_entry_id?: unknown;
}

/** Only an account connected through its Facebook Page can run ads: an ad is made in the Page's name. */
const asBoostAccount = (row: AccountRow): BoostAccount => ({
  id: String(row._id),
  name: row.handle || row.name || row.external_id,
  instagram_user_id: row.external_id,
  page_id: String(row.meta?.page_id ?? ''),
  env_entry_id: row.env_entry_id ? String(row.env_entry_id) : '',
});

export async function boostAccounts(): Promise<BoostAccount[]> {
  const rows = await SocialAccountModel.find({ platform: 'INSTAGRAM', status: 'CONNECTED' }).lean<AccountRow[]>();
  return rows.map(asBoostAccount).filter((account) => account.page_id);
}

export async function boostAccount(id: string): Promise<BoostAccount | null> {
  if (!isValidObjectId(id)) return null;
  return (await boostAccounts()).find((account) => account.id === id) ?? null;
}

type Found = Omit<BoostablePost, 'account_name'>;

/** Posts published from Duncit are boostable at once, without waiting for the account's next sync. */
async function publishedHere(accountIds: string[]): Promise<Found[]> {
  const docs = await SocialScheduledPostModel.find({ 'targets.account_id': { $in: accountIds } })
    .sort({ published_at: -1 })
    .limit(LATEST)
    .lean();
  return docs.flatMap((doc) =>
    doc.targets
      .filter((t) => t.platform === 'INSTAGRAM' && t.status === 'PUBLISHED' && t.external_id && accountIds.includes(t.account_id))
      .map((t) => ({
        account_id: t.account_id,
        media_id: String(t.external_id),
        caption: firstLine(doc.text ?? ''),
        permalink: t.permalink ?? '',
        published_at: new Date(t.published_at ?? doc.published_at ?? 0).toISOString(),
      }))
  );
}

async function syncedBack(accountIds: string[]): Promise<Found[]> {
  const docs = await SocialPostModel.find({ account_id: { $in: accountIds }, platform: 'INSTAGRAM' })
    .sort({ published_at: -1 })
    .limit(LATEST)
    .lean();
  return docs.map((doc) => ({
    account_id: doc.account_id,
    media_id: doc.external_id,
    caption: firstLine(doc.text ?? ''),
    permalink: doc.permalink ?? '',
    published_at: new Date(doc.published_at).toISOString(),
  }));
}

/** Newest first, each post once. */
export async function boostablePosts(): Promise<BoostablePost[]> {
  const accounts = await boostAccounts();
  const ids = accounts.map((a) => a.id);
  if (ids.length === 0) return [];
  const names = Object.fromEntries(accounts.map((a) => [a.id, a.name]));
  const all = [...(await publishedHere(ids)), ...(await syncedBack(ids))];
  const once = new Map(all.map((post) => [`${post.account_id}:${post.media_id}`, post]));
  return [...once.values()]
    .sort((a, b) => b.published_at.localeCompare(a.published_at))
    .slice(0, LATEST)
    .map((post) => ({ ...post, account_name: names[post.account_id] }));
}

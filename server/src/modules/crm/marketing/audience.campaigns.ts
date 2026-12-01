import type { Model, Types } from 'mongoose';
import { sentSince } from './crmAudience/crmAudience.lookups';
import { DATED, anyOf, daysAgo, type Filter } from './crmAudience/crmAudience.types';
import { AppRecipientModel } from './campaigns/app/appCampaignRecipient.model';
import { EmailCampaignRecipientModel } from './emailCampaignRecipient.model';
import { WaCampaignRecipientModel } from './waCampaignRecipient.model';

/** What can have happened between a campaign and an account: it got there, it was opened, a link in it was followed. */
export const CAMPAIGN_TOUCHES = ['RECEIVED', 'OPENED', 'CLICKED'] as const;
export type CampaignTouch = (typeof CAMPAIGN_TOUCHES)[number];

/** Where a channel's rows, one per person, say what happened. */
interface Places<Path extends string> {
  /** The rows that went to accounts, and where each names its account. */
  ofAccounts: Filter;
  account: Path;
  /** When it was opened and followed, first and last. */
  opened: readonly Path[];
  clicked: readonly Path[];
}

interface Channel extends Places<string> {
  rows: { distinct(path: string, filter: Filter): PromiseLike<unknown[]> };
}

/** What every channel's rows keep. */
interface Row {
  status: unknown;
  sent_at: unknown;
  created_at: unknown;
}

/** The places are the model's own fields: mongoose drops one it does not know, and the rest would match every row. */
const channel = <R extends Row>(model: Model<R>, places: Places<keyof R & string>): Channel => ({ ...places, rows: model as unknown as Channel['rows'] });

/**
 * Every channel that can say so. One more is one more entry here, read off its
 * recipient model: the campaign services read audiences, so importing one of
 * those from here would go in a circle.
 */
const CHANNELS: readonly Channel[] = [
  channel(EmailCampaignRecipientModel, {
    ofAccounts: { person_type: 'USER' },
    account: 'person_id',
    opened: ['opened_at', 'last_opened_at'],
    clicked: ['clicked_at', 'last_clicked_at'],
  }),
  channel(WaCampaignRecipientModel, {
    ofAccounts: { user_id: { $ne: null } },
    account: 'user_id',
    opened: ['read_at'],
    clicked: ['clicked_at', 'last_clicked_at'],
  }),
  channel(AppRecipientModel, {
    ofAccounts: { user_id: { $ne: null } },
    account: 'user_id',
    opened: ['opened_at', 'last_opened_at'],
    clicked: ['clicked_at', 'last_clicked_at'],
  }),
];

/** Any of these times, from a moment on or ever. */
const at = (paths: readonly string[], since: Date | null): Filter => anyOf(paths.map((one) => ({ [one]: since ? { $gte: since } : DATED })));

function happened(places: Channel, kind: CampaignTouch, since: Date | null): Filter {
  if (kind === 'OPENED') return at(places.opened, since);
  if (kind === 'CLICKED') return at(places.clicked, since);
  return { status: 'SENT', ...(since ? sentSince(since) : {}) };
}

/** The accounts this happened to, in the last so many days or (null) ever. */
export async function campaignTouchIds(kind: CampaignTouch, sinceDays: number | null): Promise<Types.ObjectId[]> {
  const since = sinceDays === null ? null : daysAgo(sinceDays);
  const perChannel = await Promise.all(
    CHANNELS.map((one) => one.rows.distinct(one.account, { ...one.ofAccounts, ...happened(one, kind, since) }))
  );
  return perChannel.flat() as Types.ObjectId[];
}

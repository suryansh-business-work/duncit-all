import type { AnyBulkWriteOperation } from 'mongoose';
import { MarketingSocialCampaignModel, type SocialCampaign } from './socialCampaign.model';

/** One write of a campaign's own bookkeeping. */
export interface Note {
  filter: Record<string, unknown>;
  update: Record<string, unknown>;
}

/**
 * Write down what the campaign's posts, links and networks came to. Nobody edited
 * anything, so it leaves no entry in the change log and does not count as a change
 * to the campaign. Answers how many of the writes found what they were for.
 */
export async function note(notes: readonly Note[]): Promise<number> {
  if (notes.length === 0) return 0;
  const writes = notes.map(({ filter, update }) => ({ updateOne: { filter, update, timestamps: false } }) as AnyBulkWriteOperation<SocialCampaign>);
  return (await MarketingSocialCampaignModel.bulkWrite(writes)).matchedCount;
}

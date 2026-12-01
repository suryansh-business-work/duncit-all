import { WaCampaignModel, type WaCampaignDoc } from '../../waCampaign.model';
import { WaCampaignRecipientModel, type WaCampaignRecipientDoc } from '../../waCampaignRecipient.model';
import { recordEvent } from '../campaignEvent.service';
import { tagLink } from '../campaignUtm';
import type { VisitorFacts } from '../campaignVisitor';
import { LinkCodeModel, type LinkCode } from './whatsapp.links';

/** Somebody followed the address in their WhatsApp message. */

/** The message was read: following its link is proof, whether or not WhatsApp says so. */
async function stampRead(row: WaCampaignRecipientDoc, at: Date): Promise<void> {
  await WaCampaignRecipientModel.updateOne({ _id: row._id, delivered_at: null }, { $set: { delivered_at: at } });
  const { modifiedCount } = await WaCampaignRecipientModel.updateOne({ _id: row._id, read_at: null }, { $set: { read_at: at } });
  if (modifiedCount > 0) await WaCampaignModel.updateOne({ campaign_id: row.campaign_id }, { $inc: { read_count: 1 } });
}

async function countClick(link: LinkCode, row: WaCampaignRecipientDoc, at: Date): Promise<void> {
  await stampRead(row, at);
  const { modifiedCount } = await WaCampaignRecipientModel.updateOne({ _id: row._id, clicked_at: null }, { $set: { clicked_at: at } });
  await WaCampaignRecipientModel.updateOne({ _id: row._id }, { $set: { last_clicked_at: at }, $inc: { click_count: 1 } });
  await WaCampaignModel.updateOne(
    { campaign_id: link.campaign_id },
    { $inc: { click_count: 1, unique_click_count: modifiedCount, [`tracked_links.${link.link_index}.click_count`]: 1 } }
  );
}

/** Where one person's address goes, counted on the way; null when it is not one of ours. */
export async function followCode(code: string, visitor: VisitorFacts, at = new Date()): Promise<string | null> {
  const link = await LinkCodeModel.findOne({ code }).lean<LinkCode>();
  if (!link) return null;
  const [row, campaign] = await Promise.all([
    WaCampaignRecipientModel.findById(link.recipient_id).lean<WaCampaignRecipientDoc>(),
    WaCampaignModel.findOne({ campaign_id: link.campaign_id }).select('utm').lean<Pick<WaCampaignDoc, 'utm'>>(),
  ]);
  if (row?.person_type) {
    const { _id, person_type, person_id } = row;
    await recordEvent({
      channel: 'WHATSAPP',
      campaign_id: link.campaign_id,
      recipient: { _id, person_type, person_id },
      kind: 'CLICKED',
      source: 'LINK',
      at,
      visitor,
      link_index: link.link_index,
      url: link.url,
      // WhatsApp reads an address itself to draw its preview: that is not the person.
      machine: visitor.machine,
    });
    if (!visitor.machine) await countClick(link, row, at);
  }
  return tagLink(link.url, campaign?.utm);
}

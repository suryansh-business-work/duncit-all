import { inSequence } from '@utils/in-sequence';
import { campaignBill, type CountryUsage } from '@modules/platform/aisensy/aisensy.insights';
import { WaCampaignModel, type WaCampaignDoc } from '../../waCampaign.model';
import { WaCampaignRecipientModel } from '../../waCampaignRecipient.model';
import { resolveCampaign } from '../../waCampaign.template';
import { DAY_MS } from '../campaign.types';

/**
 * What a campaign was really charged. AiSensy bills a template message when it
 * is delivered, at the price of the country it went to, and answers one bill
 * per AiSensy campaign and country. Two campaigns here may send through the
 * same AiSensy campaign, so its total belongs to neither: the price of each
 * country is read off it, and every delivered message is charged that.
 */

/** The bill is by day, and a message may be delivered days after it left. */
const BEFORE_MS = DAY_MS;
const AFTER_MS = 10 * DAY_MS;

/** A campaign AiSensy named no template for when it launched learns its kind and rate once it does. */
async function learnRate(doc: WaCampaignDoc): Promise<number> {
  if (doc.template_category) return doc.msg_rate;
  const { template_name, template_category, msg_rate } = await resolveCampaign(doc.wa_campaign_name);
  if (!template_category) return doc.msg_rate;
  await WaCampaignModel.updateOne({ _id: doc._id }, { $set: { template_name, template_category, msg_rate } });
  return msg_rate;
}

/** Charge every delivered message its country's price; one AiSensy has not billed yet stays at the rate. */
async function chargeRows(campaign_id: string, rate: number, countries: readonly CountryUsage[]): Promise<void> {
  const sent = { campaign_id, status: 'SENT' };
  const delivered = { ...sent, delivered_at: { $ne: null } };
  await WaCampaignRecipientModel.updateMany({ ...sent, delivered_at: null }, { $set: { cost: 0 } });
  await WaCampaignRecipientModel.updateMany(delivered, { $set: { cost: rate } });
  // Shortest code first, so that a longer one that starts the same has the last word.
  const byLength = [...countries];
  byLength.sort((one, other) => one.code.length - other.code.length);
  await inSequence(byLength, ({ code, messages, credit }) =>
    WaCampaignRecipientModel.updateMany({ ...delivered, destination: { $regex: `^${code}` } }, { $set: { cost: credit / messages } })
  );
}

/** Read what AiSensy billed for a campaign's messages and keep it. A bill with nothing in it changes no earlier one. */
export async function billCampaign(doc: WaCampaignDoc, now: Date): Promise<void> {
  const started = (doc.started_at ?? now).getTime();
  const rate = await learnRate(doc);
  const bill = await campaignBill(doc.aisensy_campaign_id, new Date(started - BEFORE_MS), new Date(Math.min(now.getTime(), started + AFTER_MS)));
  if (bill.countries.length === 0) {
    await WaCampaignModel.updateOne({ _id: doc._id }, { $set: { billed_at: now } });
    return;
  }
  await chargeRows(doc.campaign_id, rate, bill.countries);
  const [total] = await WaCampaignRecipientModel.aggregate<{ cost: number; messages: number }>([
    { $match: { campaign_id: doc.campaign_id, status: 'SENT', delivered_at: { $ne: null } } },
    { $group: { _id: null, cost: { $sum: '$cost' }, messages: { $sum: 1 } } },
  ]);
  await WaCampaignModel.updateOne({ _id: doc._id }, { $set: { billed_cost: total?.cost ?? 0, billed_messages: total?.messages ?? 0, billed_at: now } });
}

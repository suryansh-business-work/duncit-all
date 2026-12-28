/**
 * What a WhatsApp campaign cost: what AiSensy billed for it once that is
 * known, and until then the rate it froze times the messages that went out.
 * Skipped and failed people are never billed, so they never count.
 */

interface CampaignMoney {
  billed_cost?: number | null;
  msg_rate?: number | null;
  sent_count?: number | null;
}

export const campaignCost = (doc: CampaignMoney): number => doc.billed_cost ?? Number(doc.msg_rate ?? 0) * Number(doc.sent_count ?? 0);

/** The same, inside a database pipeline over campaigns. */
export const CAMPAIGN_COST = {
  $ifNull: ['$billed_cost', { $multiply: [{ $ifNull: ['$msg_rate', 0] }, { $ifNull: ['$sent_count', 0] }] }],
};

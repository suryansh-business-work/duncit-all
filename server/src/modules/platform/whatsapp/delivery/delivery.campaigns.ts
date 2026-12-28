import { GraphQLError } from 'graphql';
import { AISENSY_OUTCOMES, campaignOutcome, campaignUsage } from '@modules/platform/aisensy/aisensy.insights';
import { inSequence } from '@utils/in-sequence';
import { toTemplateCategory } from '@modules/crm/marketing/waPricing.model';
import { catalogue, templatesNamed } from './delivery.catalogue';
import { deliveryStats, statsWindow } from './delivery.stats';

/**
 * One AiSensy campaign as both sides see it: what AiSensy holds (status,
 * template, header asset), what it counts (delivered, read, replied, clicked,
 * failed, and what it billed), and what our own log counts for the same name —
 * side by side, never merged, so a gap between them is visible.
 */

const notFound = (name: string) =>
  new GraphQLError(`AiSensy has no campaign named "${name}"`, {
    extensions: { code: 'NOT_FOUND' },
  });

export async function campaignDetail(name: string) {
  const cat = await catalogue();
  if (cat.error) throw new GraphQLError(cat.error, { extensions: { code: 'BAD_GATEWAY' } });
  const campaign = cat.campaigns.find((entry) => entry.name === name.trim());
  if (!campaign) throw notFound(name);
  const [template] = templatesNamed(cat, campaign.template_name);
  return {
    id: campaign.id ?? '',
    name: campaign.name,
    status: campaign.status,
    type: campaign.type,
    template_name: campaign.template_name,
    template_status: template?.status ?? '',
    template_category: template?.category ?? '',
    template_language: template?.language ?? '',
    media_url: campaign.media_url,
    fetched_at: cat.fetched_at?.toISOString() ?? '',
  };
}

/** What AiSensy counted for the campaign in the window, beside what our log counted. */
export async function campaignAnalytics(name: string, from?: string | null, to?: string | null) {
  const detail = await campaignDetail(name);
  const window = statsWindow(from, to);
  if (!detail.id) throw new GraphQLError('AiSensy did not give this campaign an id, so its analytics cannot be read', { extensions: { code: 'BAD_GATEWAY' } });
  const outcomes: { outcome: string; count: number }[] = [];
  await inSequence(AISENSY_OUTCOMES, async (outcome) => {
    const contacts = await campaignOutcome(detail.id, outcome, window.from, window.to);
    outcomes.push({ outcome, count: contacts.length });
  });
  const [usage, ours] = await Promise.all([
    campaignUsage(detail.id, window.from, window.to, toTemplateCategory(detail.template_category) ?? ''),
    deliveryStats({
      from: window.from.toISOString(),
      to: window.to.toISOString(),
      provider: 'AISENSY',
    }),
  ]);
  const local = ours.campaigns.find((row) => row.campaign === detail.name) ?? null;
  return {
    campaign: detail,
    from: window.from.toISOString(),
    to: window.to.toISOString(),
    provider_outcomes: outcomes,
    billed: usage.map((row) => ({
      category: row.category,
      messages: row.messages,
      credit: Math.round(row.credit * 100) / 100,
    })),
    local,
  };
}

/** What can and cannot be done with AiSensy from here, so nothing unsupported is ever pretended. */
export const AISENSY_CAPABILITIES = [
  {
    operation: 'MESSAGE_STATUS',
    supported: true,
    reason: 'Webhook receipts, and campaign analytics by number when the Project API is set',
  },
  {
    operation: 'MESSAGE_STATUS_BY_ID',
    supported: false,
    reason: 'AiSensy has no endpoint that returns one message by its id; status comes from webhooks and campaign analytics',
  },
  { operation: 'TEMPLATE_LIST', supported: true, reason: '' },
  { operation: 'TEMPLATE_DELETE', supported: true, reason: '' },
  { operation: 'CAMPAIGN_LIST', supported: true, reason: '' },
  { operation: 'CAMPAIGN_ANALYTICS', supported: true, reason: '' },
  {
    operation: 'CAMPAIGN_DELETE',
    supported: false,
    reason: 'AiSensy offers no API to delete or stop an API campaign; do it in the AiSensy dashboard',
  },
  { operation: 'WALLET_BALANCE', supported: true, reason: '' },
  {
    operation: 'PER_MESSAGE_BILLING',
    supported: false,
    reason: 'AiSensy bills a campaign by country per day, not per message; a campaign message costs what its country was billed at, any other the rate at send time',
  },
  {
    operation: 'WEBHOOK_SIGNATURE',
    supported: false,
    reason: 'AiSensy does not sign webhooks; posts are checked against the shared secret',
  },
  {
    operation: 'AUTO_RESEND_UNKNOWN',
    supported: false,
    reason: 'A message whose fate is unknown is never sent again automatically, to avoid duplicates and double billing',
  },
] as const;

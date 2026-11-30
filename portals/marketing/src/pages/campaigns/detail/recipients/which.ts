import { isAppChannel, type CampaignChannel } from '../../channels';
import type { CampaignRecipientFilter, CampaignStats } from '../../queries';

const EMAIL: readonly CampaignRecipientFilter[] = [
  'ALL',
  'SENT',
  'OPENED',
  'NOT_OPENED',
  'CLICKED',
  'NOT_CLICKED',
  'UNSUBSCRIBED',
  'CONVERTED',
  'SKIPPED',
  'FAILED',
  'PENDING',
];

const WHATSAPP: readonly CampaignRecipientFilter[] = ['ALL', 'SENT', 'DELIVERED', 'OPENED', 'NOT_OPENED', 'CLICKED', 'NOT_CLICKED', 'REPLIED', 'UNSUBSCRIBED', 'CONVERTED', 'SKIPPED', 'FAILED', 'PENDING'];

const APP: readonly CampaignRecipientFilter[] = ['ALL', 'SENT', 'DELIVERED', 'OPENED', 'NOT_OPENED', 'CLICKED', 'NOT_CLICKED', 'DISMISSED', 'CONVERTED', 'SKIPPED', 'FAILED', 'PENDING'];

/** The questions a channel can answer about its people: an email is never replied to here, and an app message never unsubscribed from. */
export function recipientFilters(channel: CampaignChannel): readonly CampaignRecipientFilter[] {
  if (isAppChannel(channel)) return APP;
  return channel === 'WHATSAPP' ? WHATSAPP : EMAIL;
}

/** How many people answer each question, where the campaign's own figures say. */
export function countOf(which: CampaignRecipientFilter, stats: CampaignStats): number | null {
  const counts: Partial<Record<CampaignRecipientFilter, number>> = {
    ALL: stats.total,
    PENDING: stats.pending,
    SENT: stats.sent,
    DELIVERED: stats.delivered,
    OPENED: stats.opened,
    CLICKED: stats.clicked,
    REPLIED: stats.replied,
    UNSUBSCRIBED: stats.unsubscribed,
    DISMISSED: stats.dismissed,
    SKIPPED: stats.skipped,
    FAILED: stats.failed,
  };
  return counts[which] ?? null;
}

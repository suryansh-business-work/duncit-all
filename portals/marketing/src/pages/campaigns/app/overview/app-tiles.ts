import type { Kpi } from '../../../analytics-shared/AnalyticsLayout';
import type { T } from '../../labels';
import type { CampaignRow } from '../../queries';
import type { CampaignNumbers } from '../../rates';
import { endText } from '../app-copy';
import type { NotificationApp } from '../queries';

interface Args {
  t: T;
  numbers: CampaignNumbers;
  campaign: CampaignRow;
}

const tile = (key: string, label: string, value: string, hint: string): Kpi => ({ key, label, value, hint });

/** Who has it in the app, and what became of the push. One with no push has neither delivered nor refused any. */
export function notificationTiles({ t, numbers, campaign, app }: Args & { app: Pick<NotificationApp, 'push_delivered' | 'push_failed' | 'notification'> }): Kpi[] {
  const inbox = tile('inbox', t('marketing.campaigns.notification.inInbox'), numbers.count(campaign.stats.sent), t('marketing.campaigns.notification.inInboxHint'));
  if (app.notification?.silent) return [inbox];
  return [
    inbox,
    tile('push-delivered', t('marketing.campaigns.notification.pushDelivered'), numbers.count(app.push_delivered), t('marketing.campaigns.notification.pushDeliveredHint')),
    tile('push-refused', t('marketing.campaigns.notification.pushRefused'), numbers.count(app.push_failed), t('marketing.campaigns.notification.pushRefusedHint')),
  ];
}

/** Who it is shown to and, while it is on air, until when; a popup is closed by some of them. */
export function shownTiles({ t, numbers, campaign, formatDateTime }: Args & { formatDateTime: (value: string) => string }): Kpi[] {
  const { channel, state, ends_at, stats } = campaign;
  const tiles = [tile('shown-to', t('marketing.campaigns.app.shownTo'), numbers.count(stats.sent), t('marketing.campaigns.app.shownToHint'))];
  if (channel === 'POPUP') tiles.push(tile('dismissed', t('marketing.campaigns.popup.closed'), numbers.count(stats.dismissed), t('marketing.campaigns.popup.closedHint')));
  // It has its end by now, unless it runs until somebody ends it.
  if (state === 'LIVE') tiles.push(tile('on-air', t('marketing.campaigns.app.onAir'), endText(t, { ends_at, open_ended: ends_at === null }, formatDateTime), t('marketing.campaigns.app.onAirHint')));
  return tiles;
}

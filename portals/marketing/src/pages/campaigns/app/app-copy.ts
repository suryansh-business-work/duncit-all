import { EM_DASH } from '@duncit/table';
import type { AppChannel } from '../channels';
import type { T } from '../labels';
import type { ReviewRow } from '../wizard/ReviewStep';
import type { NotificationContent, PopupContent, ShownContent, StatusContent, StatusMediaType } from './queries';

// Every key is written out: the translation gate greps for the literal.

/** The tags a link to a Duncit page carries. The last is made from the campaign's own name. */
export const UTM_SAMPLE: Readonly<Record<AppChannel, string>> = {
  NOTIFICATION: 'utm_source=push&utm_medium=campaign&utm_campaign=…',
  POPUP: 'utm_source=app_popup&utm_medium=campaign&utm_campaign=…',
  STATUS: 'utm_source=app_status&utm_medium=campaign&utm_campaign=…',
};

const yesNo = (t: T, yes: boolean): string => (yes ? t('shell.common.yes') : t('shell.common.no'));

export const mediaTypeLabel = (t: T, type: StatusMediaType): string =>
  ({
    IMAGE: t('marketing.status.image'),
    VIDEO: t('marketing.status.video'),
  })[type];

/** What a notification says, before it goes and after. */
export const notificationRows = (t: T, { title, body, link_url, silent }: NotificationContent): ReviewRow[] => [
  { label: t('shell.common.title'), value: title || EM_DASH },
  { label: t('marketing.campaigns.notification.message'), value: body || EM_DASH },
  { label: t('marketing.campaigns.links.url'), value: link_url || EM_DASH },
  { label: t('marketing.campaigns.notification.push'), value: silent ? t('marketing.campaigns.notification.silent') : t('shell.common.yes') },
];

/** What a popup shows besides its picture. */
export const popupRows = (t: T, { cta_label, cta_url, close_button_enabled }: PopupContent): ReviewRow[] => [
  { label: t('marketing.campaigns.popup.button'), value: cta_label || EM_DASH },
  { label: t('marketing.campaigns.popup.buttonLink'), value: cta_url || EM_DASH },
  { label: t('marketing.campaigns.popup.close'), value: yesNo(t, close_button_enabled) },
];

/** What a status shows besides its picture or video. */
export const statusRows = (t: T, { media_type, caption, link_url }: StatusContent): ReviewRow[] => [
  { label: t('marketing.status.media'), value: mediaTypeLabel(t, media_type) },
  { label: t('marketing.status.caption'), value: caption || EM_DASH },
  { label: t('marketing.status.link'), value: link_url || EM_DASH },
];

/** Until when it is shown, in words. */
export function endText(t: T, { ends_at, open_ended }: Pick<ShownContent, 'ends_at' | 'open_ended'>, formatDateTime: (value: string) => string): string {
  if (open_ended) return t('marketing.campaigns.app.untilEnded');
  // Until it starts it has no moment of its own.
  return ends_at ? formatDateTime(ends_at) : t('marketing.campaigns.app.endSettings');
}

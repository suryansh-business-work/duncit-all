import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { notify } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { playMessagePing } from '@duncit/ui';
import { isTabHidden } from '../../lib/visibility';
import { alertPath, alertText, alertTitle } from './copy';
import { ALERT_KINDS, type MarketingAlert, type MarketingAlertFeed } from './queries';
import { claimRing } from './ring';

/** What is told of changes with the kinds chosen; what that brings in has not just happened. */
const kindsOf = ({ prefs }: MarketingAlertFeed): string => ALERT_KINDS.filter((kind) => prefs.off_kinds.includes(kind)).join();

const arrivalOf = (alert: MarketingAlert, t: Translate): string => {
  const title = alertTitle(alert, t);
  const text = alertText(alert, t);
  return text ? t('marketing.alerts.arrived', { vars: { title, text } }) : title;
};

/**
 * Says so, with a sound unless it is muted, when something happens while the
 * console is open. What was there when it was opened is the badge's to tell, and
 * a message in the chat on screen is told by the chat itself.
 */
export function useArrivals(feed: MarketingAlertFeed | undefined): void {
  const { t } = useTranslation();
  const { pathname, search } = useLocation();
  const known = useRef<{ kinds: string; ids: Set<string> } | null>(null);
  const here = `${pathname}${search}`;

  useEffect(() => {
    if (!feed) return;
    const before = known.current;
    const kinds = kindsOf(feed);
    known.current = { kinds, ids: new Set([...(before?.ids ?? []), ...feed.items.map(({ id }) => id)]) };
    if (before?.kinds !== kinds) return;
    const onScreen = (alert: MarketingAlert) => !isTabHidden() && alertPath(alert) === here;
    const arrived = feed.items.filter((alert) => alert.unread && !before.ids.has(alert.id) && !onScreen(alert));
    const [newest] = arrived;
    if (!newest) return;
    if (!feed.prefs.muted && claimRing(newest.id)) playMessagePing();
    notify(arrived.length > 1 ? t('marketing.alerts.arrivedMany', { vars: { count: arrived.length } }) : arrivalOf(newest, t), 'info');
  }, [feed, here, t]);
}

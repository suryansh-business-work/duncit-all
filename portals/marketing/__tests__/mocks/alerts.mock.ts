import type { MarketingAlert, MarketingAlertFeed } from '../../src/components/alerts/queries';

export const makeAlert = (over: Partial<MarketingAlert> = {}): MarketingAlert => ({
  id: 'DM:m1',
  kind: 'DM',
  at: '2026-12-01T08:00:00.000Z',
  ref_id: 'dm1',
  platform: 'INSTAGRAM',
  account_name: 'Duncit IG',
  who: 'Asha K',
  text: 'Is Sunday open?',
  unread: true,
  ...over,
});

export const makeAlertFeed = (items: MarketingAlert[] = [makeAlert()], prefs: Partial<MarketingAlertFeed['prefs']> = {}): MarketingAlertFeed => ({
  items,
  unread: items.filter(({ unread }) => unread).length,
  prefs: { muted: false, muted_until: null, off_kinds: [], ...prefs },
});

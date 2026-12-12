import { flattenCatalogue, STUDIO_MENU_BUNDLE } from '@duncit/i18n';
import { studioAppPromo, type StudioAppListing, type StudioAppTarget } from '@duncit/utils';
import { defineDemo, type PackageDemo } from '../../types';

interface StudioAppCardMock {
  /** The screen: a studio's Options screen ({ mode }) or Gig Jobs ({ studio: 'gig' }). */
  target: StudioAppTarget;
  /** What the public `studioApps` query answered. */
  apps: StudioAppListing[];
}

const COPY: Record<string, string> = flattenCatalogue(STUDIO_MENU_BUNDLE);
/** The shipped English line for a key, with the app's name in it. */
const t = (key: string, name: string) => COPY[key].replace('{name}', name);

export const studioAppsDemos: PackageDemo[] = [
  defineDemo<StudioAppCardMock>({
    id: 'studio-app-card',
    title: 'studio-apps — the "Get the <app> app" card on each Options screen and on Gig Jobs',
    note:
      'Set target to { "mode": "HOST" } and the card is gone: Host Studio is on no store yet. Clear a store URL and its button goes; clear both and the card goes. Set target to { "studio": "gig" } for the Gig Jobs screen. mWeb and the native app draw exactly this; the native app also draws nothing inside a studio app build.',
    mock: {
      target: { mode: 'VENUE' },
      apps: [
        {
          studio: 'venue',
          name: 'Venue Studio',
          mode: 'VENUE',
          play_store_url: 'https://play.google.com/store/apps/details?id=com.duncit.venue',
          app_store_url: 'https://apps.apple.com/in/app/venue-studio/id6740000001',
        },
        { studio: 'host', name: 'Host Studio', mode: 'HOST', play_store_url: null, app_store_url: null },
        {
          studio: 'gig',
          name: 'Gig Jobs',
          mode: null,
          play_store_url: 'https://play.google.com/store/apps/details?id=com.duncit.gigs',
          app_store_url: null,
        },
      ],
    },
    compute: ({ target, apps }) => {
      const promo = studioAppPromo(apps, target);
      if (!promo) return { card: 'not shown' };
      return {
        title: t('studioMenu.getApp.title', promo.name),
        line: t(promo.aboutKey, promo.name),
        buttons: promo.links.map((link) => `${t(link.labelKey, promo.name)} → ${link.url}`),
      };
    },
  }),
];

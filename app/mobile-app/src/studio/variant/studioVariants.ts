import type { ComponentProps } from 'react';
import type { MaterialIcons } from '@expo/vector-icons';
import type { PartnerStudioMode } from '@duncit/utils';

/** Which studio app a build is: app.config.js sets it from STUDIO_APP. */
export type StudioAppId = 'venue' | 'host' | 'club' | 'brand' | 'gig';

export const STUDIO_APP_IDS: readonly StudioAppId[] = ['venue', 'host', 'club', 'brand', 'gig'];

type Icon = ComponentProps<typeof MaterialIcons>['name'];

/** Member routes, with no params, that an app's gate or dashboard opens. */
export type ApplyRoute = 'RegisterVenue' | 'BecomeHost' | 'BeClubAdmin' | 'ListProduct' | 'GigJobs';
export type FullDashboardRoute =
  'VenueManage' | 'HostDashboard' | 'ClubAdminDashboard' | 'ProductsManage';

/**
 * What makes one studio app different from the others. Everything else — the
 * shell, the theme, the screens — is shared, and the screens are the member
 * app's own. Words are copy keys under `studioApp.apps.<id>`, never text here.
 */
export interface StudioVariant {
  id: StudioAppId;
  /** The studio whose shared catalogue the app shows; null for Gig Jobs, which has none. */
  mode: PartnerStudioMode | null;
  /** The role that opens the app (the studio's own, as in @duncit/utils STUDIO_OPTIONS); null lets any account in. */
  role: string | null;
  /** The app's URL scheme (app.config.js `scheme`), as a link prefix. */
  linkPrefix: string;
  /** The glyph beside the app's name in its header and on its gate. */
  icon: Icon;
  /** The member route of this studio's complete dashboard; null when there is none. */
  fullDashboard: FullDashboardRoute | null;
  /** Catalogue keys of the everyday options, in order. One Admin switched off drops out. */
  quickActions: readonly string[];
  /** Where an account without the role is sent to apply. */
  applyRoute: ApplyRoute;
  /** The app's own words, as copy keys: its name and its no-access gate. */
  copy: StudioAppCopy;
}

/** Copy keys of one app's own words, spelled out so the key check can see them. */
export interface StudioAppCopy {
  name: string;
  noAccessTitle: string;
  noAccessBody: string;
  cta: string;
  /** Its sign-in screen's line under the welcome, and the three labels under that. */
  loginSubtitle: string;
  loginChipEvents: string;
  loginChipPeople: string;
  loginChipPlace: string;
  /** Getting started: the three slides' headings and lines. */
  introFindTitle: string;
  introFindBody: string;
  introMeetTitle: string;
  introMeetBody: string;
  introTicketTitle: string;
  introTicketBody: string;
}

export const STUDIO_VARIANTS: Readonly<Record<StudioAppId, StudioVariant>> = {
  venue: {
    id: 'venue',
    mode: 'VENUE',
    role: 'VENUE_OWNER',
    linkPrefix: 'duncitvenue://',
    icon: 'store',
    fullDashboard: 'VenueManage',
    quickActions: ['slot-requests', 'pods', 'calendar', 'food-orders', 'earnings', 'settings'],
    applyRoute: 'RegisterVenue',
    copy: {
      name: 'studioApp.apps.venue.name',
      noAccessTitle: 'studioApp.apps.venue.noAccessTitle',
      noAccessBody: 'studioApp.apps.venue.noAccessBody',
      cta: 'studioApp.apps.venue.cta',
      loginSubtitle: 'studioApp.apps.venue.loginSubtitle',
      loginChipEvents: 'studioApp.apps.venue.loginChipEvents',
      loginChipPeople: 'studioApp.apps.venue.loginChipPeople',
      loginChipPlace: 'studioApp.apps.venue.loginChipPlace',
      introFindTitle: 'studioApp.apps.venue.introFindTitle',
      introFindBody: 'studioApp.apps.venue.introFindBody',
      introMeetTitle: 'studioApp.apps.venue.introMeetTitle',
      introMeetBody: 'studioApp.apps.venue.introMeetBody',
      introTicketTitle: 'studioApp.apps.venue.introTicketTitle',
      introTicketBody: 'studioApp.apps.venue.introTicketBody',
    },
  },
  host: {
    id: 'host',
    mode: 'HOST',
    role: 'HOST',
    linkPrefix: 'duncithost://',
    icon: 'mic-external-on',
    fullDashboard: 'HostDashboard',
    quickActions: ['create', 'pods', 'pod-requests', 'event-requests', 'nearby', 'share'],
    applyRoute: 'BecomeHost',
    copy: {
      name: 'studioApp.apps.host.name',
      noAccessTitle: 'studioApp.apps.host.noAccessTitle',
      noAccessBody: 'studioApp.apps.host.noAccessBody',
      cta: 'studioApp.apps.host.cta',
      loginSubtitle: 'studioApp.apps.host.loginSubtitle',
      loginChipEvents: 'studioApp.apps.host.loginChipEvents',
      loginChipPeople: 'studioApp.apps.host.loginChipPeople',
      loginChipPlace: 'studioApp.apps.host.loginChipPlace',
      introFindTitle: 'studioApp.apps.host.introFindTitle',
      introFindBody: 'studioApp.apps.host.introFindBody',
      introMeetTitle: 'studioApp.apps.host.introMeetTitle',
      introMeetBody: 'studioApp.apps.host.introMeetBody',
      introTicketTitle: 'studioApp.apps.host.introTicketTitle',
      introTicketBody: 'studioApp.apps.host.introTicketBody',
    },
  },
  club: {
    id: 'club',
    mode: 'CLUB',
    role: 'CLUB_ADMIN',
    linkPrefix: 'duncitclub://',
    icon: 'groups',
    fullDashboard: 'ClubAdminDashboard',
    quickActions: ['clubs', 'monitoring', 'auto-pods', 'change-requests'],
    applyRoute: 'BeClubAdmin',
    copy: {
      name: 'studioApp.apps.club.name',
      noAccessTitle: 'studioApp.apps.club.noAccessTitle',
      noAccessBody: 'studioApp.apps.club.noAccessBody',
      cta: 'studioApp.apps.club.cta',
      loginSubtitle: 'studioApp.apps.club.loginSubtitle',
      loginChipEvents: 'studioApp.apps.club.loginChipEvents',
      loginChipPeople: 'studioApp.apps.club.loginChipPeople',
      loginChipPlace: 'studioApp.apps.club.loginChipPlace',
      introFindTitle: 'studioApp.apps.club.introFindTitle',
      introFindBody: 'studioApp.apps.club.introFindBody',
      introMeetTitle: 'studioApp.apps.club.introMeetTitle',
      introMeetBody: 'studioApp.apps.club.introMeetBody',
      introTicketTitle: 'studioApp.apps.club.introTicketTitle',
      introTicketBody: 'studioApp.apps.club.introTicketBody',
    },
  },
  brand: {
    id: 'brand',
    mode: 'ECOMM',
    role: 'ECOMM_MANAGER',
    linkPrefix: 'duncitbrand://',
    icon: 'storefront',
    fullDashboard: 'ProductsManage',
    quickActions: ['orders', 'brands', 'returns', 'warehouses', 'integrations'],
    applyRoute: 'ListProduct',
    copy: {
      name: 'studioApp.apps.brand.name',
      noAccessTitle: 'studioApp.apps.brand.noAccessTitle',
      noAccessBody: 'studioApp.apps.brand.noAccessBody',
      cta: 'studioApp.apps.brand.cta',
      loginSubtitle: 'studioApp.apps.brand.loginSubtitle',
      loginChipEvents: 'studioApp.apps.brand.loginChipEvents',
      loginChipPeople: 'studioApp.apps.brand.loginChipPeople',
      loginChipPlace: 'studioApp.apps.brand.loginChipPlace',
      introFindTitle: 'studioApp.apps.brand.introFindTitle',
      introFindBody: 'studioApp.apps.brand.introFindBody',
      introMeetTitle: 'studioApp.apps.brand.introMeetTitle',
      introMeetBody: 'studioApp.apps.brand.introMeetBody',
      introTicketTitle: 'studioApp.apps.brand.introTicketTitle',
      introTicketBody: 'studioApp.apps.brand.introTicketBody',
    },
  },
  gig: {
    id: 'gig',
    mode: null,
    role: null,
    linkPrefix: 'duncitgig://',
    icon: 'work-outline',
    fullDashboard: null,
    quickActions: ['gigs-browse', 'gigs-post', 'gigs-mine'],
    applyRoute: 'GigJobs',
    copy: {
      name: 'studioApp.apps.gig.name',
      noAccessTitle: 'studioApp.apps.gig.noAccessTitle',
      noAccessBody: 'studioApp.apps.gig.noAccessBody',
      cta: 'studioApp.apps.gig.cta',
      loginSubtitle: 'studioApp.apps.gig.loginSubtitle',
      loginChipEvents: 'studioApp.apps.gig.loginChipEvents',
      loginChipPeople: 'studioApp.apps.gig.loginChipPeople',
      loginChipPlace: 'studioApp.apps.gig.loginChipPlace',
      introFindTitle: 'studioApp.apps.gig.introFindTitle',
      introFindBody: 'studioApp.apps.gig.introFindBody',
      introMeetTitle: 'studioApp.apps.gig.introMeetTitle',
      introMeetBody: 'studioApp.apps.gig.introMeetBody',
      introTicketTitle: 'studioApp.apps.gig.introTicketTitle',
      introTicketBody: 'studioApp.apps.gig.introTicketBody',
    },
  },
};

/**
 * Each studio's app. A Record on purpose: a studio added to the shared
 * catalogue does not compile until its app is registered here, and the Duncit
 * app then opens it with the same dashboard and tabs as the studio app.
 */
export const STUDIO_APP_OF_MODE: Readonly<Record<PartnerStudioMode, StudioAppId>> = {
  VENUE: 'venue',
  HOST: 'host',
  CLUB: 'club',
  ECOMM: 'brand',
};

/** The variant a build names. Anything unknown is Venue Studio, the first studio app. */
export function studioVariantOf(raw: unknown): StudioVariant {
  const id = String(raw ?? '')
    .trim()
    .toLowerCase();
  return STUDIO_APP_IDS.includes(id as StudioAppId)
    ? STUDIO_VARIANTS[id as StudioAppId]
    : STUDIO_VARIANTS.venue;
}

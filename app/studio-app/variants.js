/* eslint-env node */
/**
 * Who each studio app is in the stores (storeId is its Play package and App
 * Store bundle ID): one Expo project (this folder) built
 * five ways by STUDIO_APP. app.config.js lays one of these over app.json, and
 * the studio build workflows read the same table, so the store identity of an
 * app is written once. What an app DOES (its studio, its role, its dashboard)
 * lives in ../mobile-app/src/studio/variant/studioVariants.ts; a test keeps the two in step.
 *
 * Venue Studio keeps the identity it shipped with (app.json's own values and
 * the assets at the top of assets/); the others have their own folder.
 */
const STUDIO_APPS = {
  venue: {
    app: 'VENUE',
    name: 'Venue Studio',
    slug: 'duncit-venue-studio',
    storeId: 'com.duncit.venuestudio',
    assets: './assets',
    purposes: {
      location: 'place your venue on the map',
      photos: "your venue's pictures, menu and banners",
      camera:
        "take venue photos, scan guests' tickets and menu barcodes, and count visitors on this phone",
      contacts: 'invite hosts you know',
      // Venue Smart's camera set-up: the ONVIF search and the stream check on the venue's Wi-Fi.
      localNetwork: "find the cameras on your venue's Wi-Fi and check their video",
    },
  },
  host: {
    app: 'HOST',
    name: 'Host Studio',
    slug: 'duncit-host-studio',
    storeId: 'com.duncit.hoststudio',
    assets: './assets/host',
    purposes: {
      location: 'find venues near you for your pods',
      photos: "your pods' pictures and banners",
      camera: "take pod photos and scan guests' tickets",
      contacts: 'invite people you know to your pods',
    },
  },
  club: {
    app: 'CLUB',
    name: 'Club Admin Studio',
    slug: 'duncit-club-studio',
    storeId: 'com.duncit.clubstudio',
    assets: './assets/club',
    purposes: {
      location: 'show your clubs and their pods near you',
      photos: "your clubs' pictures and stories",
      camera: 'take photos for your clubs',
      contacts: 'invite hosts and members you know',
    },
  },
  brand: {
    app: 'BRAND',
    name: 'Brand Studio',
    slug: 'duncit-brand-studio',
    storeId: 'com.duncit.brandstudio',
    assets: './assets/brand',
    purposes: {
      location: 'set where your warehouses ship from',
      photos: "your brand's and products' pictures",
      camera: 'take product photos',
      contacts: 'share your brand with people you know',
    },
  },
  gig: {
    app: 'GIG',
    name: 'Gig Jobs',
    slug: 'duncit-gig-jobs',
    storeId: 'com.duncit.gigjobs',
    assets: './assets/gig',
    purposes: {
      location: 'show gigs near you',
      photos: 'add pictures to your gigs and your profile',
      camera: 'take pictures for your gigs and your profile',
      contacts: 'share gigs with people you know',
    },
  },
};

/** @type {Array<keyof typeof STUDIO_APPS>} */
const STUDIO_APP_IDS = ['venue', 'host', 'club', 'brand', 'gig'];

/** The studio app STUDIO_APP names. Unset is Venue Studio; anything else unknown is an error, never a silent Venue build. */
function studioAppOf(raw) {
  const id =
    String(raw ?? '')
      .trim()
      .toLowerCase() || 'venue';
  if (!STUDIO_APPS[id]) {
    throw new Error(`STUDIO_APP must be one of ${STUDIO_APP_IDS.join(', ')} (got "${raw}")`);
  }
  return { id, ...STUDIO_APPS[id], scheme: `duncit${id}` };
}

module.exports = { STUDIO_APPS, STUDIO_APP_IDS, studioAppOf };

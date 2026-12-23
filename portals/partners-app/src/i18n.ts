import {
  flattenCatalogue,
  DIRECTORY_BUNDLE,
  FULFILMENT_BUNDLE,
  MWEB_BUNDLE,
  PACKAGING_BUNDLE,
  PARTNERS_BUNDLE,
  STUDIO_MENU_BUNDLE,
  VENUE_FOOD_OWNER_BUNDLE,
  useTranslation as useSharedTranslation,
} from '@duncit/app-settings';

/**
 * The studio Options copy is the one catalogue mWeb, native and this console
 * all render (`mweb.studioOptions.*`, keyed by @duncit/utils studio-options),
 * plus the venue words the Venue Earnings page and venue picker share with mWeb. Only
 * those slices are layered in — not the rest of the mWeb namespace.
 */
const SHARED_MWEB_PREFIXES = [
  'mweb.studioOptions.',
  // The event figures and the pod chips — one wording in Venue Studio and here.
  'mweb.studioPods.',
  'mweb.venueEarnings.',
  'mweb.common.podsCompleted',
  'mweb.venueManagePage.untitledVenue',
  // The shared ship-to rules (@duncit/forms makeAddressSchema) the Orders desk's address fix reuses.
  'mweb.address.validation.',
  // Warehouse ShipRocket states (@duncit/utils pickupShiprocketState) — one wording in all three.
  'mweb.brandWarehouses.state',
  // The venue ↔ host chat's shared words (button, empty, refusal, failures) — one wording on every surface.
  'mweb.venueChat.',
  // The password policy's messages (@duncit/forms passwordPairFields) — the staff screen login form.
  'mweb.auth.validation.',
  // Host Share's payout lines (@duncit/utils hostPayoutLines).
  'mweb.hostManage.',
  // Your Categories' apply button and the application it opens (@duncit/earn HostApplyFlow):
  // its heading, Submit, failure and success copy, Back / Continue and the success screen's Okay.
  'mweb.hostApply.',
  'mweb.common.back',
  'mweb.common.continue',
  'mweb.surveyOnboarding.okay',
  // The Learning page's player — play, subtitles, speed, audio language — in mWeb's words.
  'mweb.tutorials.',
];

const sharedMwebCopy = Object.fromEntries(
  Object.entries(flattenCatalogue(MWEB_BUNDLE)).filter(([key]) =>
    SHARED_MWEB_PREFIXES.some((prefix) => key.startsWith(prefix)),
  ),
);

/**
 * The portal's own bundled copy, flattened once: `main.tsx` mounts it as the
 * LocaleProvider's fallback, and `useTranslation` below hands it to the shared
 * hook so a component rendered OUTSIDE that provider — a test, an error
 * boundary — still shows real words instead of raw keys.
 *
 * This is the thin per-surface wrapper @duncit/app-settings' own doc comment
 * asks for, rather than repeating the argument at every call site.
 *
 * The shared "Shipping & packaging" section of the listing form ships its own
 * `packaging.*` copy, layered in here.
 */
export const PARTNERS_FALLBACK = {
  ...flattenCatalogue(PARTNERS_BUNDLE),
  ...flattenCatalogue(PACKAGING_BUNDLE),
  // Order status / method words (@duncit/utils statusLabel) — shared with mWeb and the Products portal.
  ...flattenCatalogue(FULFILMENT_BUNDLE),
  // The food desk (@duncit/venue-food) and the venue staff screens (/kitchen): a kitchen TV
  // that cannot reach the localization API must still read its board in words, not keys.
  ...flattenCatalogue(VENUE_FOOD_OWNER_BUNDLE),
  // studioMenu.*: the Studio's groups, ⓘ text and search — the same keys mWeb and native render.
  ...flattenCatalogue(STUDIO_MENU_BUNDLE),
  ...sharedMwebCopy,
  // A club's WhatsApp panel (@duncit/whatsapp-groups) speaks the Clubs console's own words.
  ...Object.fromEntries(
    Object.entries(flattenCatalogue(DIRECTORY_BUNDLE)).filter(
      ([key]) => key.startsWith('directory.clubs.whatsapp.') || key === 'directory.clubs.tabWhatsapp',
    ),
  ),
};

export const useTranslation = () => useSharedTranslation(PARTNERS_FALLBACK);

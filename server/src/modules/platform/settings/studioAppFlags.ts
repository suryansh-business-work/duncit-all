/**
 * One flag per Studio page that used to open the Partner app from mWeb and the
 * native app and now has its own screen there. Off, the apps hide that option
 * (and its screen); the Partner app always keeps it. Seeded ON — the screens
 * ship working — so an operator switches one off only to hold a page back.
 *
 * Twin of each option's `appFlag` in `@duncit/utils` STUDIO_OPTION_LIST, which
 * the server cannot import (rule 40); a test keeps the two lists equal.
 */
export const STUDIO_APP_FLAGS: readonly { key: string; name: string; description: string; enabled: boolean }[] = [
  ['app_studio_host_event_requests', 'Host Event Requests', 'Host Studio > Event Requests'],
  ['app_studio_host_banner_kit', 'Host Banner Kit', 'Host Studio > Banner Kit'],
  ['app_studio_host_banners', 'Host Banners', 'Host Studio > Banners'],
  ['app_studio_venue_calendar', 'Venue Calendar', 'Venue Studio > Calendar'],
  ['app_studio_venue_type_capacity', 'Venue Type & Capacity', 'Venue Studio > Type & Capacity and Opening hours'],
  ['app_studio_venue_amenities', 'Venue Amenities', 'Venue Studio > Amenities'],
  ['app_studio_venue_leaves', 'Venue Leaves', 'Venue Studio > Leaves'],
  ['app_studio_venue_price_rules', 'Venue Price Rules', 'Venue Studio > Price Rules'],
  ['app_studio_venue_banner_kit', 'Venue Banner Kit', 'Venue Studio > Banner Kit'],
  ['app_studio_venue_banners', 'Venue Banners', 'Venue Studio > Banners'],
  ['app_studio_brand_brands', 'Brand Your Brands', 'Brand Studio > Your Brands'],
  ['app_studio_brand_integrations', 'Brand Integrations', 'Brand Studio > Integrations'],
  ['app_studio_brand_returns', 'Brand Returns', 'Brand Studio > Returns'],
  ['app_studio_brand_deletion_refunds', 'Brand Deletion Refunds', 'Brand Studio > Deletion Refunds'],
].map(([key, label, where]) => ({
  key,
  name: `App Studio: ${label}`,
  description: `Show ${where} in the mobile app and mobile web. Off, the option and its screen are hidden there; the Partner app always shows it.`,
  enabled: true,
}));

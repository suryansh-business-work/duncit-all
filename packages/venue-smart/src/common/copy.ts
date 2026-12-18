import {
  createBundleTranslation,
  VENUE_SMART_BUNDLE,
  VENUE_SMART_CAMERAS_BUNDLE,
  VENUE_SMART_FLOOR_BUNDLE,
  VENUE_SMART_POS_BUNDLE,
  VENUE_SMART_WEB_FLOOR_BUNDLE,
  WITHDRAW_BUNDLE,
} from '@duncit/app-settings';

/**
 * The words of the owner's Venue Smart Tables, Devices, Cameras and Reports
 * pages. Server copy wins (server-first localization); these bundles answer
 * only the keys the server has not sent yet: the words the Venue Studio app
 * speaks too (venueSmart, venueSmartFloor, venueSmartCameras, a bill's status
 * in venueSmartPos, the report periods in withdraw.statement) and the web-only
 * venueSmartWebFloor.
 */
export const useFloorCopy = createBundleTranslation({
  ...VENUE_SMART_BUNDLE,
  ...VENUE_SMART_FLOOR_BUNDLE,
  ...VENUE_SMART_POS_BUNDLE,
  ...VENUE_SMART_CAMERAS_BUNDLE,
  ...WITHDRAW_BUNDLE,
  ...VENUE_SMART_WEB_FLOOR_BUNDLE,
});

export type FloorT = ReturnType<typeof useFloorCopy>['t'];

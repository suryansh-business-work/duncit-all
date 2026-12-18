import type { NestedCatalogue } from '../catalogue';

/**
 * Venue Smart on the web (Partners portal and mWeb): the owner's Tables,
 * Devices, Cameras and Reports pages. Words the native Venue Studio app shares
 * live in venueSmart / venueSmartFloor / venueSmartCameras (and the report
 * periods in withdraw.statement); these are the web pages' own.
 */
export const VENUE_SMART_WEB_FLOOR_BUNDLE: NestedCatalogue = {
  venueSmartWebFloor: {
    nav: {
      tables: 'Tables',
      tablesHint: 'Your floor plan, each table’s status and QR, and guests calling for staff',
      tableHint: 'Edit the table, set its status, print its QR and see what happened at it',
      backToTables: 'Back to tables',
      devices: 'Devices',
      devicesHint: 'Pair phones and tablets with a code, and choose what each one does',
      cameras: 'Cameras',
      camerasHint: 'Your venue’s cameras, how each is doing, and adding a network camera',
      cameraHint: 'Pause or resume it, draw what it watches, and set its on-device AI',
      backToCameras: 'Back to cameras',
      insights: 'Reports',
      insightsHint: 'Sales, visitors by hour and how your tables were used, over the period you pick',
    },
    qr: {
      download: 'Download',
      print: 'Print',
    },
    devices: {
      qrAlt: 'QR code for this pairing code',
      qrHint: 'Or scan this QR with the new phone instead of typing the code.',
    },
    cameras: {
      percentRange: 'Enter a number from 0 to 100.',
      typeHeading: 'Or type the points, as a percentage of the picture',
      typeApply: 'Use these points',
      startX: 'Start, across (%)',
      startY: 'Start, down (%)',
      endX: 'End, across (%)',
      endY: 'End, down (%)',
      left: 'Left (%)',
      top: 'Top (%)',
      right: 'Right (%)',
      bottom: 'Bottom (%)',
      saved: 'Saved.',
    },
    period: {
      label: 'Show dates',
      range: '{from} – {to}',
      change: 'Change dates',
      customTitle: 'Pick your dates',
      customHint: 'Up to one year (366 days), ending today at the latest.',
      cancel: 'Cancel',
      apply: 'Apply',
    },
    insights: {
      hourBar: '{hour}:00, {count} came in',
    },
  },
};

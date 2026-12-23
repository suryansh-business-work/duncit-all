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
      liveDesk: 'Live Desk',
      liveDeskHint: 'Who is inside, which tables are busy and what has sold today, updated as it happens',
      insights: 'Reports',
      insightsHint: 'Sales, visitors by hour and how your tables were used, over the period you pick',
    },
    qr: {
      download: 'Download',
      print: 'Print',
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
    liveDesk: {
      live: 'Live',
      kpi: {
        inside: 'People inside',
        visitors: 'Visitors today',
        tables: 'Tables in use',
        tablesOf: '{used} / {total}',
        sales: 'Sales today',
      },
      camera: {
        emptyTitle: 'No camera is running',
        emptyHint: 'Start a phone or network camera and its live picture shows here.',
        open: 'Open Cameras',
      },
      occupancy: {
        title: 'Table occupancy',
        qr: 'Table QR',
        empty: 'No tables yet. Add your tables to see them here.',
        legend: '{status} ({count})',
        total: 'Total: {count}',
      },
      sales: {
        title: 'Sales today',
        byMethod: 'How guests paid',
        none: 'No sales yet today.',
      },
      orders: {
        title: 'Orders waiting',
        empty: 'No orders waiting.',
        table: 'Table {label}',
        counter: 'Counter',
        age: '{count} min',
      },
    },
  },
};

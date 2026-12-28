import type { VenueSmartStackParamList } from './routes';

/**
 * The Duncit app's deep links to Venue Smart: each Studio option on the path
 * the shared catalogue gives it (mWeb's /venues/smart/…, and /venues/plans),
 * each child screen beneath its option. A bill, a table or a camera carries its id in the path.
 */
export const VENUE_SMART_PATHS: Readonly<Record<keyof VenueSmartStackParamList, string>> = {
  VenueSmartLiveDesk: 'venues/smart/live-desk',
  VenueSmartPos: 'venues/smart/pos',
  VenueSmartPosOrder: 'venues/smart/pos/order',
  VenueSmartPosBill: 'venues/smart/pos/bills/:orderId',
  VenueSmartPosPay: 'venues/smart/pos/bills/:orderId/pay',
  VenueSmartPosReceipt: 'venues/smart/pos/receipts/:orderId',
  VenueSmartPosCloseShift: 'venues/smart/pos/shifts/:shiftId/close',
  VenueSmartPosOfflineSale: 'venues/smart/pos/offline-sale',
  VenueSmartPosSettings: 'venues/smart/pos-settings',
  VenueSmartKitchen: 'venues/smart/kitchen',
  VenueSmartFloor: 'venues/smart/tables',
  VenueSmartTable: 'venues/smart/tables/:id',
  VenueSmartDevices: 'venues/smart/devices',
  VenueSmartCameras: 'venues/smart/cameras',
  VenueSmartAddCamera: 'venues/smart/cameras/add',
  VenueSmartCamera: 'venues/smart/cameras/:id',
  VenueSmartCameraLine: 'venues/smart/cameras/:id/line',
  VenueSmartTableZones: 'venues/smart/cameras/:id/zones',
  VenueSmartInsights: 'venues/smart/insights',
  VenueSmartReputation: 'venues/smart/reputation',
  VenuePlans: 'venues/plans',
};
